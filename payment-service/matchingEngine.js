'use strict';

// ============================================================
// matchingEngine.js
// Runs after each SMS is stored.  Tries to find a pending
// payment_request that matches the SMS and, if found:
//   1. Credits the student's wallet
//   2. Marks the payment_request as matched
//   3. Marks the SMS as processed
//   4. If a bundle purchase was requested, deducts M50 and
//      activates the Core Bundle with a 31-day expiry.
// All DB work runs inside a single transaction.
// ============================================================

const { phonesMatch, nameMatch } = require('./smsParser');

const BUNDLE_PRICE = 50.00; // M50

/**
 * Try to match smsId against all pending payment_requests.
 * @param {Pool}   pool   — pg connection pool from the main server
 * @param {number} smsId  — id of the newly inserted sms_payments row
 * @returns {{ matched: boolean, studentId: number|null, message: string }}
 */
async function runMatching(pool, smsId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // ── Fetch the SMS row ──────────────────────────────────
    const smsResult = await client.query(
      'SELECT * FROM sms_payments WHERE id = $1 FOR UPDATE',
      [smsId]
    );
    const sms = smsResult.rows[0];

    if (!sms) {
      await client.query('ROLLBACK');
      return { matched: false, studentId: null, message: 'SMS not found' };
    }
    if (sms.is_processed) {
      await client.query('ROLLBACK');
      return { matched: false, studentId: null, message: 'SMS already processed' };
    }
    if (!sms.amount || sms.amount <= 0) {
      await client.query('ROLLBACK');
      return { matched: false, studentId: null, message: 'SMS has no valid amount' };
    }

    // ── Fetch all pending payment_requests ────────────────
    const prResult = await client.query(`
      SELECT pr.*, s.full_name, s.cash_balance
      FROM payment_requests pr
      JOIN students s ON s.id = pr.student_id
      WHERE pr.status = 'pending'
      ORDER BY pr.created_at ASC
    `);
    const requests = prResult.rows;

    let matched = null;
    for (const req of requests) {
      const phoneOk = phonesMatch(req.payer_phone, sms.sender_phone);
      const nameOk  = nameMatch(sms.reference, req.full_name);

      if (phoneOk && nameOk) {
        matched = req;
        break;
      }
    }

    if (!matched) {
      // Store SMS but leave unprocessed — admin can manually match later
      await client.query('COMMIT');
      return { matched: false, studentId: null, message: 'No matching payment request found' };
    }

    const studentId   = matched.student_id;
    const creditAmount = parseFloat(sms.amount);

    // ── 1. Credit student wallet ───────────────────────────
    const balResult = await client.query(
      'UPDATE students SET cash_balance = cash_balance + $1 WHERE id = $2 RETURNING cash_balance',
      [creditAmount, studentId]
    );
    const balanceAfter = parseFloat(balResult.rows[0].cash_balance);

    await client.query(`
      INSERT INTO wallet_transactions
        (student_id, amount, balance_after, type, source, reference, note)
      VALUES ($1, $2, $3, 'credit', 'sms_payment', $4, $5)
    `, [studentId, creditAmount, balanceAfter, sms.reference, `Matched SMS id=${smsId}`]);

    // ── 2. Mark SMS processed ──────────────────────────────
    await client.query(`
      UPDATE sms_payments
      SET is_processed = true, student_id = $1
      WHERE id = $2
    `, [studentId, smsId]);

    // ── 3. Mark payment_request matched ───────────────────
    await client.query(`
      UPDATE payment_requests
      SET status = 'matched', matched_at = NOW(), matched_sms_id = $1
      WHERE id = $2
    `, [smsId, matched.id]);

    // ── 4. If purpose is 'bundle' → activate it ───────────
    if (matched.purpose === 'bundle') {
      if (balanceAfter >= BUNDLE_PRICE) {
        // Deduct bundle cost from wallet
        const newBal = balanceAfter - BUNDLE_PRICE;
        await client.query(
          'UPDATE students SET cash_balance = $1 WHERE id = $2',
          [newBal, studentId]
        );

        await client.query(`
          INSERT INTO wallet_transactions
            (student_id, amount, balance_after, type, source, note)
          VALUES ($1, $2, $3, 'debit', 'bundle_purchase', 'Core Bundle activated')
        `, [studentId, -BUNDLE_PRICE, newBal]);

        // Upsert bundle status with 31-day expiry
        await client.query(`
          INSERT INTO core_bundle_status
            (student_id, is_active, activated_at, expires_at, payment_method, amount_paid, points_awarded)
          VALUES ($1, true, NOW(), NOW() + INTERVAL '31 days', $2, $3, 100)
          ON CONFLICT (student_id) DO UPDATE
            SET is_active      = true,
                activated_at   = NOW(),
                expires_at     = NOW() + INTERVAL '31 days',
                payment_method = $2,
                amount_paid    = $3
        `, [studentId, sms.method, BUNDLE_PRICE]);

        // Award 100 points with the bundle
        await client.query(
          'UPDATE students SET points_balance = points_balance + 100 WHERE id = $1',
          [studentId]
        );
        await client.query(`
          INSERT INTO points_ledger (student_id, delta, source, note)
          VALUES ($1, 100, 'bundle_activation', 'Core Bundle activated via payment')
        `, [studentId]);
      } else {
        // Insufficient wallet balance — log but don't activate
        console.warn(`[Matching] Student ${studentId} paid M${creditAmount} but bundle costs M${BUNDLE_PRICE}. Bundle NOT activated.`);
      }
    }

    await client.query('COMMIT');
    console.log(`[Matching] SMS ${smsId} matched → student ${studentId}, credited M${creditAmount}`);
    return { matched: true, studentId, message: `Credited M${creditAmount} to student ${studentId}` };

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Matching] Transaction error:', err.message);
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { runMatching };