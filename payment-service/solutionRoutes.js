'use strict';
// ============================================================
// solutionRoutes.js
// Mount: app.use('/api/solutions', require('./payment-service/solutionRoutes')(pool, authenticateStudent, authenticateToken));
// ============================================================

const express = require('express');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');

const TUTOR_CUT    = 0.75; // 75% to tutor
const PLATFORM_CUT = 0.25; // 25% to LearnHub

// Fixed prices per type
const FIXED_PRICES = {
  'question-paper':  5.00,
  'answer-sheet':   10.00,
  'video-solution': 15.00,
  'custom':          null,
};

function suggestPrice(imageCount) {
  if (imageCount <= 1) return 10.00;
  if (imageCount <= 3) return 20.00;
  if (imageCount <= 6) return 35.00;
  return 50.00;
}

// ── Multer for student question images ───────────────────────
const reqUploadDir = path.join(__dirname, '..', 'uploads', 'request-images');
if (!fs.existsSync(reqUploadDir)) fs.mkdirSync(reqUploadDir, { recursive: true });

const reqUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, reqUploadDir),
    filename:    (req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `req_${Date.now()}_${safe}`);
    },
  }),
  limits:     { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /jpeg|jpg|png|gif|webp|pdf/.test(
      path.extname(file.originalname).toLowerCase().slice(1)
    );
    cb(null, ok);
  },
});

// ── Multer for tutor solution uploads ─────────────────────────
const solUploadDir = path.join(__dirname, '..', 'uploads', 'solutions');
if (!fs.existsSync(solUploadDir)) fs.mkdirSync(solUploadDir, { recursive: true });

const solUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, solUploadDir),
    filename:    (req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `sol_${Date.now()}_${safe}`);
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB for videos
  fileFilter: (req, file, cb) => {
    const ok = /jpeg|jpg|png|gif|webp|pdf|mp4|mov|avi|mkv|docx|doc/.test(
      path.extname(file.originalname).toLowerCase().slice(1)
    );
    cb(null, ok);
  },
});

module.exports = function makeSolutionRouter(pool, authenticateStudent, authenticateToken) {
  const router = express.Router();

  // ────────────────────────────────────────────────────────────
  // STUDENT ENDPOINTS
  // ────────────────────────────────────────────────────────────

  // POST /api/solutions/request
  // Student submits a custom solution request with optional images
  router.post('/request', authenticateStudent, reqUpload.array('images', 5), async (req, res) => {
    try {
      const { request_type, subject, description } = req.body;
      const studentId = req.student.id;

      if (!request_type || !subject || !description) {
        return res.status(400).json({ error: 'request_type, subject, and description are required' });
      }

      if (!FIXED_PRICES.hasOwnProperty(request_type)) {
        return res.status(400).json({ error: 'Invalid request type' });
      }

      const imagePaths = (req.files || []).map(f => f.path);
      const fixedPrice  = FIXED_PRICES[request_type];
      const suggestedPrice = request_type === 'custom' || imagePaths.length > 1
        ? suggestPrice(imagePaths.length)
        : fixedPrice;

      const result = await pool.query(`
        INSERT INTO solution_requests
          (student_id, request_type, subject, description, image_paths,
           fixed_price, suggested_price, status, price_confirmed)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8)
        RETURNING id, request_type, subject, status, fixed_price, suggested_price, created_at
      `, [
        studentId, request_type, subject, description,
        imagePaths.length ? imagePaths : null,
        fixedPrice,
        suggestedPrice,
        fixedPrice !== null, // price_confirmed = true if fixed price type
      ]);

      res.status(201).json({
        message: 'Request submitted successfully',
        request: result.rows[0],
        priceNote: fixedPrice !== null
          ? `Fixed price: M${fixedPrice.toFixed(2)}`
          : `Price will be confirmed by the tutor. Estimated: M${suggestedPrice.toFixed(2)}`,
      });

    } catch (err) {
      console.error('[Solutions] Create request error:', err.message);
      res.status(500).json({ error: 'Error creating request' });
    }
  });

  // GET /api/solutions/my-requests
  // Student views all their requests
  router.get('/my-requests', authenticateStudent, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT
          sr.id, sr.request_type, sr.subject, sr.description,
          sr.status, sr.fixed_price, sr.suggested_price, sr.final_price,
          sr.price_confirmed, sr.is_paid, sr.paid_at,
          sr.solution_note, sr.fulfilled_at,
          sr.created_at,
          -- tutor name (no solution path exposed)
          t.name AS fulfilled_by_name,
          -- how many images submitted
          array_length(sr.image_paths, 1) AS image_count,
          -- has solution (boolean only — no URL)
          (sr.solution_path IS NOT NULL) AS has_solution
        FROM solution_requests sr
        LEFT JOIN admin_users au ON au.id = sr.fulfilled_by_admin_id
        LEFT JOIN tutors t ON t.id = au.tutor_id
        WHERE sr.student_id = $1
        ORDER BY sr.created_at DESC
      `, [req.student.id]);

      res.json(result.rows);
    } catch (err) {
      console.error('[Solutions] My requests error:', err.message);
      res.status(500).json({ error: 'Error fetching requests' });
    }
  });


  // ────────────────────────────────────────────────────────────
  // SOLUTION CHAT ENDPOINTS
  // ────────────────────────────────────────────────────────────
  const MAX_STUDENT_MESSAGES = 5;

  // GET /api/solutions/:id/chat
  // Returns all chat messages for a solution request.
  // Student: must own the request and have paid.
  // Tutor (admin): must be the one who fulfilled it.
  router.get('/:id/chat', async (req, res) => {
    // Accept token from header or query param (same pattern as view-solution)
    const rawToken = (req.headers['authorization'] || '').split(' ')[1] || req.query.token;
    if (!rawToken) return res.status(401).json({ error: 'No token' });

    let role, userId;
    try {
      const jwt     = require('jsonwebtoken');
      const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
      role   = decoded.role;   // 'student' | 'admin'
      userId = decoded.id;
    } catch (_) {
      return res.status(403).json({ error: 'Invalid token' });
    }

    try {
      const srId = parseInt(req.params.id);

      if (role === 'student') {
        // Verify ownership + paid
        const check = await pool.query(
          'SELECT id FROM solution_requests WHERE id=$1 AND student_id=$2 AND is_paid=true',
          [srId, userId]
        );
        if (!check.rows[0]) return res.status(403).json({ error: 'Access denied' });

      } else if (role !== 'admin') {
        return res.status(403).json({ error: 'Access denied' });
      } else {
        // Admin/tutor: must be the fulfiller
        const check = await pool.query(
          'SELECT id FROM solution_requests WHERE id=$1 AND fulfilled_by_admin_id=$2',
          [srId, userId]
        );
        if (!check.rows[0]) return res.status(403).json({ error: 'Access denied' });
      }

      const msgs = await pool.query(`
        SELECT id, sender_role, sender_name, message, created_at
        FROM solution_chats
        WHERE solution_request_id = $1
        ORDER BY created_at ASC
      `, [srId]);

      // Also return how many messages the student has sent (for the limit indicator)
      const countRow = await pool.query(
        `SELECT COUNT(*) FROM solution_chats
         WHERE solution_request_id=$1 AND sender_role='student'`,
        [srId]
      );

      res.json({
        messages:      msgs.rows,
        studentCount:  parseInt(countRow.rows[0].count),
        maxAllowed:    MAX_STUDENT_MESSAGES,
      });
    } catch (err) {
      console.error('[Chat] GET error:', err.message);
      res.status(500).json({ error: 'Error loading chat' });
    }
  });

  // POST /api/solutions/:id/chat
  // Student sends a question. Must own + have paid. Max 5 messages.
  router.post('/:id/chat', authenticateStudent, async (req, res) => {
    try {
      const srId     = parseInt(req.params.id);
      const studentId = req.student.id;
      const message  = (req.body.message || '').trim();

      if (!message) return res.status(400).json({ error: 'Message cannot be empty' });
      if (message.length > 1000) return res.status(400).json({ error: 'Message too long (max 1000 chars)' });

      // Verify ownership and payment
      const sr = await pool.query(
        'SELECT id, subject, student_id FROM solution_requests WHERE id=$1 AND student_id=$2 AND is_paid=true AND status=\'fulfilled\'',
        [srId, studentId]
      );
      if (!sr.rows[0]) return res.status(403).json({ error: 'Access denied or solution not yet paid' });

      // Enforce 5-message cap
      const countRow = await pool.query(
        `SELECT COUNT(*) FROM solution_chats
         WHERE solution_request_id=$1 AND sender_role='student'`,
        [srId]
      );
      const used = parseInt(countRow.rows[0].count);
      if (used >= MAX_STUDENT_MESSAGES) {
        return res.status(403).json({
          error: `You have used all ${MAX_STUDENT_MESSAGES} free follow-up messages for this solution.`,
          limitReached: true,
        });
      }

      // Fetch student name
      const stuRow = await pool.query('SELECT full_name FROM students WHERE id=$1', [studentId]);
      const senderName = stuRow.rows[0]?.full_name || 'Student';

      const result = await pool.query(`
        INSERT INTO solution_chats (solution_request_id, sender_role, sender_id, sender_name, message)
        VALUES ($1, 'student', $2, $3, $4)
        RETURNING id, sender_role, sender_name, message, created_at
      `, [srId, studentId, senderName, message]);

      res.status(201).json({
        message:     result.rows[0],
        studentCount: used + 1,
        maxAllowed:   MAX_STUDENT_MESSAGES,
      });
    } catch (err) {
      console.error('[Chat] POST student error:', err.message);
      res.status(500).json({ error: 'Error sending message' });
    }
  });

  // POST /api/solutions/:id/chat/reply
  // Tutor (admin) replies. Must be the one who fulfilled the request.
  router.post('/:id/chat/reply', authenticateToken, async (req, res) => {
    try {
      const srId    = parseInt(req.params.id);
      const adminId = req.user.id;
      const message = (req.body.message || '').trim();

      if (!message) return res.status(400).json({ error: 'Message cannot be empty' });
      if (message.length > 2000) return res.status(400).json({ error: 'Message too long (max 2000 chars)' });

      // Must be the fulfiller
      const sr = await pool.query(
        'SELECT id FROM solution_requests WHERE id=$1 AND fulfilled_by_admin_id=$2',
        [srId, adminId]
      );
      if (!sr.rows[0]) return res.status(403).json({ error: 'Only the tutor who fulfilled this request can reply' });

      // Fetch tutor name
      const tutorRow = await pool.query(
        'SELECT t.name FROM admin_users au LEFT JOIN tutors t ON t.id=au.tutor_id WHERE au.id=$1',
        [adminId]
      );
      const senderName = tutorRow.rows[0]?.name || 'Tutor';

      const result = await pool.query(`
        INSERT INTO solution_chats (solution_request_id, sender_role, sender_id, sender_name, message)
        VALUES ($1, 'tutor', $2, $3, $4)
        RETURNING id, sender_role, sender_name, message, created_at
      `, [srId, adminId, senderName, message]);

      res.status(201).json({ message: result.rows[0] });
    } catch (err) {
      console.error('[Chat] POST tutor reply error:', err.message);
      res.status(500).json({ error: 'Error sending reply' });
    }
  });

  // GET /api/solutions/admin/chat-summary
  // Returns requests that have unanswered student questions, for the tutor's dashboard.
  router.get('/admin/chat-summary', authenticateToken, async (req, res) => {
    try {
      const adminId = req.user.id;
      const result  = await pool.query(`
        SELECT
          sr.id,
          sr.subject,
          sr.request_type,
          COUNT(sc.id) FILTER (WHERE sc.sender_role = 'student') AS student_messages,
          COUNT(sc.id) FILTER (WHERE sc.sender_role = 'tutor')   AS tutor_replies,
          MAX(sc.created_at) AS last_message_at
        FROM solution_requests sr
        JOIN solution_chats sc ON sc.solution_request_id = sr.id
        WHERE sr.fulfilled_by_admin_id = $1
        GROUP BY sr.id, sr.subject, sr.request_type
        HAVING COUNT(sc.id) FILTER (WHERE sc.sender_role = 'student') >
               COUNT(sc.id) FILTER (WHERE sc.sender_role = 'tutor')
        ORDER BY last_message_at DESC
      `, [adminId]);
      res.json(result.rows);
    } catch (err) {
      console.error('[Chat] Summary error:', err.message);
      res.status(500).json({ error: 'Error loading chat summary' });
    }
  });

    // GET /api/solutions/:id/access-check
  // Check if student can access a fulfilled request — returns wallet state
  router.get('/:id/access-check', authenticateStudent, async (req, res) => {
    try {
      const srResult = await pool.query(`
        SELECT sr.id, sr.status, sr.final_price, sr.fixed_price,
               sr.is_paid, sr.price_confirmed,
               s.cash_balance
        FROM solution_requests sr
        JOIN students s ON s.id = sr.student_id
        WHERE sr.id = $1 AND sr.student_id = $2
      `, [req.params.id, req.student.id]);

      const sr = srResult.rows[0];
      if (!sr) return res.status(404).json({ error: 'Request not found' });

      if (sr.status !== 'fulfilled') {
        return res.json({ canAccess: false, reason: 'not_fulfilled', status: sr.status });
      }
      if (sr.is_paid) {
        return res.json({ canAccess: true, alreadyPaid: true });
      }

      const price      = parseFloat(sr.final_price || sr.fixed_price || 0);
      const balance    = parseFloat(sr.cash_balance || 0);
      const canAfford  = balance >= price;
      const shortfall  = canAfford ? 0 : parseFloat((price - balance).toFixed(2));

      res.json({
        canAccess:   false,
        alreadyPaid: false,
        price,
        balance,
        canAfford,
        shortfall,
        topupUrl:    canAfford ? null : `/payment_portal.html?mode=topup`,
      });
    } catch (err) {
      console.error('[Solutions] Access check error:', err.message);
      res.status(500).json({ error: 'Error checking access' });
    }
  });

  // POST /api/solutions/:id/pay
  // Student pays for a fulfilled request from their wallet
  router.post('/:id/pay', authenticateStudent, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const studentId = req.student.id;
      const srId      = parseInt(req.params.id);

      // Fetch and lock request row
      const srResult = await client.query(`
        SELECT sr.*, au.id AS admin_id, t.name AS tutor_name
        FROM solution_requests sr
        LEFT JOIN admin_users au ON au.id = sr.fulfilled_by_admin_id
        LEFT JOIN tutors t ON t.id = au.tutor_id
        WHERE sr.id = $1 AND sr.student_id = $2
        FOR UPDATE OF sr
      `, [srId, studentId]);

      const sr = srResult.rows[0];
      if (!sr) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Request not found' }); }
      if (sr.status !== 'fulfilled') { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Request is not yet fulfilled' }); }
      if (sr.is_paid) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Already paid' }); }

      // Fetch and lock student balance separately
      const balRow = await client.query(
        'SELECT cash_balance FROM students WHERE id = $1 FOR UPDATE',
        [studentId]
      );

      const price   = parseFloat(sr.final_price || sr.fixed_price || 0);
      const balance = parseFloat(balRow.rows[0]?.cash_balance || 0);

      if (balance < price) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'Insufficient wallet balance',
          balance, price, shortfall: parseFloat((price - balance).toFixed(2)),
        });
      }

      // 1. Deduct from student wallet
      const newBal = parseFloat((balance - price).toFixed(2));
      await client.query(
        'UPDATE students SET cash_balance = $1 WHERE id = $2',
        [newBal, studentId]
      );
      await client.query(`
        INSERT INTO wallet_transactions
          (student_id, amount, balance_after, type, source, note, solution_request_id)
        VALUES ($1, $2, $3, 'debit', 'solution_purchase', $4, $5)
      `, [studentId, -price, newBal, `Paid for ${sr.request_type}: ${sr.subject}`, srId]);

      // 2. Mark request as paid
      await client.query(
        'UPDATE solution_requests SET is_paid = true, paid_at = NOW() WHERE id = $1',
        [srId]
      );

      // 3. Credit tutor 75%
      const tutorCut    = parseFloat((price * TUTOR_CUT).toFixed(2));
      const platformCut = parseFloat((price * PLATFORM_CUT).toFixed(2));

      if (sr.admin_id) {
        // Ensure tutor_earnings row exists
        await client.query(`
          INSERT INTO tutor_earnings (admin_id) VALUES ($1)
          ON CONFLICT (admin_id) DO NOTHING
        `, [sr.admin_id]);

        const teResult = await client.query(`
          UPDATE tutor_earnings
          SET available_balance = available_balance + $1,
              total_earned      = total_earned + $1
          WHERE admin_id = $2
          RETURNING available_balance
        `, [tutorCut, sr.admin_id]);

        await client.query(`
          INSERT INTO tutor_earnings_ledger
            (admin_id, solution_request_id, amount, balance_after, type, note)
          VALUES ($1, $2, $3, $4, 'credit', $5)
        `, [
          sr.admin_id, srId, tutorCut,
          parseFloat(teResult.rows[0].available_balance),
          `75% of M${price}: ${sr.subject} ${sr.request_type} (student payment)`,
        ]);
      }

      // 4. Record platform revenue (25%)
      await client.query(`
        INSERT INTO platform_revenue (solution_request_id, amount, source)
        VALUES ($1, $2, 'solution_request')
      `, [srId, platformCut]);

      await client.query('COMMIT');
      console.log(`[Solutions] Paid: request ${srId}, M${price}, tutor gets M${tutorCut}`);
      res.json({
        message: 'Payment successful — resource unlocked',
        newBalance: newBal,
        tutorEarned: tutorCut,
      });

    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Solutions] Pay error:', err.message);
      res.status(500).json({ error: 'Payment error: ' + err.message });
    } finally {
      client.release();
    }
  });

  // GET /api/solutions/:id/view-solution
  // Streams the solution file ONLY to the student who has paid for it.
  // Accepts token as query param (needed for window.open in browser).
  router.get('/:id/view-solution', async (req, res) => {
    // Accept token from Authorization header OR query param (for window.open)
    const authHeader = req.headers['authorization'];
    const tokenFromHeader = authHeader?.split(' ')[1];
    const tokenFromQuery  = req.query.token;
    const rawToken = tokenFromHeader || tokenFromQuery;

    if (!rawToken) return res.status(401).json({ error: 'No token provided' });

    let studentId;
    try {
      const jwt = require('jsonwebtoken');
      const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
      if (decoded.role !== 'student') return res.status(403).json({ error: 'Student access only' });
      studentId = decoded.id;
    } catch (_) {
      return res.status(403).json({ error: 'Invalid token' });
    }

    try {
      const result = await pool.query(`
        SELECT sr.solution_path, sr.is_paid, sr.status,
               sr.request_type, sr.subject
        FROM solution_requests sr
        WHERE sr.id = $1 AND sr.student_id = $2
      `, [req.params.id, studentId]);

      const sr = result.rows[0];
      if (!sr) return res.status(404).json({ error: 'Request not found' });
      if (sr.status !== 'fulfilled') return res.status(403).json({ error: 'Request not yet fulfilled' });
      if (!sr.is_paid) return res.status(403).json({ error: 'Payment required to access this solution' });
      if (!sr.solution_path) return res.status(404).json({ error: 'Solution file not found' });

      const filePath = path.resolve(sr.solution_path);
      const fs_full  = require('fs');

      if (!fs_full.existsSync(filePath)) {
        return res.status(404).json({ error: 'Solution file missing from server' });
      }

      // Determine content type
      const ext = path.extname(filePath).toLowerCase();
      const MIME = {
        '.pdf':  'application/pdf',
        '.jpg':  'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png':  'image/png',
        '.mp4':  'video/mp4',
        '.mov':  'video/quicktime',
        '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        '.doc':  'application/msword',
      };
      const mimeType = MIME[ext] || 'application/octet-stream';

      // For video files use streaming with range support
      const stat = fs_full.statSync(filePath);
      const range = req.headers.range;

      if (range && mimeType.startsWith('video/')) {
        const parts   = range.replace(/bytes=/, '').split('-');
        const start   = parseInt(parts[0], 10);
        const end     = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
        const chunkSize = end - start + 1;

        res.writeHead(206, {
          'Content-Range':  `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges':  'bytes',
          'Content-Length': chunkSize,
          'Content-Type':   mimeType,
        });
        fs_full.createReadStream(filePath, { start, end }).pipe(res);
      } else {
        // For PDFs and images — inline display; for others — download
        const disposition = (mimeType === 'application/pdf' || mimeType.startsWith('image/') || mimeType.startsWith('video/'))
          ? 'inline'
          : 'attachment';
        const filename = `${sr.subject}_${sr.request_type}${ext}`;

        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
        res.setHeader('Content-Length', stat.size);
        fs_full.createReadStream(filePath).pipe(res);
      }

    } catch (err) {
      console.error('[Solutions] View solution error:', err.message);
      res.status(500).json({ error: 'Error serving solution file' });
    }
  });

  // ────────────────────────────────────────────────────────────
  // ADMIN/TUTOR ENDPOINTS
  // ────────────────────────────────────────────────────────────

  // GET /api/solutions/admin/all
  // All solution requests with optional status filter
  router.get('/admin/all', authenticateToken, async (req, res) => {
    try {
      const { status } = req.query;
      const params = [];
      let where = '';
      if (status) { params.push(status); where = 'WHERE sr.status = $1'; }

      const result = await pool.query(`
        SELECT
          sr.id, sr.request_type, sr.subject, sr.description,
          sr.status, sr.fixed_price, sr.suggested_price, sr.final_price,
          sr.price_confirmed, sr.is_paid,
          sr.image_paths,
          sr.solution_note, sr.fulfilled_at, sr.created_at,
          s.full_name AS student_name, s.username AS student_username,
          s.grade AS student_grade,
          t.name AS fulfilled_by_name,
          array_length(sr.image_paths, 1) AS image_count,
          (sr.solution_path IS NOT NULL) AS has_solution
        FROM solution_requests sr
        JOIN students s ON s.id = sr.student_id
        LEFT JOIN admin_users au ON au.id = sr.fulfilled_by_admin_id
        LEFT JOIN tutors t ON t.id = au.tutor_id
        ${where}
        ORDER BY sr.created_at DESC
        LIMIT 200
      `, params);

      res.json(result.rows);
    } catch (err) {
      console.error('[Solutions Admin] All error:', err.message);
      res.status(500).json({ error: 'Error fetching requests' });
    }
  });

  // GET /api/solutions/admin/request-images/:id
  // Returns image metadata (filename, size) but NOT a download URL
  router.get('/admin/request-images/:id', authenticateToken, async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT image_paths FROM solution_requests WHERE id = $1',
        [req.params.id]
      );
      const sr = result.rows[0];
      if (!sr) return res.status(404).json({ error: 'Not found' });

      // Return image paths as viewable URLs (served via /uploads static route)
      // We expose these for admin viewing only — not for student download
      const images = (sr.image_paths || []).map(p => ({
        filename: path.basename(p),
        viewUrl:  `/uploads/request-images/${path.basename(p)}`,
      }));

      res.json({ images });
    } catch (err) {
      console.error('[Solutions Admin] Images error:', err.message);
      res.status(500).json({ error: 'Error fetching images' });
    }
  });

  // PUT /api/solutions/admin/:id/fulfill
  // Tutor fulfills a request — uploads solution + sets price
  router.put('/admin/:id/fulfill', authenticateToken, solUpload.single('solution'), async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { final_price, solution_note } = req.body;
      const srId   = parseInt(req.params.id);
      const adminId = req.user.id;

      if (!final_price || parseFloat(final_price) <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'final_price is required and must be > 0' });
      }
      if (!req.file) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Solution file is required' });
      }

      // Get the tutor name for logging
      const adminResult = await client.query(
        'SELECT au.username, t.name AS tutor_name FROM admin_users au LEFT JOIN tutors t ON t.id = au.tutor_id WHERE au.id = $1',
        [adminId]
      );
      const tutorName = adminResult.rows[0]?.tutor_name || adminResult.rows[0]?.username || 'Admin';

      const result = await client.query(`
        UPDATE solution_requests
        SET status                = 'fulfilled',
            final_price           = $1,
            price_confirmed       = true,
            fulfilled_by_admin_id = $2,
            fulfilled_at          = NOW(),
            solution_path         = $3,
            solution_note         = $4,
            updated_at            = NOW()
        WHERE id = $5 AND status IN ('pending', 'in_progress')
        RETURNING id, student_id, request_type, subject, final_price
      `, [parseFloat(final_price), adminId, req.file.path, solution_note || null, srId]);

      if (!result.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Request not found or already fulfilled' });
      }

      // Ensure tutor_earnings row exists for this admin
      await client.query(`
        INSERT INTO tutor_earnings (admin_id) VALUES ($1)
        ON CONFLICT (admin_id) DO NOTHING
      `, [adminId]);

      await client.query('COMMIT');

      console.log(`[Solutions] Fulfilled: request ${srId} by ${tutorName}, price M${final_price}`);
      res.json({
        message: `Request fulfilled by ${tutorName}`,
        request: result.rows[0],
        tutorName,
        note: 'Student will be notified. Earnings credited when student pays.',
      });

    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Solutions Admin] Fulfill error:', err.message);
      res.status(500).json({ error: 'Fulfill error: ' + err.message });
    } finally {
      client.release();
    }
  });

  // PUT /api/solutions/admin/:id/status
  // Update status (pending → in_progress etc.)
  router.put('/admin/:id/status', authenticateToken, async (req, res) => {
    try {
      const { status } = req.body;
      const valid = ['pending', 'in_progress', 'cancelled'];
      if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });

      const result = await pool.query(`
        UPDATE solution_requests SET status = $1, updated_at = NOW()
        WHERE id = $2 RETURNING id, status
      `, [status, req.params.id]);

      if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
      res.json(result.rows[0]);
    } catch (err) {
      console.error('[Solutions Admin] Status error:', err.message);
      res.status(500).json({ error: 'Error updating status' });
    }
  });

  // ────────────────────────────────────────────────────────────
  // TUTOR EARNINGS ENDPOINTS
  // ────────────────────────────────────────────────────────────

  // GET /api/solutions/admin/my-earnings
  // A tutor sees ONLY their own earnings — never another tutor's
  router.get('/admin/my-earnings', authenticateToken, async (req, res) => {
    try {
      const adminId = req.user.id;

      const [earningsResult, ledgerResult, cashoutResult] = await Promise.all([
        pool.query(
          'SELECT available_balance, total_earned, total_cashed_out FROM tutor_earnings WHERE admin_id = $1',
          [adminId]
        ),
        pool.query(`
          SELECT tel.id, tel.amount, tel.balance_after, tel.type, tel.note, tel.created_at,
                 sr.request_type, sr.subject, sr.id AS request_id
          FROM tutor_earnings_ledger tel
          LEFT JOIN solution_requests sr ON sr.id = tel.solution_request_id
          WHERE tel.admin_id = $1
          ORDER BY tel.created_at DESC
          LIMIT 50
        `, [adminId]),
        pool.query(
          'SELECT id, amount, status, payment_method, created_at FROM tutor_cashouts WHERE admin_id = $1 ORDER BY created_at DESC LIMIT 20',
          [adminId]
        ),
        // Requests this tutor fulfilled (no solution_path in response)
      ]);

      const fulfilledResult = await pool.query(`
        SELECT sr.id, sr.request_type, sr.subject, sr.final_price,
               sr.is_paid, sr.fulfilled_at,
               s.full_name AS student_name
        FROM solution_requests sr
        JOIN students s ON s.id = sr.student_id
        WHERE sr.fulfilled_by_admin_id = $1
        ORDER BY sr.fulfilled_at DESC
        LIMIT 100
      `, [adminId]);

      res.json({
        earnings:          earningsResult.rows[0] || { available_balance: 0, total_earned: 0, total_cashed_out: 0 },
        ledger:            ledgerResult.rows,
        cashouts:          cashoutResult.rows,
        fulfilledRequests: fulfilledResult.rows,
      });
    } catch (err) {
      console.error('[Solutions] My earnings error:', err.message);
      res.status(500).json({ error: 'Error fetching earnings' });
    }
  });

  // POST /api/solutions/admin/request-cashout
  // Tutor requests a cashout of their available balance
  router.post('/admin/request-cashout', authenticateToken, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const adminId = req.user.id;
      const { amount, payment_method, payment_number } = req.body;

      if (!amount || parseFloat(amount) <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'amount must be > 0' });
      }
      if (!payment_method || !payment_number) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'payment_method and payment_number are required' });
      }

      // Check their available balance — locked row so no race condition
      const teResult = await client.query(
        'SELECT available_balance FROM tutor_earnings WHERE admin_id = $1 FOR UPDATE',
        [adminId]
      );
      const available = parseFloat(teResult.rows[0]?.available_balance || 0);
      const requested = parseFloat(amount);

      if (requested > available) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Requested M${requested.toFixed(2)} exceeds available balance M${available.toFixed(2)}`,
          available,
        });
      }

      // Deduct from available (holds the funds during pending state)
      const newBalance = parseFloat((available - requested).toFixed(2));
      await client.query(
        'UPDATE tutor_earnings SET available_balance = $1 WHERE admin_id = $2',
        [newBalance, adminId]
      );

      // Create cashout record
      const coResult = await client.query(`
        INSERT INTO tutor_cashouts (admin_id, amount, payment_method, payment_number, status)
        VALUES ($1, $2, $3, $4, 'pending')
        RETURNING id, amount, status, created_at
      `, [adminId, requested, payment_method, payment_number]);

      // Ledger entry
      await client.query(`
        INSERT INTO tutor_earnings_ledger (admin_id, amount, balance_after, type, note)
        VALUES ($1, $2, $3, 'cashout', $4)
      `, [adminId, -requested, newBalance, `Cashout request M${requested.toFixed(2)} via ${payment_method}`]);

      await client.query('COMMIT');
      res.status(201).json({
        message: 'Cashout request submitted — admin will process within 24 hours',
        cashout: coResult.rows[0],
        remainingBalance: newBalance,
      });

    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Solutions] Cashout error:', err.message);
      res.status(500).json({ error: 'Cashout error: ' + err.message });
    } finally {
      client.release();
    }
  });

  // GET /api/solutions/admin/all-earnings   (super-admin view — all tutors)
  // Shows each tutor's earnings summary for platform oversight
  router.get('/admin/all-earnings', authenticateToken, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT
          au.id AS admin_id,
          au.username,
          t.name AS tutor_name,
          te.available_balance,
          te.total_earned,
          te.total_cashed_out,
          COUNT(sr.id) FILTER (WHERE sr.status = 'fulfilled') AS fulfilled_count,
          COUNT(sr.id) FILTER (WHERE sr.is_paid = true)       AS paid_count
        FROM admin_users au
        LEFT JOIN tutors t ON t.id = au.tutor_id
        LEFT JOIN tutor_earnings te ON te.admin_id = au.id
        LEFT JOIN solution_requests sr ON sr.fulfilled_by_admin_id = au.id
        GROUP BY au.id, au.username, t.name, te.available_balance, te.total_earned, te.total_cashed_out
        ORDER BY te.total_earned DESC NULLS LAST
      `);
      res.json(result.rows);
    } catch (err) {
      console.error('[Solutions] All earnings error:', err.message);
      res.status(500).json({ error: 'Error fetching earnings' });
    }
  });

  // GET /api/solutions/admin/cashout-requests   (super-admin — all pending cashouts)
  router.get('/admin/cashout-requests', authenticateToken, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT tc.*, au.username, t.name AS tutor_name
        FROM tutor_cashouts tc
        JOIN admin_users au ON au.id = tc.admin_id
        LEFT JOIN tutors t ON t.id = au.tutor_id
        WHERE tc.status = 'pending'
        ORDER BY tc.created_at ASC
      `);
      res.json(result.rows);
    } catch (err) {
      console.error('[Solutions] Cashout list error:', err.message);
      res.status(500).json({ error: 'Error fetching cashouts' });
    }
  });

  // POST /api/solutions/admin/approve-cashout/:id   (super-admin)
  router.post('/admin/approve-cashout/:id', authenticateToken, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { admin_note } = req.body;
      const cashoutId  = parseInt(req.params.id);
      const approvedBy = req.user.id;

      const coResult = await client.query(
        'SELECT * FROM tutor_cashouts WHERE id = $1 AND status = $2 FOR UPDATE',
        [cashoutId, 'pending']
      );
      const co = coResult.rows[0];
      if (!co) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Cashout not found or not pending' }); }

      await client.query(`
        UPDATE tutor_cashouts
        SET status = 'approved', approved_by = $1, approved_at = NOW(), admin_note = $2
        WHERE id = $3
      `, [approvedBy, admin_note || null, cashoutId]);

      // Update total_cashed_out
      await client.query(
        'UPDATE tutor_earnings SET total_cashed_out = total_cashed_out + $1 WHERE admin_id = $2',
        [co.amount, co.admin_id]
      );

      await client.query('COMMIT');
      res.json({ message: `Cashout of M${co.amount} approved for admin ${co.admin_id}` });
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Solutions] Approve cashout error:', err.message);
      res.status(500).json({ error: 'Error approving cashout' });
    } finally {
      client.release();
    }
  });

  // POST /api/solutions/admin/reject-cashout/:id
  router.post('/admin/reject-cashout/:id', authenticateToken, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { admin_note } = req.body;
      const cashoutId = parseInt(req.params.id);

      const coResult = await client.query(
        'SELECT * FROM tutor_cashouts WHERE id = $1 AND status = $2 FOR UPDATE',
        [cashoutId, 'pending']
      );
      const co = coResult.rows[0];
      if (!co) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Not found or not pending' }); }

      // Refund the held amount back to available_balance
      await client.query(
        'UPDATE tutor_earnings SET available_balance = available_balance + $1 WHERE admin_id = $2',
        [co.amount, co.admin_id]
      );

      await client.query(`
        UPDATE tutor_cashouts SET status = 'rejected', approved_by = $1, approved_at = NOW(), admin_note = $2
        WHERE id = $3
      `, [req.user.id, admin_note || null, cashoutId]);

      // Reverse ledger entry
      const teResult = await pool.query('SELECT available_balance FROM tutor_earnings WHERE admin_id = $1', [co.admin_id]);
      await client.query(`
        INSERT INTO tutor_earnings_ledger (admin_id, amount, balance_after, type, note)
        VALUES ($1, $2, $3, 'credit', 'Cashout rejected — amount returned to balance')
      `, [co.admin_id, co.amount, teResult.rows[0].available_balance]);

      await client.query('COMMIT');
      res.json({ message: 'Cashout rejected — amount returned to tutor balance' });
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Solutions] Reject cashout error:', err.message);
      res.status(500).json({ error: 'Error rejecting cashout' });
    } finally {
      client.release();
    }
  });


  return router;
};