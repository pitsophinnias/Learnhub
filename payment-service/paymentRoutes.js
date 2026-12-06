'use strict';

// ============================================================
// paymentRoutes.js
// Mount in server.js:  app.use('/api/payment', require('./payment-service/paymentRoutes')(pool, authenticateStudent));
//
// Endpoints:
//   POST /api/payment/request          — student creates a payment intent
//   GET  /api/payment/status/:requestId — student polls their request status
//   GET  /api/payment/wallet           — student views wallet + transactions
//   POST /api/payment/sms-webhook      — Android SMS forwarder posts here
//   GET  /api/payment/admin/sms        — admin views all SMS records (auth required)
//   POST /api/payment/admin/manual-match — admin manually matches an SMS (auth required)
// ============================================================

const express     = require('express');
const { parseSms } = require('./smsParser');
const { runMatching } = require('./matchingEngine');

const BUNDLE_PRICE = 50.00; // M50

// Merchant numbers — set in .env
const MERCHANT_NUMBERS = {
  mpesa:   process.env.MPESA_MERCHANT_NUMBER   || '*880*LearnHub#',
  ecocash: process.env.ECOCASH_MERCHANT_NUMBER || '*151*LearnHub#',
};

const WEBHOOK_SECRET = process.env.SMS_WEBHOOK_SECRET;

/**
 * Factory function receives the shared pool + auth middleware
 * so this file stays self-contained and stateless.
 */
module.exports = function makePaymentRouter(pool, authenticateStudent, authenticateToken) {
  const router = express.Router();

  // ──────────────────────────────────────────────────────────
  // POST /api/payment/request
  // Student initiates a payment.  Creates a payment_request row.
  // Body: { method: 'mpesa'|'ecocash', payerPhone: '56XXXXXX', purpose: 'bundle'|'wallet_topup' }
  // ──────────────────────────────────────────────────────────
  router.post('/request', authenticateStudent, async (req, res) => {
    try {
      const { method, payerPhone, purpose = 'bundle' } = req.body;
      const studentId = req.student.id;

      if (!['mpesa', 'ecocash'].includes(method)) {
        return res.status(400).json({ error: 'method must be mpesa or ecocash' });
      }

      // Validate phone — 56XXXXXX or 67XXXXXX (8 digits starting with 5 or 6)
      const cleanPhone = (payerPhone || '').replace(/\D/g, '');
      if (!/^[56]\d{7}$/.test(cleanPhone)) {
        return res.status(400).json({ error: 'Phone must be in format 56XXXXXX or 67XXXXXX (8 digits)' });
      }

      if (!['bundle', 'wallet_topup', 'study_plan'].includes(purpose)) {
        return res.status(400).json({ error: 'purpose must be bundle, wallet_topup, or study_plan' });
      }

      // Fetch student name for instructions
      const studentResult = await pool.query(
        'SELECT full_name, cash_balance FROM students WHERE id = $1',
        [studentId]
      );
      const student = studentResult.rows[0];
      if (!student) return res.status(404).json({ error: 'Student not found' });

      // Check if bundle already active for bundle requests
      if (purpose === 'bundle') {
        const bundleCheck = await pool.query(
          'SELECT is_active, expires_at FROM core_bundle_status WHERE student_id = $1',
          [studentId]
        );
        const bundle = bundleCheck.rows[0];
        if (bundle?.is_active && bundle?.expires_at > new Date()) {
          return res.status(400).json({ error: 'Core Bundle is already active' });
        }
      }

      // Cancel any existing pending requests for this student + purpose
      await pool.query(`
        UPDATE payment_requests SET status = 'expired'
        WHERE student_id = $1 AND purpose = $2 AND status = 'pending'
      `, [studentId, purpose]);

      // Create new request
      const prResult = await pool.query(`
        INSERT INTO payment_requests (student_id, method, payer_phone, purpose, amount_expected)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, created_at
      `, [studentId, method, cleanPhone, purpose, purpose === 'study_plan' ? 10.00 : 50.00]);

      const requestId = prResult.rows[0].id;

      res.status(201).json({
        requestId,
        merchantNumber: MERCHANT_NUMBERS[method],
        method,
        reference: student.full_name,
        instructions: buildInstructions(method, MERCHANT_NUMBERS[method], student.full_name),
        amountExpected: 50.00,
        currency: 'LSL (M)',
        createdAt: prResult.rows[0].created_at,
      });

    } catch (err) {
      console.error('[Payment] Create request error:', err.message);
      res.status(500).json({ error: 'Error creating payment request' });
    }
  });

  // ──────────────────────────────────────────────────────────
  // GET /api/payment/pending
  // Quick check: does this student have a pending payment request?
  // Used by the dashboard to show the "Awaiting Payment" state.
  // ──────────────────────────────────────────────────────────
  router.get('/pending', authenticateStudent, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT id, method, purpose, created_at
         FROM payment_requests
         WHERE student_id = $1 AND status = 'pending'
         ORDER BY created_at DESC
         LIMIT 1`,
        [req.student.id]
      );
      res.json({ hasPending: result.rows.length > 0, request: result.rows[0] || null });
    } catch (err) {
      console.error('[Payment] Pending check error:', err.message);
      res.status(500).json({ error: 'Error checking pending requests' });
    }
  });

  // ──────────────────────────────────────────────────────────
  // GET /api/payment/status/:requestId
  // Student polls whether their payment has been matched.
  // ──────────────────────────────────────────────────────────
  router.get('/status/:requestId', authenticateStudent, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT pr.id, pr.status, pr.method, pr.purpose, pr.matched_at,
               pr.amount_expected,
               s.cash_balance,
               COALESCE(cb.is_active, false) AS bundle_active,
               cb.expires_at AS bundle_expires_at
        FROM payment_requests pr
        JOIN students s ON s.id = pr.student_id
        LEFT JOIN core_bundle_status cb ON cb.student_id = pr.student_id
        WHERE pr.id = $1 AND pr.student_id = $2
      `, [req.params.requestId, req.student.id]);

      if (!result.rows[0]) {
        return res.status(404).json({ error: 'Request not found' });
      }

      res.json(result.rows[0]);
    } catch (err) {
      console.error('[Payment] Status check error:', err.message);
      res.status(500).json({ error: 'Error checking status' });
    }
  });

  // ──────────────────────────────────────────────────────────
  // GET /api/payment/wallet
  // Returns student's cash_balance and last 20 transactions.
  // ──────────────────────────────────────────────────────────
  router.get('/wallet', authenticateStudent, async (req, res) => {
    try {
      const [balResult, txResult] = await Promise.all([
        pool.query('SELECT cash_balance, points_balance FROM students WHERE id = $1', [req.student.id]),
        pool.query(`
          SELECT id, amount, balance_after, type, source, reference, note, created_at
          FROM wallet_transactions
          WHERE student_id = $1
          ORDER BY created_at DESC
          LIMIT 20
        `, [req.student.id]),
      ]);

      res.json({
        cashBalance:  parseFloat(balResult.rows[0]?.cash_balance || 0),
        pointsBalance: parseInt(balResult.rows[0]?.points_balance || 0),
        transactions: txResult.rows,
      });
    } catch (err) {
      console.error('[Payment] Wallet error:', err.message);
      res.status(500).json({ error: 'Error fetching wallet' });
    }
  });

  // ──────────────────────────────────────────────────────────
  // POST /api/payment/sms-webhook
  // Called by the Android SMS forwarder app.
  // Expected body (SMS Gateway / SMS Forwarder standard format):
  // {
  //   secret: "...",        -- shared secret to validate the forwarder
  //   from:   "+26656123456",
  //   body:   "You have received M50.00 from +26656123456 ...",
  //   sentAt: "2026-04-25T14:30:00Z"  (optional)
  // }
  // ──────────────────────────────────────────────────────────
  router.post('/sms-webhook', async (req, res) => {
    try {
      const { secret, from, body, sentAt } = req.body;

      // Validate webhook secret
      if (!WEBHOOK_SECRET || secret !== WEBHOOK_SECRET) {
        console.warn('[SMS Webhook] Invalid secret received');
        return res.status(403).json({ error: 'Forbidden' });
      }

      if (!body) {
        return res.status(400).json({ error: 'body is required' });
      }

      // Parse the SMS
      const parsed = parseSms(body);

      // Use 'from' field as override for sender phone if the parser couldn't find it
      const senderPhone = parsed.senderPhone || (from || '').replace(/\D/g, '').replace(/^266/, '') || null;

      // Resolve paid_at
      const paidAt = parsed.paidAt || (sentAt ? new Date(sentAt) : new Date());

      // Store into sms_payments (ignore duplicates via UNIQUE constraint)
      let smsId;
      try {
        const insertResult = await pool.query(`
          INSERT INTO sms_payments (raw_body, sender_phone, amount, reference, method, paid_at)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (sender_phone, amount, paid_at) DO NOTHING
          RETURNING id
        `, [body, senderPhone, parsed.amount, parsed.reference, parsed.method, paidAt]);

        if (!insertResult.rows[0]) {
          // Duplicate — already processed
          return res.status(200).json({ message: 'Duplicate SMS ignored' });
        }
        smsId = insertResult.rows[0].id;
      } catch (dbErr) {
        console.error('[SMS Webhook] DB insert error:', dbErr.message);
        return res.status(500).json({ error: 'Error storing SMS' });
      }

      // Run matching engine asynchronously (don't block the webhook response)
      res.status(200).json({ message: 'SMS received', smsId });

      // Fire-and-forget matching
      runMatching(pool, smsId).catch(err => {
        console.error('[SMS Webhook] Matching error for smsId', smsId, ':', err.message);
      });

    } catch (err) {
      console.error('[SMS Webhook] Error:', err.message);
      res.status(500).json({ error: 'Webhook error' });
    }
  });

  // ──────────────────────────────────────────────────────────
  // GET /api/payment/admin/sms        (admin auth)
  // View all SMS records with match status.
  // ──────────────────────────────────────────────────────────
  router.get('/admin/sms', authenticateToken, async (req, res) => {
    try {
      const { page = 1, limit = 30 } = req.query;
      const offset = (page - 1) * limit;

      const result = await pool.query(`
        SELECT sp.*,
               s.full_name AS matched_student_name,
               s.username  AS matched_student_username
        FROM sms_payments sp
        LEFT JOIN students s ON s.id = sp.student_id
        ORDER BY sp.received_at DESC
        LIMIT $1 OFFSET $2
      `, [limit, offset]);

      const count = await pool.query('SELECT COUNT(*) FROM sms_payments');

      res.json({
        sms: result.rows,
        total: parseInt(count.rows[0].count),
        page: parseInt(page),
      });
    } catch (err) {
      console.error('[Payment Admin] SMS list error:', err.message);
      res.status(500).json({ error: 'Error fetching SMS records' });
    }
  });

  // ──────────────────────────────────────────────────────────
  // POST /api/payment/admin/manual-match   (admin auth)
  // Manually trigger matching for an unmatched SMS.
  // Body: { smsId: number }
  // ──────────────────────────────────────────────────────────
  router.post('/admin/manual-match', authenticateToken, async (req, res) => {
    try {
      const { smsId } = req.body;
      if (!smsId) return res.status(400).json({ error: 'smsId is required' });

      const result = await runMatching(pool, parseInt(smsId));
      res.json(result);
    } catch (err) {
      console.error('[Payment Admin] Manual match error:', err.message);
      res.status(500).json({ error: 'Matching error' });
    }
  });

  // ──────────────────────────────────────────────────────────
  // GET /api/payment/admin/requests   (admin auth)
  // All payment requests with their current status.
  // ──────────────────────────────────────────────────────────
  router.get('/admin/requests', authenticateToken, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT pr.*,
               s.full_name, s.username, s.cash_balance,
               COALESCE(cb.is_active, false) AS bundle_active,
               cb.expires_at
        FROM payment_requests pr
        JOIN students s ON s.id = pr.student_id
        LEFT JOIN core_bundle_status cb ON cb.student_id = pr.student_id
        ORDER BY pr.created_at DESC
        LIMIT 100
      `);
      res.json(result.rows);
    } catch (err) {
      console.error('[Payment Admin] Requests list error:', err.message);
      res.status(500).json({ error: 'Error fetching requests' });
    }
  });

  // ──────────────────────────────────────────────────────────
  // POST /api/payment/admin/manual-activate   (admin auth)
  // Admin manually activates a bundle OR credits a wallet top-up.
  // Body: { requestId: number, amountPaid?: number }
  // ──────────────────────────────────────────────────────────
  router.post('/admin/manual-activate', authenticateToken, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { requestId, amountPaid } = req.body;
      if (!requestId) return res.status(400).json({ error: 'requestId is required' });

      // Get the admin's username for the note
      const adminResult = await client.query(
        'SELECT username FROM admin_users WHERE id = $1',
        [req.user.id]
      );
      const adminName = adminResult.rows[0]?.username || 'admin';

      // Fetch the request + student — read purpose directly from DB
      const prResult = await client.query(
        `SELECT pr.id, pr.student_id, pr.method, pr.purpose, pr.amount_expected,
                s.full_name, s.cash_balance
         FROM payment_requests pr
         JOIN students s ON s.id = pr.student_id
         WHERE pr.id = $1 AND pr.status = 'pending'`,
        [requestId]
      );
      const pr = prResult.rows[0];
      if (!pr) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Pending request not found' });
      }

      const studentId = pr.student_id;
      const purpose   = pr.purpose; // read directly from DB — never default

      console.log(`[Payment Admin] Manual activate: requestId=${requestId} purpose=${purpose} by ${adminName}`);

      // Validate amount for top-ups; bundle always costs M50
      let creditAmount;
      if (purpose === 'wallet_topup') {
        creditAmount = parseFloat(amountPaid);
        if (!creditAmount || creditAmount <= 0) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'amountPaid is required for wallet top-up and must be greater than 0' });
        }
      } else {
        creditAmount = purpose === 'study_plan' ? 10.00 : BUNDLE_PRICE;
      }

      // Mark request as matched
      await client.query(
        `UPDATE payment_requests SET status = 'matched', matched_at = NOW() WHERE id = $1`,
        [requestId]
      );

      if (purpose === 'study_plan') {
        // ── STUDY PLAN PURCHASE: M10 per subject — unlock study plans for this student ──
        // We grant coreBundleActive so they can create plans (same flag, cheaper price)
        await client.query(`
          INSERT INTO core_bundle_status (student_id, is_active, activated_at, expires_at, amount_paid)
          VALUES ($1, true, NOW(), NOW() + INTERVAL '365 days', $2)
          ON CONFLICT (student_id) DO UPDATE
            SET is_active = true, activated_at = NOW(),
                expires_at = GREATEST(core_bundle_status.expires_at, NOW() + INTERVAL '365 days'),
                amount_paid = COALESCE(core_bundle_status.amount_paid, 0) + $2
        `, [studentId, creditAmount]);

        // Money in and straight out again, so the wallet balance is unchanged.
        await client.query(`
          INSERT INTO wallet_transactions (student_id, amount, balance_after, type, source, note)
          SELECT id, $2::numeric, cash_balance + $2::numeric, 'credit', 'manual', $3 FROM students WHERE id = $1
        `, [studentId, creditAmount, `Study plan payment confirmed by ${adminName}`]);
        await client.query(`
          INSERT INTO wallet_transactions (student_id, amount, balance_after, type, source, note)
          SELECT id, -($2::numeric), cash_balance, 'debit', 'study_plan_purchase', 'Study plan unlocked'
          FROM students WHERE id = $1
        `, [studentId, creditAmount]);
        await client.query('COMMIT');

        console.log('[Payment Admin] Study plan unlocked for student', studentId);
        return res.json({ message: 'Study plan purchase confirmed', studentId, creditAmount });

      } else if (purpose === 'wallet_topup') {
        // ── WALLET TOP-UP: credit only, no bundle activation ──
        const balResult = await client.query(
          'UPDATE students SET cash_balance = cash_balance + $1 WHERE id = $2 RETURNING cash_balance',
          [creditAmount, studentId]
        );
        const balanceAfter = parseFloat(balResult.rows[0].cash_balance);

        await client.query(`
          INSERT INTO wallet_transactions
            (student_id, amount, balance_after, type, source, note)
          VALUES ($1, $2, $3, 'credit', 'manual_admin', $4)
        `, [studentId, creditAmount, balanceAfter,
            `Wallet top-up M${creditAmount} — confirmed by ${adminName}`]);

        await client.query('COMMIT');
        console.log(`[Payment Admin] Top-up: student ${studentId} credited M${creditAmount} by ${adminName}. New balance: M${balanceAfter}`);
        return res.json({
          message: `Wallet credited M${creditAmount} successfully`,
          studentId,
          creditAmount,
          newBalance: balanceAfter
        });

      } else {
        // ── BUNDLE / STUDY-PLAN ACTIVATION: credit M50, deduct M50, activate bundle ──
        const balResult = await client.query(
          'UPDATE students SET cash_balance = cash_balance + $1 WHERE id = $2 RETURNING cash_balance',
          [creditAmount, studentId]
        );
        const balanceAfter = parseFloat(balResult.rows[0].cash_balance);

        await client.query(`
          INSERT INTO wallet_transactions
            (student_id, amount, balance_after, type, source, note)
          VALUES ($1, $2, $3, 'credit', 'manual_admin', $4)
        `, [studentId, creditAmount, balanceAfter,
            `Bundle payment M${creditAmount} — confirmed by ${adminName}`]);

        // Deduct bundle cost
        const newBal = balanceAfter - BUNDLE_PRICE;
        await client.query(
          'UPDATE students SET cash_balance = $1 WHERE id = $2',
          [newBal, studentId]
        );
        await client.query(`
          INSERT INTO wallet_transactions
            (student_id, amount, balance_after, type, source, note)
          VALUES ($1, $2, $3, 'debit', 'bundle_purchase', $4)
        `, [studentId, -BUNDLE_PRICE, newBal,
            `Core Bundle activated — confirmed by ${adminName}`]);

        // Activate bundle
        try {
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
          `, [studentId, pr.method, BUNDLE_PRICE]);
        } catch (_) {
          await client.query(`
            INSERT INTO core_bundle_status (student_id, is_active, activated_at, points_awarded)
            VALUES ($1, true, NOW(), 100)
            ON CONFLICT (student_id) DO UPDATE SET is_active = true, activated_at = NOW()
          `, [studentId]);
        }

        // Award 100 points
        await client.query(
          'UPDATE students SET points_balance = points_balance + 100 WHERE id = $1',
          [studentId]
        );
        await client.query(`
          INSERT INTO points_ledger (student_id, delta, source, note)
          VALUES ($1, 100, 'bundle_activation', $2)
        `, [studentId, `Core Bundle manually activated by ${adminName}`]);

        await client.query('COMMIT');
        console.log(`[Payment Admin] Bundle activated: student ${studentId} by ${adminName}`);
        return res.json({
          message: 'Bundle activated successfully',
          studentId,
          creditAmount,
          newBalance: newBal
        });
      }

    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Payment Admin] Manual activate error:', err.message);
      res.status(500).json({ error: 'Activation error: ' + err.message });
    } finally {
      client.release();
    }
  });

  // ──────────────────────────────────────────────────────────
  // POST /api/payment/admin/expire-request    (admin auth)
  // Mark a pending request as expired so the student can submit a new one.
  // Body: { requestId: number }
  // ──────────────────────────────────────────────────────────
  router.post('/admin/expire-request', authenticateToken, async (req, res) => {
    try {
      const { requestId } = req.body;
      if (!requestId) return res.status(400).json({ error: 'requestId is required' });

      const result = await pool.query(
        `UPDATE payment_requests SET status = 'expired' WHERE id = $1 AND status = 'pending' RETURNING id`,
        [requestId]
      );

      if (!result.rows[0]) {
        return res.status(404).json({ error: 'Pending request not found' });
      }

      res.json({ message: 'Request expired' });
    } catch (err) {
      console.error('[Payment Admin] Expire request error:', err.message);
      res.status(500).json({ error: 'Error expiring request' });
    }
  });

  return router;
};

// ── Helper: build human-readable instructions ──────────────
function buildInstructions(method, merchantNumber, studentName) {
  if (method === 'mpesa') {
    return [
      `Dial *880# on your Mpesa-registered phone`,
      `Select "Pay Bill" or "Business Payment"`,
      `Enter the LearnHub merchant number: ${merchantNumber}`,
      `When asked for the reference/account, type: ${studentName}`,
      `Enter the amount (minimum M50 for Core Bundle)`,
      `Confirm with your M-PESA PIN`,
      `You will receive an SMS confirmation — keep it`,
      `Return here and wait up to 5 minutes for automatic activation`,
    ];
  }
  return [
    `Dial *151# on your EcoCash-registered phone`,
    `Select "Send Money" then "Merchant Payment"`,
    `Enter the LearnHub merchant number: ${merchantNumber}`,
    `When asked for the reference, type: ${studentName}`,
    `Enter the amount (minimum M50 for Core Bundle)`,
    `Confirm with your EcoCash PIN`,
    `You will receive an SMS confirmation — keep it`,
    `Return here and wait up to 5 minutes for automatic activation`,
  ];
}