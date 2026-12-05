require('dotenv').config();

if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.');
}

const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');
const WebSocket = require('ws');
const http = require('http');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const crypto = require('crypto');

// Payment microservice router
const paymentRoutes   = require('./payment-service/paymentRoutes');
// Solution requests router
const solutionRoutes  = require('./payment-service/solutionRoutes');
// AI question generation proxy (HuggingFace — avoids browser CORS)
const aiRoutes        = require('./ai_routes');

const app = express();
const PORT = process.env.PORT || 3000;

const JWT_SECRET = process.env.JWT_SECRET;
const DELETE_PASSWORD_HASH = '$2b$10$9k3Qz8J8k2j3m4n5p6q7r8s9t0u1v2w3x4y5z6a7b8c9d0e1f2g3';

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use('/images', express.static(path.join(__dirname, 'images')));
app.use(express.static(path.join(__dirname, '.')));

// ==============================================
// AUTHENTICATION MIDDLEWARE
// ==============================================

// Admin auth middleware
const authenticateToken = (req, res, next) => {
    const token = req.headers['authorization']?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Access denied' });
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (error) {
        console.error('Token verification error:', error);
        res.status(403).json({ error: 'Invalid token' });
    }
};

// Student auth middleware
const authenticateStudent = (req, res, next) => {
    const token = req.headers['authorization']?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Access denied' });
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.role !== 'student') return res.status(403).json({ error: 'Student access only' });
        req.student = decoded;
        next();
    } catch (error) {
        res.status(403).json({ error: 'Invalid token' });
    }
};

// ==============================================
// DATABASE
// ==============================================

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production'
        ? { rejectUnauthorized: false }
        : false
});

pool.connect((err, client, release) => {
    if (err) {
        console.error('Database connection error:', err.stack);
    } else {
        console.log('Database connected successfully');
        release();
    }
});

// ==============================================
// WEBSOCKET
// ==============================================

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const adminClients = new Map();
const clients = new Set();

wss.on('connection', (ws, req) => {
    console.log(`WebSocket client connected from ${req.socket.remoteAddress}:${req.socket.remotePort}`);
    ws.isAdmin = false;
    ws.adminId = null;
    clients.add(ws);

    ws.on('message', (data) => {
        const message = JSON.parse(data.toString());
        if (message.type === 'admin_login' && message.adminId) {
            ws.isAdmin = true;
            ws.adminId = message.adminId;
            adminClients.set(message.adminId, ws);
            console.log(`Admin ${message.adminId} registered with WebSocket`);
        }
    });

    ws.on('close', (code, reason) => {
        console.log(`WebSocket client disconnected: code=${code}, reason=${reason}`);
        if (ws.isAdmin && ws.adminId) adminClients.delete(ws.adminId);
        clients.delete(ws);
    });

    ws.on('error', (error) => {
        console.error('WebSocket server error:', error);
        if (ws.isAdmin && ws.adminId) adminClients.delete(ws.adminId);
        clients.delete(ws);
    });
});

wss.on('error', (error) => {
    console.error('WebSocket server error:', error);
});

function broadcastNotification(type, message = null) {
    console.log('Broadcasting notification:', type);
    let clientCount = 0;

    const defaultMessages = {
        'booking': 'New booking',
        'booking_deleted': 'Booking deleted',
        'bookings_archived': 'Bookings archived',
        'booking_restored': 'Booking restored',
        'contact': 'New message',
        'contact_deleted': 'Message deleted',
        'announcement': 'New announcement posted',
        'announcement_deleted': 'Announcement deleted',
        'tutor_added': 'New tutor added',
        'tutor_deleted': 'Tutor removed',
        'subject_added': 'New subject added',
        'subject_updated': 'Subject updated',
        'review_added': 'New review added',
        'review_updated': 'Review updated',
        'review_deleted': 'Review deleted',
        'payment_received': 'Payment received',
        'bundle_activated': 'Bundle activated',
    };

    const notification = {
        type: type,
        message: message || defaultMessages[type] || 'Notification',
        isBrowserNotification: true
    };

    adminClients.forEach((ws, adminId) => {
        if (ws.readyState === WebSocket.OPEN) {
            try {
                ws.send(JSON.stringify(notification));
                clientCount++;
            } catch (error) {
                console.error(`Error sending to admin ${adminId}:`, error);
                adminClients.delete(adminId);
            }
        }
    });
    console.log(`Notification sent to ${clientCount} admin clients`);
}

// ==============================================
// PAYMENT MICROSERVICE
// ==============================================

app.use('/api/payment',   paymentRoutes(pool, authenticateStudent, authenticateToken));
app.use('/api/solutions', solutionRoutes(pool, authenticateStudent, authenticateToken));

// ── AI Question Generation Proxy ──────────────────────────────────
// Routes: POST /api/ai/generate  POST /api/ai/recommend  POST /api/ai/warmup
// Calls HuggingFace server-side so the browser never hits CORS issues.
app.use('/api/ai', aiRoutes);

// Serve request images for admin viewing only (token-gated, no student access)
app.use('/uploads/request-images', authenticateToken,
    express.static(path.join(__dirname, 'uploads', 'request-images'))
);
// Solution files are NEVER served as static — admins see metadata only

// ==============================================
// ADMIN AUTHENTICATION ENDPOINTS
// ==============================================

app.post('/api/verify-delete-password', async (req, res) => {
    try {
        const { password } = req.body;
        const isMatch = await bcrypt.compare(password, DELETE_PASSWORD_HASH);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid delete password' });
        }
        res.status(200).json({ message: 'Password verified' });
    } catch (error) {
        console.error('Error verifying delete password:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/api/admin/register', async (req, res) => {
    try {
        const { tutorId, username, password } = req.body;
        console.log('Admin registration attempt:', { tutorId, username });

        const tutorResult = await pool.query('SELECT id FROM tutors WHERE id = $1', [tutorId]);
        if (tutorResult.rows.length === 0) {
            return res.status(400).json({ error: 'Invalid tutor ID' });
        }

        const existingUser = await pool.query('SELECT id FROM admin_users WHERE username = $1', [username]);
        if (existingUser.rows.length > 0) {
            return res.status(400).json({ error: 'Username already exists' });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const result = await pool.query(
            'INSERT INTO admin_users (tutor_id, username, password_hash) VALUES ($1, $2, $3) RETURNING id, username',
            [tutorId, username, passwordHash]
        );

        console.log('Admin registered:', result.rows[0]);
        res.status(201).json({ message: 'Registration successful' });
    } catch (error) {
        console.error('Error during registration:', error.message);
        res.status(500).json({ error: 'Error during registration' });
    }
});

app.post('/api/admin/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        console.log('Admin login attempt:', { username });

        const result = await pool.query('SELECT * FROM admin_users WHERE username = $1', [username]);
        const admin = result.rows[0];

        if (!admin) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }

        const isMatch = await bcrypt.compare(password, admin.password_hash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }

        const token = jwt.sign({ id: admin.id, username: admin.username }, JWT_SECRET, { expiresIn: '1h' });
        console.log('Admin logged in:', username);
        res.status(200).json({ token });
    } catch (error) {
        console.error('Error during login:', error.message);
        res.status(500).json({ error: 'Error during login' });
    }
});

// ==============================================
// PASSWORD RESET ENDPOINTS
// ==============================================

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

app.post('/api/admin/forgot-password', async (req, res) => {
    try {
        const { username } = req.body;

        if (!username || typeof username !== 'string' || username.trim() === '') {
            return res.status(400).json({ error: 'Username is required' });
        }

        const trimmedUsername = username.trim();
        console.log(`Forgot-password request for username: "${trimmedUsername}"`);

        const result = await pool.query(`
            SELECT
                au.id AS admin_id,
                au.username,
                t.email AS tutor_email
            FROM admin_users au
            LEFT JOIN tutors t ON au.tutor_id = t.id
            WHERE au.username ILIKE $1
        `, [trimmedUsername]);

        if (result.rows.length === 0 || !result.rows[0].tutor_email) {
            return res.status(200).json({
                message: 'If an account with that username exists, a reset link has been sent to the associated email.'
            });
        }

        const { admin_id, tutor_email } = result.rows[0];
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

        await pool.query(`
            INSERT INTO password_reset_tokens (admin_id, token, expires_at)
            VALUES ($1, $2, $3)
            ON CONFLICT DO NOTHING
        `, [admin_id, token, expiresAt]);

        const baseUrl = process.env.APP_URL || 'http://localhost:3000';
        const resetUrl = `${baseUrl}/reset_password.html?token=${token}`;

        await transporter.sendMail({
            from: `"LearnHub Admin" <${process.env.EMAIL_USER}>`,
            to: tutor_email,
            subject: 'LearnHub Admin Password Reset Request',
            text: `Hello,\n\nA password reset was requested for your LearnHub admin account (${trimmedUsername}).\n\nUse this link to reset your password:\n${resetUrl}\n\nThis link will expire in 1 hour.\n\nIf you did not request this reset, please ignore this email or contact support.\n\nBest regards,\nLearnHub Team`,
            html: `
                <h2>Password Reset Request</h2>
                <p>Hello,</p>
                <p>A password reset was requested for your LearnHub admin account (<strong>${trimmedUsername}</strong>).</p>
                <p style="margin: 25px 0;">
                    <a href="${resetUrl}" style="background-color: #3498db; color: white; padding: 12px 28px; text-decoration: none; border-radius: 5px; font-weight: bold;">
                        Reset Your Password
                    </a>
                </p>
                <p>This link will expire in 1 hour.</p>
                <p>If you did not request this reset, please ignore this email or contact support.</p>
                <p>Best regards,<br>LearnHub Team</p>
            `
        });

        console.log(`Reset email sent to ${tutor_email}`);
        res.status(200).json({
            message: 'If an account with that username exists, a reset link has been sent to the associated email.'
        });

    } catch (err) {
        console.error('Forgot password endpoint error:', err.message);
        res.status(200).json({
            message: 'If an account with that username exists, a reset link has been sent to the associated email.'
        });
    }
});

app.post('/api/admin/reset-password', async (req, res) => {
    try {
        const { token, newPassword } = req.body;
        if (!token || !newPassword) {
            return res.status(400).json({ error: 'Token and new password are required' });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters' });
        }

        const tokenResult = await pool.query(`
            SELECT admin_id
            FROM password_reset_tokens
            WHERE token = $1 AND expires_at > NOW()
        `, [token]);

        if (tokenResult.rows.length === 0) {
            return res.status(400).json({ error: 'Invalid or expired reset token' });
        }

        const adminId = tokenResult.rows[0].admin_id;
        const hashed = await bcrypt.hash(newPassword, 10);

        await pool.query(`
            UPDATE admin_users
            SET password_hash = $1
            WHERE id = $2
        `, [hashed, adminId]);

        await pool.query('DELETE FROM password_reset_tokens WHERE token = $1', [token]);

        res.status(200).json({ message: 'Password reset successfully. You can now log in.' });
    } catch (err) {
        console.error('Reset password endpoint error:', err);
        res.status(500).json({ error: 'Server error - please try again' });
    }
});

app.get('/test-send-email', async (req, res) => {
    try {
        const info = await transporter.sendMail({
            from: `"Test" <${process.env.EMAIL_USER}>`,
            to: 'pitsophinnias@gmail.com',
            subject: 'Test Email - LearnHub Local',
            text: 'This is a manual test from your server.\nTime: ' + new Date().toISOString(),
            html: '<h2>Test Email</h2><p>This is a manual test from your local server.</p><p>Time: ' + new Date().toISOString() + '</p>'
        });
        console.log('Test email sent - message ID:', info.messageId);
        res.send('Test email sent! Check inbox/spam. Message ID: ' + info.messageId);
    } catch (err) {
        console.error('Test email failed:', err.message);
        res.status(500).send('Failed: ' + err.message);
    }
});

// ==============================================
// CONTACT ENDPOINTS
// ==============================================

app.post('/api/contact', async (req, res) => {
    try {
        const { name, number, message } = req.body;
        console.log('Received contact form:', { name, number, message });
        const result = await pool.query(
            'INSERT INTO contacts (name, number, message) VALUES ($1, $2, $3) RETURNING *',
            [name, number, message]
        );
        console.log('Contact saved:', result.rows[0]);
        broadcastNotification('contact');
        res.status(200).json({ message: 'Message saved successfully', data: result.rows[0] });
    } catch (error) {
        console.error('Error saving message:', error.message);
        res.status(500).json({ error: 'Error saving message' });
    }
});

app.get('/api/contacts', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM contacts ORDER BY created_at DESC');
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching contacts:', error.message);
        res.status(500).json({ error: 'Error fetching contacts' });
    }
});

app.delete('/api/contacts/:number', authenticateToken, async (req, res) => {
    try {
        const { number } = req.params;
        const result = await pool.query('DELETE FROM contacts WHERE number = $1 RETURNING *', [number]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Contact not found' });
        }
        broadcastNotification('contact_deleted');
        res.status(200).json({ message: 'Contact deleted successfully' });
    } catch (error) {
        console.error('Error deleting contact:', error.message);
        res.status(500).json({ error: 'Error deleting contact' });
    }
});

// ==============================================
// TUTOR ENDPOINTS
// ==============================================

app.get('/api/tutors/:subject', async (req, res) => {
    try {
        const subject = req.params.subject.toLowerCase();

        const queryFromTutorSubjects = `
            SELECT DISTINCT t.*
            FROM tutors t
            JOIN tutor_subjects ts ON t.id = ts.tutor_id
            JOIN subjects s ON ts.subject_id = s.id
            WHERE LOWER(s.name) = $1
              AND t.is_active = true
              AND s.is_available = true
            ORDER BY t.rating DESC
        `;

        const result1 = await pool.query(queryFromTutorSubjects, [subject]);

        if (result1.rows.length === 0) {
            const result2 = await pool.query(
                'SELECT DISTINCT t.* FROM tutors t WHERE $1 = ANY(LOWER(t.subjects::text)::text[]) AND t.is_active = true ORDER BY t.rating DESC',
                [subject]
            );
            return res.status(200).json(result2.rows);
        }

        res.status(200).json(result1.rows);
    } catch (error) {
        console.error('Error fetching tutors:', error.message);
        try {
            const fallbackResult = await pool.query(
                'SELECT * FROM tutors WHERE $1 = ANY(LOWER(subjects::text)::text[]) AND is_active = true ORDER BY rating DESC',
                [req.params.subject.toLowerCase()]
            );
            res.status(200).json(fallbackResult.rows);
        } catch (fallbackError) {
            res.status(500).json({ error: 'Error fetching tutors' });
        }
    }
});

app.get('/api/tutors/:level/:subject', async (req, res) => {
    try {
        const { level, subject } = req.params;

        const query = `
            SELECT DISTINCT t.*
            FROM tutors t
            JOIN tutor_subjects ts ON t.id = ts.tutor_id
            JOIN subjects s ON ts.subject_id = s.id
            WHERE LOWER(s.name) = $1
              AND t.is_active = true
              AND s.is_available = true
              AND (
                  (s.level = 'both' AND (t.level = $2 OR t.level = 'both')) OR
                  (s.level = $2 AND (t.level = $2 OR t.level = 'both'))
              )
            ORDER BY t.rating DESC
        `;

        const result = await pool.query(query, [subject.toLowerCase(), level]);

        if (result.rows.length === 0) {
            const fallbackResult = await pool.query(
                `SELECT DISTINCT t.* FROM tutors t
                 WHERE $1 = ANY(LOWER(t.subjects::text)::text[])
                   AND t.is_active = true
                   AND (t.level = $2 OR t.level = 'both')
                 ORDER BY t.rating DESC`,
                [subject.toLowerCase(), level]
            );
            return res.status(200).json(fallbackResult.rows);
        }

        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching tutors:', error.message);
        res.status(500).json({ error: 'Error fetching tutors' });
    }
});

app.get('/api/tutors/active', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT t.*,
                   ARRAY_AGG(DISTINCT s.name) as subject_names,
                   ARRAY_AGG(DISTINCT s.icon) as subject_icons
            FROM tutors t
            LEFT JOIN tutor_subjects ts ON t.id = ts.tutor_id
            LEFT JOIN subjects s ON ts.subject_id = s.id
            WHERE t.is_active = TRUE
            GROUP BY t.id
            ORDER BY t.rating DESC, t.name
        `);
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching active tutors:', error.message);
        res.status(500).json({ error: 'Error fetching active tutors' });
    }
});

app.get('/api/admin/tutors', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM tutors ORDER BY created_at DESC');
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching tutors for admin:', error.message);
        res.status(500).json({ error: 'Error fetching tutors for admin' });
    }
});

app.get('/api/admin/tutors-by-level', authenticateToken, async (req, res) => {
    try {
        const { level } = req.query;
        let query = 'SELECT * FROM tutors WHERE is_active = true ORDER BY name';
        let params = [];

        if (level === 'primary') {
            query = 'SELECT * FROM tutors WHERE (level = $1 OR level = $2) AND is_active = true ORDER BY name';
            params = ['primary', 'both'];
        } else if (level === 'high') {
            query = 'SELECT * FROM tutors WHERE (level = $1 OR level = $2) AND is_active = true ORDER BY name';
            params = ['high', 'both'];
        }

        const result = await pool.query(query, params);
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching tutors by level:', error.message);
        res.status(500).json({ error: 'Error fetching tutors' });
    }
});

app.post('/api/admin/tutors', authenticateToken, async (req, res) => {
    try {
        const { name, subjects, rating, experience, image, bio, level } = req.body;

        if (!level || !['primary', 'high', 'both'].includes(level)) {
            return res.status(400).json({ error: 'Invalid tutor level. Must be primary, high, or both' });
        }

        let subjectsArray = subjects;
        if (Array.isArray(subjects)) {
            subjectsArray = `{${subjects.map(s => s.trim().toLowerCase()).join(',')}}`;
        } else if (typeof subjects === 'string') {
            subjectsArray = `{${subjects.split(',').map(s => s.trim().toLowerCase()).join(',')}}`;
        }

        const result = await pool.query(
            `INSERT INTO tutors (name, subjects, rating, experience, image, bio, is_active, level)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [name, subjectsArray, rating, experience, image, bio || '', true, level]
        );

        broadcastNotification('tutor_added');
        res.status(201).json({ message: 'Tutor added successfully', tutor: result.rows[0] });
    } catch (error) {
        console.error('Error adding tutor:', error.message);
        res.status(500).json({ error: 'Error adding tutor', details: error.message });
    }
});

app.put('/api/admin/tutors/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { name, subjects, rating, experience, image, bio, is_active, level } = req.body;

        let subjectsArray = subjects;
        if (subjects && Array.isArray(subjects)) {
            subjectsArray = `{${subjects.map(s => s.trim().toLowerCase()).join(',')}}`;
        }

        const result = await pool.query(
            `UPDATE tutors
             SET name = COALESCE($1, name),
                 subjects = COALESCE($2, subjects),
                 rating = COALESCE($3, rating),
                 experience = COALESCE($4, experience),
                 image = COALESCE($5, image),
                 bio = COALESCE($6, bio),
                 is_active = COALESCE($7, is_active),
                 level = COALESCE($8, level)
             WHERE id = $9
             RETURNING *`,
            [name, subjectsArray, rating, experience, image, bio, is_active, level, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Tutor not found' });
        }

        res.status(200).json({ message: 'Tutor updated successfully', tutor: result.rows[0] });
    } catch (error) {
        console.error('Error updating tutor:', error.message);
        res.status(500).json({ error: 'Error updating tutor' });
    }
});

app.delete('/api/admin/tutors/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { deletePassword } = req.body;

        const isMatch = await bcrypt.compare(deletePassword, DELETE_PASSWORD_HASH);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid delete password' });
        }

        const result = await pool.query('DELETE FROM tutors WHERE id = $1 RETURNING *', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Tutor not found' });
        }

        broadcastNotification('tutor_deleted');
        res.status(200).json({ message: 'Tutor deleted successfully' });
    } catch (error) {
        console.error('Error deleting tutor:', error.message);
        res.status(500).json({ error: 'Error deleting tutor' });
    }
});

app.get('/api/admin/sync-tutor-subjects', authenticateToken, async (req, res) => {
    try {
        const tutorsResult = await pool.query('SELECT id, subjects FROM tutors WHERE is_active = true');
        const tutors = tutorsResult.rows;
        let addedCount = 0, errorCount = 0;

        for (const tutor of tutors) {
            if (tutor.subjects && Array.isArray(tutor.subjects) && tutor.subjects.length > 0) {
                for (const subjectName of tutor.subjects) {
                    try {
                        const subjectResult = await pool.query(
                            'SELECT id FROM subjects WHERE LOWER(name) = $1 AND is_available = true',
                            [subjectName.toLowerCase()]
                        );
                        if (subjectResult.rows.length > 0) {
                            await pool.query(
                                'INSERT INTO tutor_subjects (tutor_id, subject_id) VALUES ($1, $2) ON CONFLICT (tutor_id, subject_id) DO NOTHING',
                                [tutor.id, subjectResult.rows[0].id]
                            );
                            addedCount++;
                        }
                    } catch (error) {
                        errorCount++;
                    }
                }
            }
        }

        res.status(200).json({ message: 'Sync completed', added: addedCount, errors: errorCount });
    } catch (error) {
        console.error('Error syncing tutor subjects:', error.message);
        res.status(500).json({ error: 'Error syncing tutor subjects' });
    }
});

// ==============================================
// SUBJECT ENDPOINTS
// ==============================================

app.get('/api/subjects', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT s.*,
                   COUNT(DISTINCT ts.tutor_id) as tutor_count
            FROM subjects s
            LEFT JOIN tutor_subjects ts ON s.id = ts.subject_id
            WHERE s.is_available = TRUE
            GROUP BY s.id
            ORDER BY s.name
        `);
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching subjects:', error.message);
        res.status(500).json({ error: 'Error fetching subjects' });
    }
});

app.get('/api/primary/subjects', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT s.*,
                   COUNT(DISTINCT ts.tutor_id) FILTER (WHERE t.level = 'primary' OR t.level = 'both') as tutor_count
            FROM subjects s
            LEFT JOIN tutor_subjects ts ON s.id = ts.subject_id
            LEFT JOIN tutors t ON ts.tutor_id = t.id AND t.is_active = TRUE
            WHERE s.is_available = TRUE
              AND (s.level = 'primary' OR s.level = 'both')
            GROUP BY s.id
            ORDER BY s.name
        `);
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching primary school subjects:', error.message);
        res.status(500).json({ error: 'Error fetching primary school subjects' });
    }
});

app.get('/api/high/subjects', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT s.*,
                   COUNT(DISTINCT ts.tutor_id) FILTER (WHERE t.level = 'high' OR t.level = 'both') as tutor_count
            FROM subjects s
            LEFT JOIN tutor_subjects ts ON s.id = ts.subject_id
            LEFT JOIN tutors t ON ts.tutor_id = t.id AND t.is_active = TRUE
            WHERE s.is_available = TRUE
              AND (s.level = 'high' OR s.level = 'both')
            GROUP BY s.id
            ORDER BY s.name
        `);
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching high school subjects:', error.message);
        res.status(500).json({ error: 'Error fetching high school subjects' });
    }
});

app.get('/api/admin/subjects', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT s.*,
                   COUNT(DISTINCT ts.tutor_id) as total_tutor_count,
                   COUNT(DISTINCT ts.tutor_id) FILTER (WHERE t.level = 'primary' OR t.level = 'both') as primary_tutor_count,
                   COUNT(DISTINCT ts.tutor_id) FILTER (WHERE t.level = 'high' OR t.level = 'both') as high_tutor_count,
                   STRING_AGG(DISTINCT t.name, ', ') as tutor_names
            FROM subjects s
            LEFT JOIN tutor_subjects ts ON s.id = ts.subject_id
            LEFT JOIN tutors t ON ts.tutor_id = t.id AND t.is_active = TRUE
            GROUP BY s.id
            ORDER BY s.name
        `);

        const transformedRows = result.rows.map(row => ({
            ...row,
            tutor_count: row.total_tutor_count
        }));

        res.status(200).json(transformedRows);
    } catch (error) {
        console.error('Error fetching subjects for admin:', error.message);
        res.status(500).json({ error: 'Error fetching subjects' });
    }
});

app.post('/api/admin/subjects', authenticateToken, async (req, res) => {
    try {
        const { name, description, icon, level } = req.body;

        if (!level || !['primary', 'high', 'both'].includes(level)) {
            return res.status(400).json({ error: 'Invalid subject level. Must be primary, high, or both' });
        }

        const result = await pool.query(
            'INSERT INTO subjects (name, description, icon, level) VALUES ($1, $2, $3, $4) RETURNING *',
            [name, description, icon || 'fas fa-book', level]
        );

        broadcastNotification('subject_added');
        res.status(201).json({ message: 'Subject added successfully', subject: result.rows[0] });
    } catch (error) {
        console.error('Error adding subject:', error.message);
        if (error.code === '23505') {
            res.status(400).json({ error: 'Subject already exists' });
        } else {
            res.status(500).json({ error: 'Error adding subject' });
        }
    }
});

app.put('/api/admin/subjects/:subjectId', authenticateToken, async (req, res) => {
    try {
        const { subjectId } = req.params;
        const { name, description, icon, level } = req.body;

        if (!level || !['primary', 'high', 'both'].includes(level)) {
            return res.status(400).json({ error: 'Invalid subject level. Must be primary, high, or both' });
        }

        const result = await pool.query(
            `UPDATE subjects
             SET name = COALESCE($1, name),
                 description = COALESCE($2, description),
                 icon = COALESCE($3, icon),
                 level = COALESCE($4, level)
             WHERE id = $5
             RETURNING *`,
            [name, description, icon, level, subjectId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Subject not found' });
        }

        broadcastNotification('subject_updated');
        res.status(200).json({ message: 'Subject updated successfully', subject: result.rows[0] });
    } catch (error) {
        console.error('Error updating subject:', error.message);
        if (error.code === '23505') {
            res.status(400).json({ error: 'Subject name already exists' });
        } else {
            res.status(500).json({ error: 'Error updating subject' });
        }
    }
});

app.put('/api/admin/subjects/:subjectId/status', authenticateToken, async (req, res) => {
    try {
        const { subjectId } = req.params;
        const { is_available } = req.body;

        const result = await pool.query(
            'UPDATE subjects SET is_available = $1 WHERE id = $2 RETURNING *',
            [is_available, subjectId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Subject not found' });
        }

        res.status(200).json({ message: 'Subject status updated successfully', subject: result.rows[0] });
    } catch (error) {
        console.error('Error updating subject status:', error.message);
        res.status(500).json({ error: 'Error updating subject status' });
    }
});

// ==============================================
// TUTOR-SUBJECT ASSIGNMENT ENDPOINTS
// ==============================================

app.get('/api/subjects/:subjectId/tutors', async (req, res) => {
    try {
        const { subjectId } = req.params;

        const subjectResult = await pool.query('SELECT level FROM subjects WHERE id = $1', [subjectId]);
        if (subjectResult.rows.length === 0) {
            return res.status(404).json({ error: 'Subject not found' });
        }

        const subjectLevel = subjectResult.rows[0].level;

        const result = await pool.query(`
            SELECT t.*
            FROM tutors t
            JOIN tutor_subjects ts ON t.id = ts.tutor_id
            WHERE ts.subject_id = $1
              AND t.is_active = TRUE
              AND (t.level = $2 OR t.level = 'both')
            ORDER BY t.rating DESC, t.name
        `, [subjectId, subjectLevel]);

        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching tutors for subject:', error.message);
        res.status(500).json({ error: 'Error fetching tutors for subject' });
    }
});

app.get('/api/admin/subjects/:subjectId/tutors', authenticateToken, async (req, res) => {
    try {
        const { subjectId } = req.params;
        const result = await pool.query(`
            SELECT t.*
            FROM tutors t
            JOIN tutor_subjects ts ON t.id = ts.tutor_id
            WHERE ts.subject_id = $1
            ORDER BY t.name
        `, [subjectId]);
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching subject assignments:', error.message);
        res.status(500).json({ error: 'Error fetching subject assignments' });
    }
});

app.post('/api/admin/tutors/:tutorId/subjects/:subjectId', authenticateToken, async (req, res) => {
    try {
        const { tutorId, subjectId } = req.params;

        const tutorCheck = await pool.query('SELECT id, name, level, subjects FROM tutors WHERE id = $1', [tutorId]);
        if (tutorCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Tutor not found' });
        }
        const tutor = tutorCheck.rows[0];

        const subjectCheck = await pool.query('SELECT id, name, level FROM subjects WHERE id = $1', [subjectId]);
        if (subjectCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Subject not found' });
        }
        const subject = subjectCheck.rows[0];

        const isValidAssignment =
            subject.level === 'both' ||
            tutor.level === 'both' ||
            tutor.level === subject.level;

        if (!isValidAssignment) {
            return res.status(400).json({
                error: `Level mismatch: ${tutor.name} is a ${tutor.level} level tutor but ${subject.name} is a ${subject.level} level subject`
            });
        }

        await pool.query(
            'INSERT INTO tutor_subjects (tutor_id, subject_id) VALUES ($1, $2) ON CONFLICT (tutor_id, subject_id) DO NOTHING',
            [tutorId, subjectId]
        );

        let updatedSubjects = tutor.subjects && Array.isArray(tutor.subjects)
            ? (tutor.subjects.includes(subject.name.toLowerCase())
                ? tutor.subjects
                : [...tutor.subjects, subject.name.toLowerCase()])
            : [subject.name.toLowerCase()];

        await pool.query('UPDATE tutors SET subjects = $1 WHERE id = $2', [updatedSubjects, tutorId]);

        res.status(201).json({
            message: 'Tutor assigned to subject successfully',
            tutor: { id: tutor.id, name: tutor.name, level: tutor.level },
            subject: { id: subject.id, name: subject.name, level: subject.level }
        });
    } catch (error) {
        console.error('Error assigning tutor to subject:', error.message);
        res.status(500).json({ error: 'Error assigning tutor to subject' });
    }
});

app.delete('/api/admin/tutors/:tutorId/subjects/:subjectId', authenticateToken, async (req, res) => {
    try {
        const { tutorId, subjectId } = req.params;
        const result = await pool.query(
            'DELETE FROM tutor_subjects WHERE tutor_id = $1 AND subject_id = $2 RETURNING *',
            [tutorId, subjectId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Assignment not found' });
        }

        res.status(200).json({ message: 'Tutor removed from subject successfully' });
    } catch (error) {
        console.error('Error removing tutor from subject:', error.message);
        res.status(500).json({ error: 'Error removing tutor from subject' });
    }
});

app.delete('/api/admin/subjects/:subjectId/assignments', authenticateToken, async (req, res) => {
    try {
        const { subjectId } = req.params;
        const result = await pool.query(
            'DELETE FROM tutor_subjects WHERE subject_id = $1 RETURNING *',
            [subjectId]
        );
        res.status(200).json({ message: 'Assignments cleared successfully', count: result.rows.length });
    } catch (error) {
        console.error('Error clearing assignments:', error.message);
        res.status(500).json({ error: 'Error clearing assignments' });
    }
});

// ==============================================
// BOOKING ENDPOINTS
// ==============================================

app.post('/api/bookings', async (req, res) => {
    try {
        const { tutorId, subject, userNumber, schedule, level } = req.body;
        const result = await pool.query(
            'INSERT INTO bookings (tutor_id, subject, user_number, schedule, tutor_level) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [tutorId, subject, userNumber, schedule, level || 'high']
        );
        broadcastNotification('booking');
        res.status(200).json({ message: 'Booking created successfully', data: result.rows[0] });
    } catch (error) {
        console.error('Error creating booking:', error.message);
        res.status(500).json({ error: 'Error creating booking' });
    }
});

app.get('/api/bookings', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT b.*, t.name AS tutor_name FROM bookings b LEFT JOIN tutors t ON b.tutor_id = t.id ORDER BY b.created_at DESC'
        );
        res.status(200).json(result.rows || []);
    } catch (error) {
        console.error('Error fetching bookings:', error.message);
        res.status(500).json({ error: 'Error fetching bookings', details: error.message });
    }
});

app.get('/api/admin/bookings/:level', authenticateToken, async (req, res) => {
    try {
        const { level } = req.params;
        const result = await pool.query(
            `SELECT b.*, t.name AS tutor_name
             FROM bookings b
             LEFT JOIN tutors t ON b.tutor_id = t.id
             WHERE b.tutor_level = $1
             ORDER BY b.created_at DESC`,
            [level]
        );
        res.status(200).json(result.rows || []);
    } catch (error) {
        console.error(`Error fetching ${level} bookings:`, error.message);
        res.status(500).json({ error: `Error fetching ${level} bookings` });
    }
});

app.delete('/api/bookings/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM bookings WHERE id = $1 RETURNING *', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Booking not found' });
        }
        broadcastNotification('booking_deleted');
        res.status(200).json({ message: 'Booking deleted successfully' });
    } catch (error) {
        console.error('Error deleting booking:', error.message);
        res.status(500).json({ error: 'Error deleting booking' });
    }
});

// ==============================================
// ANNOUNCEMENT ENDPOINTS
// ==============================================

app.get('/api/announcements', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT a.*, au.username AS author FROM announcements a LEFT JOIN admin_users au ON a.created_by = au.id ORDER BY a.created_at DESC'
        );
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching announcements:', error.message);
        res.status(500).json({ error: 'Error fetching announcements' });
    }
});

app.post('/api/announcements', authenticateToken, async (req, res) => {
    try {
        const { title, content } = req.body;
        const created_by = req.user.id;

        const result = await pool.query(
            'INSERT INTO announcements (title, content, created_by) VALUES ($1, $2, $3) RETURNING *',
            [title, content, created_by]
        );

        broadcastNotification('announcement');
        res.status(201).json({ message: 'Announcement created successfully', announcement: result.rows[0] });
    } catch (error) {
        console.error('Error creating announcement:', error.message);
        res.status(500).json({ error: 'Error creating announcement' });
    }
});

app.put('/api/announcements/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { title, content } = req.body;

        const result = await pool.query(
            'UPDATE announcements SET title = $1, content = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *',
            [title, content, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Announcement not found' });
        }

        res.status(200).json({ message: 'Announcement updated successfully', announcement: result.rows[0] });
    } catch (error) {
        console.error('Error updating announcement:', error.message);
        res.status(500).json({ error: 'Error updating announcement' });
    }
});

app.delete('/api/announcements/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM announcements WHERE id = $1 RETURNING *', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Announcement not found' });
        }

        broadcastNotification('announcement_deleted');
        res.status(200).json({ message: 'Announcement deleted successfully' });
    } catch (error) {
        console.error('Error deleting announcement:', error.message);
        res.status(500).json({ error: 'Error deleting announcement' });
    }
});

// ==============================================
// ARCHIVE ENDPOINTS
// ==============================================

app.post('/api/admin/archive-old-bookings', authenticateToken, async (req, res) => {
    try {
        const { days = 7 } = req.body;
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const oldBookings = await client.query(
                `SELECT * FROM bookings WHERE created_at < NOW() - INTERVAL '${days} days'`
            );

            if (oldBookings.rows.length === 0) {
                await client.query('COMMIT');
                return res.status(200).json({ message: 'No bookings to archive', archived: 0 });
            }

            for (const booking of oldBookings.rows) {
                await client.query(
                    `INSERT INTO bookings_archive
                     (tutor_id, subject, user_number, schedule, created_at, original_id)
                     VALUES ($1, $2, $3, $4, $5, $6)`,
                    [booking.tutor_id, booking.subject, booking.user_number,
                     booking.schedule, booking.created_at, booking.id]
                );
                await client.query('DELETE FROM bookings WHERE id = $1', [booking.id]);
            }

            await client.query('COMMIT');
            broadcastNotification('bookings_archived');
            res.status(200).json({ message: 'Old bookings archived successfully', archived: oldBookings.rows.length });
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Error archiving bookings:', error.message);
        res.status(500).json({ error: 'Error archiving bookings' });
    }
});

app.get('/api/admin/archived-bookings', authenticateToken, async (req, res) => {
    try {
        const { page = 1, limit = 20 } = req.query;
        const offset = (page - 1) * limit;

        const countResult = await pool.query('SELECT COUNT(*) FROM bookings_archive');
        const total = parseInt(countResult.rows[0].count);

        const result = await pool.query(
            `SELECT ba.*, t.name AS tutor_name
             FROM bookings_archive ba
             LEFT JOIN tutors t ON ba.tutor_id = t.id
             ORDER BY ba.archived_at DESC, ba.created_at DESC
             LIMIT $1 OFFSET $2`,
            [limit, offset]
        );

        res.status(200).json({
            bookings: result.rows,
            pagination: { page: parseInt(page), limit: parseInt(limit), total, totalPages: Math.ceil(total / limit) }
        });
    } catch (error) {
        console.error('Error fetching archived bookings:', error.message);
        res.status(500).json({ error: 'Error fetching archived bookings' });
    }
});

app.post('/api/admin/restore-archived-booking/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const archivedBooking = await client.query('SELECT * FROM bookings_archive WHERE id = $1', [id]);
            if (archivedBooking.rows.length === 0) {
                return res.status(404).json({ error: 'Archived booking not found' });
            }

            const booking = archivedBooking.rows[0];
            const restored = await client.query(
                `INSERT INTO bookings (tutor_id, subject, user_number, schedule, created_at, tutor_level)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING *`,
                [booking.tutor_id, booking.subject, booking.user_number,
                 booking.schedule, booking.created_at, booking.tutor_level || 'high']
            );

            await client.query('DELETE FROM bookings_archive WHERE id = $1', [id]);
            await client.query('COMMIT');

            broadcastNotification('booking_restored');
            res.status(200).json({ message: 'Booking restored successfully', booking: restored.rows[0] });
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Error restoring booking:', error.message);
        res.status(500).json({ error: 'Error restoring booking' });
    }
});

app.delete('/api/admin/archived-bookings/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM bookings_archive WHERE id = $1 RETURNING *', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Archived booking not found' });
        }

        res.status(200).json({ message: 'Archived booking deleted permanently', booking: result.rows[0] });
    } catch (error) {
        console.error('Error deleting archived booking:', error.message);
        res.status(500).json({ error: 'Error deleting archived booking' });
    }
});

// ==============================================
// REVIEWS ENDPOINTS
// ==============================================

app.get('/api/reviews', async (req, res) => {
    try {
        const tableCheck = await pool.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.tables
                WHERE table_name = 'reviews'
            );
        `);

        if (!tableCheck.rows[0].exists) {
            return res.status(200).json([]);
        }

        const result = await pool.query(
            `SELECT id, full_name, school, grade, subjects, comments, image_path
             FROM reviews
             WHERE is_approved = true
             ORDER BY display_order ASC, created_at DESC`
        );
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching reviews:', error.message);
        res.status(200).json([]);
    }
});

app.get('/api/admin/reviews', authenticateToken, async (req, res) => {
    try {
        const tableCheck = await pool.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.tables
                WHERE table_name = 'reviews'
            );
        `);

        if (!tableCheck.rows[0].exists) {
            return res.status(200).json([]);
        }

        const result = await pool.query(
            `SELECT r.*, au.username AS created_by_username
             FROM reviews r
             LEFT JOIN admin_users au ON r.created_by = au.id
             ORDER BY r.display_order ASC, r.created_at DESC`
        );
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching admin reviews:', error.message);
        res.status(500).json({ error: 'Error fetching reviews' });
    }
});

app.post('/api/admin/reviews', authenticateToken, async (req, res) => {
    try {
        const { full_name, school, grade, subjects, comments, image_path, is_approved, display_order } = req.body;
        const created_by = req.user.id;

        if (!full_name || !school || !subjects || !comments) {
            return res.status(400).json({ error: 'Full name, school, subjects, and comments are required' });
        }

        let subjectsArray = subjects;
        if (!Array.isArray(subjects)) {
            subjectsArray = typeof subjects === 'string'
                ? subjects.split(',').map(s => s.trim()).filter(s => s)
                : [];
        }

        const result = await pool.query(
            `INSERT INTO reviews (full_name, school, grade, subjects, comments, image_path, is_approved, display_order, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING *`,
            [full_name, school, grade || null, subjectsArray, comments, image_path || null, is_approved !== false, display_order || 0, created_by]
        );

        broadcastNotification('review_added');
        res.status(201).json({ message: 'Review added successfully', review: result.rows[0] });
    } catch (error) {
        console.error('Error creating review:', error.message);
        res.status(500).json({ error: 'Error creating review: ' + error.message });
    }
});

app.put('/api/admin/reviews/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { full_name, school, grade, subjects, comments, image_path, is_approved, display_order } = req.body;

        let subjectsArray = subjects;
        if (subjects && !Array.isArray(subjects)) {
            subjectsArray = typeof subjects === 'string'
                ? subjects.split(',').map(s => s.trim()).filter(s => s)
                : subjects;
        }

        const result = await pool.query(
            `UPDATE reviews
             SET full_name = COALESCE($1, full_name),
                 school = COALESCE($2, school),
                 grade = COALESCE($3, grade),
                 subjects = COALESCE($4, subjects),
                 comments = COALESCE($5, comments),
                 image_path = COALESCE($6, image_path),
                 is_approved = COALESCE($7, is_approved),
                 display_order = COALESCE($8, display_order),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $9
             RETURNING *`,
            [full_name, school, grade, subjectsArray, comments, image_path, is_approved, display_order, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Review not found' });
        }

        broadcastNotification('review_updated');
        res.status(200).json({ message: 'Review updated successfully', review: result.rows[0] });
    } catch (error) {
        console.error('Error updating review:', error.message);
        res.status(500).json({ error: 'Error updating review: ' + error.message });
    }
});

app.delete('/api/admin/reviews/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM reviews WHERE id = $1 RETURNING *', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Review not found' });
        }

        broadcastNotification('review_deleted');
        res.status(200).json({ message: 'Review deleted successfully' });
    } catch (error) {
        console.error('Error deleting review:', error.message);
        res.status(500).json({ error: 'Error deleting review' });
    }
});

app.post('/api/admin/reviews/reorder', authenticateToken, async (req, res) => {
    try {
        const { orders } = req.body;
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            for (const item of orders) {
                await client.query('UPDATE reviews SET display_order = $1 WHERE id = $2', [item.display_order, item.id]);
            }
            await client.query('COMMIT');
            res.status(200).json({ message: 'Reviews reordered successfully' });
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Error reordering reviews:', error.message);
        res.status(500).json({ error: 'Error reordering reviews' });
    }
});

// ==============================================
// STUDENT PORTAL ENDPOINTS
// ==============================================

// ── Student Register ──────────────────────────
app.post('/api/student/register', async (req, res) => {
    try {
        const { fullName, grade, school, username, password } = req.body;
        console.log('Student registration attempt:', { username });

        if (!fullName || !username || !password || !grade) {
            return res.status(400).json({ error: 'Full name, username, grade, and password are required' });
        }
        if (username.length < 3) {
            return res.status(400).json({ error: 'Username must be at least 3 characters' });
        }
        if (password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters' });
        }

        const existing = await pool.query('SELECT id FROM students WHERE username = $1', [username.toLowerCase()]);
        if (existing.rows.length > 0) {
            return res.status(400).json({ error: 'Username already taken' });
        }

        const parts    = fullName.trim().split(' ');
        const initials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase();
        const passwordHash = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO students
                (username, password_hash, full_name, grade, school, avatar_initials)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, username, full_name, grade, school, avatar_initials, points_balance, created_at`,
            [username.toLowerCase(), passwordHash, fullName, grade, school || null, initials]
        );

        await pool.query(
            `INSERT INTO leaderboard_entries (student_id) VALUES ($1) ON CONFLICT DO NOTHING`,
            [result.rows[0].id]
        );

        console.log('Student registered:', result.rows[0].username);
        res.status(201).json({ message: 'Registration successful', student: result.rows[0] });
    } catch (error) {
        console.error('Student registration error:', error.message);
        res.status(500).json({ error: 'Error during registration' });
    }
});

// ── Student Login ─────────────────────────────
app.post('/api/student/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        console.log('Student login attempt:', { username });

        const result = await pool.query(
            'SELECT * FROM students WHERE username = $1 AND is_active = true',
            [username.toLowerCase()]
        );
        const student = result.rows[0];

        if (!student) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }

        const isMatch = await bcrypt.compare(password, student.password_hash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }

        // Fetch bundle status — only select is_active so this works even
        // before the migration adds expires_at to core_bundle_status
        let coreBundleActive = false;
        try {
            const bundleResult = await pool.query(
                'SELECT is_active FROM core_bundle_status WHERE student_id = $1',
                [student.id]
            );
            coreBundleActive = bundleResult.rows[0]?.is_active || false;

            // If the migration HAS been run, also check expiry
            try {
                const expiryResult = await pool.query(
                    'SELECT expires_at FROM core_bundle_status WHERE student_id = $1',
                    [student.id]
                );
                const expiresAt = expiryResult.rows[0]?.expires_at;
                if (coreBundleActive && expiresAt && new Date(expiresAt) < new Date()) {
                    coreBundleActive = false;
                    await pool.query(
                        'UPDATE core_bundle_status SET is_active = false WHERE student_id = $1',
                        [student.id]
                    );
                }
            } catch (_) {
                // expires_at column not yet added — safe to ignore until migration runs
            }
        } catch (_) {
            // core_bundle_status table may not exist yet — default to false
        }

        const token = jwt.sign(
            { id: student.id, username: student.username, role: 'student' },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        // cash_balance may not exist yet if migration hasn't run
        const cashBalance = student.cash_balance !== undefined
            ? parseFloat(student.cash_balance || 0)
            : 0;

        console.log('Student logged in:', student.username);
        res.status(200).json({
            token,
            student: {
                id:              student.id,
                username:        student.username,
                fullName:        student.full_name,
                grade:           student.grade,
                school:          student.school,
                avatar:          student.avatar_initials,
                pointsBalance:   student.points_balance,
                cashBalance,
                coreBundleActive,
            }
        });
    } catch (error) {
        console.error('Student login error:', error.message);
        res.status(500).json({ error: 'Error during login' });
    }
});

// ── Refresh token (called by auth.js before expiry) ───────────
app.get('/api/student/refresh', authenticateStudent, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT s.id, s.username, s.full_name, s.grade, s.school,
                    s.avatar_initials, s.points_balance,
                    COALESCE(s.cash_balance, 0) AS cash_balance,
                    COALESCE(cb.is_active, false) AS core_bundle_active
             FROM students s
             LEFT JOIN core_bundle_status cb ON cb.student_id = s.id
             WHERE s.id = $1 AND s.is_active = true`,
            [req.student.id]
        );

        if (!result.rows[0]) {
            return res.status(404).json({ error: 'Student not found' });
        }

        const s = result.rows[0];
        let bundleActive = s.core_bundle_active;

        // Check expiry only if the migration has been run
        try {
            const expiryResult = await pool.query(
                'SELECT expires_at FROM core_bundle_status WHERE student_id = $1',
                [req.student.id]
            );
            const expiresAt = expiryResult.rows[0]?.expires_at;
            if (bundleActive && expiresAt && new Date(expiresAt) < new Date()) {
                await pool.query(
                    'UPDATE core_bundle_status SET is_active = false WHERE student_id = $1',
                    [req.student.id]
                );
                bundleActive = false;
            }
        } catch (_) {
            // expires_at column not yet added — safe to ignore
        }

        const newToken = jwt.sign(
            { id: s.id, username: s.username, role: 'student' },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            token: newToken,
            student: {
                id:              s.id,
                username:        s.username,
                fullName:        s.full_name,
                grade:           s.grade,
                school:          s.school,
                avatar:          s.avatar_initials,
                pointsBalance:   s.points_balance,
                cashBalance:     parseFloat(s.cash_balance || 0),
                coreBundleActive: bundleActive,
            }
        });
    } catch (error) {
        console.error('Token refresh error:', error.message);
        res.status(500).json({ error: 'Error refreshing token' });
    }
});

// ── Get student profile ───────────────────────
app.get('/api/student/profile', authenticateStudent, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT s.id, s.username, s.full_name, s.grade, s.school,
                    s.avatar_initials, s.points_balance,
                    COALESCE(s.cash_balance, 0) AS cash_balance,
                    COALESCE(cb.is_active, false) AS core_bundle_active,
                    cb.activated_at
             FROM students s
             LEFT JOIN core_bundle_status cb ON cb.student_id = s.id
             WHERE s.id = $1`,
            [req.student.id]
        );
        if (!result.rows[0]) return res.status(404).json({ error: 'Student not found' });

        const row = result.rows[0];

        // Check expiry only if the migration has been run
        try {
            const expiryResult = await pool.query(
                'SELECT expires_at FROM core_bundle_status WHERE student_id = $1',
                [req.student.id]
            );
            const expiresAt = expiryResult.rows[0]?.expires_at;
            if (row.core_bundle_active && expiresAt && new Date(expiresAt) < new Date()) {
                await pool.query(
                    'UPDATE core_bundle_status SET is_active = false WHERE student_id = $1',
                    [req.student.id]
                );
                row.core_bundle_active = false;
            }
            row.expires_at = expiresAt || null;
        } catch (_) {
            // expires_at column not yet added — safe to ignore
            row.expires_at = null;
        }

        res.json(row);
    } catch (error) {
        console.error('Get student profile error:', error.message);
        res.status(500).json({ error: 'Error fetching profile' });
    }
});

// ── Activate Core Bundle (demo / manual) ──────
// For real payments, the matching engine in payment-service activates the bundle.
// This endpoint handles the demo "Activate Now" button on the dashboard.
app.post('/api/student/activate-bundle', authenticateStudent, async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const studentId = req.student.id;

        // Check if already active
        const bundleCheck = await client.query(
            'SELECT is_active FROM core_bundle_status WHERE student_id = $1',
            [studentId]
        );
        const existing = bundleCheck.rows[0];
        if (existing?.is_active) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Core Bundle is already active' });
        }

        // Upsert bundle — try with expires_at first (post-migration), fall back without it
        try {
            await client.query(
                `INSERT INTO core_bundle_status
                    (student_id, is_active, activated_at, expires_at, points_awarded)
                 VALUES ($1, true, NOW(), NOW() + INTERVAL '31 days', 100)
                 ON CONFLICT (student_id) DO UPDATE
                   SET is_active    = true,
                       activated_at = NOW(),
                       expires_at   = NOW() + INTERVAL '31 days'`,
                [studentId]
            );
        } catch (_) {
            // expires_at column not yet added — insert without it
            await client.query(
                `INSERT INTO core_bundle_status
                    (student_id, is_active, activated_at, points_awarded)
                 VALUES ($1, true, NOW(), 100)
                 ON CONFLICT (student_id) DO UPDATE
                   SET is_active    = true,
                       activated_at = NOW()`,
                [studentId]
            );
        }

        // Award 100 points
        await client.query(
            'UPDATE students SET points_balance = points_balance + 100 WHERE id = $1',
            [studentId]
        );
        await client.query(
            `INSERT INTO points_ledger (student_id, delta, source, note)
             VALUES ($1, 100, 'bundle_activation', 'Core Bundle demo activation')`,
            [studentId]
        );

        await client.query('COMMIT');

        const updated = await pool.query(
            'SELECT points_balance, COALESCE(cash_balance, 0) AS cash_balance FROM students WHERE id = $1',
            [studentId]
        );

        broadcastNotification('bundle_activated');
        res.json({
            message: 'Core Bundle activated',
            pointsBalance: updated.rows[0].points_balance,
            cashBalance:   parseFloat(updated.rows[0].cash_balance || 0),
        });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Activate bundle error:', error.message);
        res.status(500).json({ error: 'Error activating bundle' });
    } finally {
        client.release();
    }
});

// ── Track free exam used (server-side) ────────
app.post('/api/student/free-exam-used', authenticateStudent, async (req, res) => {
    try {
        await pool.query(
            'UPDATE students SET free_exam_used = true WHERE id = $1',
            [req.student.id]
        );
        res.json({ message: 'Free exam marked as used' });
    } catch (error) {
        console.error('Free exam tracking error:', error.message);
        res.status(500).json({ error: 'Error tracking free exam' });
    }
});

// ── Study Plans — save ────────────────────────
app.post('/api/student/study-plans', authenticateStudent, async (req, res) => {
    try {
        const { subjects, weeks, isPro, aggression, weeksData } = req.body;
        const studentId = req.student.id;

        if (isPro) {
            const student = await pool.query('SELECT points_balance FROM students WHERE id = $1', [studentId]);
            if (student.rows[0].points_balance < 20) {
                return res.status(400).json({ error: 'Insufficient points. Need 20 points to generate a Pro plan.' });
            }
            await pool.query('UPDATE students SET points_balance = points_balance - 20 WHERE id = $1', [studentId]);
            await pool.query(
                `INSERT INTO points_ledger (student_id, delta, source, note)
                 VALUES ($1, -20, 'plan_generation', $2)`,
                [studentId, `Pro plan generated: ${subjects.join(', ')}`]
            );
        }

        const planResult = await pool.query(
            `INSERT INTO study_plans (student_id, subjects, weeks, is_pro)
             VALUES ($1, $2, $3, $4) RETURNING id`,
            [studentId, subjects, weeks, isPro]
        );
        const planId = planResult.rows[0].id;

        for (const week of weeksData) {
            for (const day of week.days) {
                for (const task of day.tasks) {
                    await pool.query(
                        `INSERT INTO study_plan_tasks
                            (plan_id, week_index, day_index, subject, task_text, tip_text)
                         VALUES ($1, $2, $3, $4, $5, $6)`,
                        [planId, week.weekIndex, day.dayIndex, task.subject, task.task, task.tip]
                    );
                }
            }
        }

        res.status(201).json({ message: 'Plan created', planId });
    } catch (error) {
        console.error('Create study plan error:', error.message);
        res.status(500).json({ error: 'Error creating plan' });
    }
});

// ── Study Plans — get all for student ─────────
app.get('/api/student/study-plans', authenticateStudent, async (req, res) => {
    try {
        const plans = await pool.query(
            `SELECT sp.id, sp.subjects, sp.weeks, sp.is_pro, sp.created_at,
                    COUNT(spt.id) FILTER (WHERE spt.is_done) AS done_count,
                    COUNT(spt.id) AS total_count
             FROM study_plans sp
             LEFT JOIN study_plan_tasks spt ON spt.plan_id = sp.id
             WHERE sp.student_id = $1
             GROUP BY sp.id
             ORDER BY sp.created_at DESC`,
            [req.student.id]
        );
        res.json(plans.rows);
    } catch (error) {
        console.error('Get study plans error:', error.message);
        res.status(500).json({ error: 'Error fetching plans' });
    }
});

// ── Mark task done/missed ─────────────────────
app.put('/api/student/study-plans/:planId/tasks/:taskId', authenticateStudent, async (req, res) => {
    try {
        const { isDone, missReason } = req.body;
        const { taskId, planId }     = req.params;

        const planCheck = await pool.query(
            'SELECT id FROM study_plans WHERE id = $1 AND student_id = $2',
            [planId, req.student.id]
        );
        if (!planCheck.rows[0]) return res.status(404).json({ error: 'Plan not found' });

        await pool.query(
            `UPDATE study_plan_tasks
             SET is_done = $1, completed_at = $2
             WHERE id = $3`,
            [isDone, isDone ? new Date() : null, taskId]
        );

        if (isDone) {
            await pool.query(
                'UPDATE students SET points_balance = GREATEST(0, points_balance - 1) WHERE id = $1',
                [req.student.id]
            );
            await pool.query(
                `INSERT INTO points_ledger (student_id, delta, source, note)
                 VALUES ($1, -1, 'session_tick', 'Session completed')`,
                [req.student.id]
            );
        }

        res.json({ message: 'Task updated' });
    } catch (error) {
        console.error('Update task error:', error.message);
        res.status(500).json({ error: 'Error updating task' });
    }
});

// ── Log test mark ─────────────────────────────
app.post('/api/student/study-plans/:planId/marks', authenticateStudent, async (req, res) => {
    try {
        const { score } = req.body;
        const planId    = req.params.planId;

        const planCheck = await pool.query(
            'SELECT id FROM study_plans WHERE id = $1 AND student_id = $2',
            [planId, req.student.id]
        );
        if (!planCheck.rows[0]) return res.status(404).json({ error: 'Plan not found' });

        await pool.query(
            'INSERT INTO marks_history (plan_id, student_id, score) VALUES ($1, $2, $3)',
            [planId, req.student.id, score]
        );
        res.status(201).json({ message: 'Mark saved' });
    } catch (error) {
        console.error('Save mark error:', error.message);
        res.status(500).json({ error: 'Error saving mark' });
    }
});

// ── Record exam session ───────────────────────
app.post('/api/student/exam-sessions', authenticateStudent, async (req, res) => {
    try {
        const { subject, difficulty, score, correct, totalQs, bestStreak, avgTimeSec, pointsEarned } = req.body;
        const studentId = req.student.id;

        const result = await pool.query(
            `INSERT INTO exam_sessions
                (student_id, subject, difficulty, score, correct, total_qs, best_streak, avg_time_sec, points_earned)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
            [studentId, subject, difficulty, score, correct, totalQs || 10, bestStreak || 0, avgTimeSec || null, pointsEarned || 0]
        );

        if (pointsEarned > 0) {
            await pool.query(
                'UPDATE students SET points_balance = points_balance + $1 WHERE id = $2',
                [pointsEarned, studentId]
            );
            await pool.query(
                `INSERT INTO points_ledger (student_id, delta, source, reference_id, note)
                 VALUES ($1, $2, 'exam_game', $3, $4)`,
                [studentId, pointsEarned, result.rows[0].id, `${subject} ${difficulty} game`]
            );
        }

        // Upsert leaderboard entry
        await pool.query(
            `INSERT INTO leaderboard_entries
                (student_id, total_score, best_score, games_played, best_streak, last_subject, last_played)
             VALUES ($1,$2,$2,1,$3,$4,NOW())
             ON CONFLICT (student_id) DO UPDATE SET
                total_score  = leaderboard_entries.total_score + $2,
                best_score   = GREATEST(leaderboard_entries.best_score, $2),
                games_played = leaderboard_entries.games_played + 1,
                best_streak  = GREATEST(leaderboard_entries.best_streak, $3),
                last_subject = $4,
                last_played  = NOW(),
                updated_at   = NOW()`,
            [studentId, score, bestStreak || 0, subject]
        );

        res.status(201).json({ message: 'Session recorded' });
    } catch (error) {
        console.error('Record exam session error:', error.message);
        res.status(500).json({ error: 'Error recording session' });
    }
});

// ── Leaderboard ───────────────────────────────
app.get('/api/student/leaderboard', async (req, res) => {
    try {
        const { subject } = req.query;

        let query = `
            SELECT s.username, s.full_name, s.avatar_initials,
                   COALESCE(le.total_score, 0)  AS total_score,
                   COALESCE(le.best_score, 0)   AS best_score,
                   COALESCE(le.games_played, 0) AS games_played,
                   COALESCE(le.best_streak, 0)  AS best_streak,
                   le.last_subject
            FROM students s
            LEFT JOIN leaderboard_entries le ON le.student_id = s.id
            WHERE s.is_active = true
              AND COALESCE(le.games_played, 0) > 0
        `;

        const params = [];
        if (subject && subject !== 'all') {
            params.push(subject);
            query += ` AND le.last_subject = $${params.length}`;
        }

        query += ' ORDER BY total_score DESC LIMIT 20';

        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Leaderboard error:', error.message);
        res.status(500).json({ error: 'Error fetching leaderboard' });
    }
});

// ── Purchase resource ─────────────────────────
app.post('/api/student/resource-purchases', authenticateStudent, async (req, res) => {
    try {
        const { resourceId, method, pointsSpent, cashSpent } = req.body;
        const studentId = req.student.id;

        if (method === 'points') {
            const student = await pool.query('SELECT points_balance FROM students WHERE id = $1', [studentId]);
            if (student.rows[0].points_balance < pointsSpent) {
                return res.status(400).json({ error: 'Insufficient points' });
            }
            await pool.query(
                'UPDATE students SET points_balance = points_balance - $1 WHERE id = $2',
                [pointsSpent, studentId]
            );
            await pool.query(
                `INSERT INTO points_ledger (student_id, delta, source, note)
                 VALUES ($1, $2, 'resource_purchase', 'Resource purchased with points')`,
                [studentId, -pointsSpent]
            );
        }

        if (method === 'cash') {
            const student = await pool.query('SELECT cash_balance FROM students WHERE id = $1', [studentId]);
            if (parseFloat(student.rows[0].cash_balance) < parseFloat(cashSpent)) {
                return res.status(400).json({ error: 'Insufficient wallet balance' });
            }
            const newBal = parseFloat(student.rows[0].cash_balance) - parseFloat(cashSpent);
            await pool.query(
                'UPDATE students SET cash_balance = $1 WHERE id = $2',
                [newBal, studentId]
            );
            await pool.query(
                `INSERT INTO wallet_transactions
                    (student_id, amount, balance_after, type, source, note)
                 VALUES ($1, $2, $3, 'debit', 'store_purchase', 'Resource purchased with cash')`,
                [studentId, -cashSpent, newBal]
            );
        }

        await pool.query(
            `INSERT INTO resource_purchases (student_id, resource_id, method, points_spent, cash_spent)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (student_id, resource_id) DO NOTHING`,
            [studentId, resourceId, method, pointsSpent || 0, cashSpent || 0]
        );

        res.status(201).json({ message: 'Purchase recorded' });
    } catch (error) {
        console.error('Resource purchase error:', error.message);
        res.status(500).json({ error: 'Error recording purchase' });
    }
});

// ── Update student points ─────────────────────
app.put('/api/student/points', authenticateStudent, async (req, res) => {
    try {
        const { delta, source, note } = req.body;
        const studentId = req.student.id;

        await pool.query(
            'UPDATE students SET points_balance = GREATEST(0, points_balance + $1) WHERE id = $2',
            [delta, studentId]
        );
        await pool.query(
            `INSERT INTO points_ledger (student_id, delta, source, note) VALUES ($1, $2, $3, $4)`,
            [studentId, delta, source || 'adjustment', note || '']
        );

        const updated = await pool.query('SELECT points_balance FROM students WHERE id = $1', [studentId]);
        res.json({ pointsBalance: updated.rows[0].points_balance });
    } catch (error) {
        console.error('Update points error:', error.message);
        res.status(500).json({ error: 'Error updating points' });
    }
});

// ==============================================
// START SERVER
// ==============================================
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));