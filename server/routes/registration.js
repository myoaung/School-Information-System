const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { db } = require('../data');
const { authMiddleware } = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');
const { sendError } = require('../utils/errorHandler');
const { sendResendEmail } = require('../services/notificationService');
const { JWT_SECRET } = require('../config');

const router = express.Router();

// Rate limiter for resend-verification: 3 requests per hour per IP
const verificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification requests. Please try again later.' },
});

// ─── Admin: List all registration periods ─────────────────────────
router.get('/periods', authMiddleware, requirePermission('students', 'read'), async (req, res) => {
  try {
    const periods = await db.all(
      `SELECT rp.*, g.name as grade_name, ay.name as year_name
         FROM registration_periods rp
         LEFT JOIN grades g ON rp.grade_id = g.id
         LEFT JOIN academic_years ay ON rp.academic_year_id = ay.id
         ORDER BY g.display_order, g.name`
    );
    res.json({ periods });
  } catch (err) {
    sendError(res, err, 'Failed to fetch registration periods');
  }
});

// ─── Admin: Create/update registration period ─────────────────────
router.post(
  '/periods',
  authMiddleware,
  requirePermission('students', 'create'),
  async (req, res) => {
    try {
      const { grade_id, academic_year_id, start_date, end_date, max_seats, status } = req.body;

      if (!grade_id || !start_date || !end_date) {
        return res.status(400).json({ error: 'Grade, start date, and end date are required' });
      }

      if (max_seats !== undefined && max_seats < 1) {
        return res.status(400).json({ error: 'Max seats must be at least 1' });
      }

      const existing = await db.get(
        'SELECT id FROM registration_periods WHERE grade_id = ? AND (academic_year_id = ? OR (academic_year_id IS NULL AND ? IS NULL))',
        [grade_id, academic_year_id || null, academic_year_id || null]
      );

      if (existing) {
        await db.run(
          `UPDATE registration_periods SET start_date = ?, end_date = ?, max_seats = ?, status = ?
           WHERE id = ?`,
          [start_date, end_date, max_seats || 50, status || 'open', existing.id]
        );
        const updated = await db.get('SELECT * FROM registration_periods WHERE id = ?', [
          existing.id,
        ]);
        return res.json({ message: 'Registration period updated', period: updated });
      }

      const result = await db.run(
        `INSERT INTO registration_periods (grade_id, academic_year_id, start_date, end_date, max_seats, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          grade_id,
          academic_year_id || null,
          start_date,
          end_date,
          max_seats || 50,
          status || 'open',
        ]
      );

      const period = await db.get('SELECT * FROM registration_periods WHERE id = ?', [
        result.lastInsertRowid,
      ]);
      res.status(201).json({ message: 'Registration period created', period });
    } catch (err) {
      sendError(res, err, 'Failed to save registration period');
    }
  }
);

// ─── Admin: Delete registration period ────────────────────────────
router.delete(
  '/periods/:id',
  authMiddleware,
  requirePermission('students', 'delete'),
  async (req, res) => {
    try {
      const existing = await db.get('SELECT id FROM registration_periods WHERE id = ?', [
        req.params.id,
      ]);
      if (!existing) return res.status(404).json({ error: 'Period not found' });

      await db.run('DELETE FROM registration_periods WHERE id = ?', [req.params.id]);
      res.json({ message: 'Registration period deleted' });
    } catch (err) {
      sendError(res, err, 'Failed to delete registration period');
    }
  }
);

// ─── Public: List open registration periods (for the form) ────────
router.get('/open', async (req, res) => {
  try {
    const periods = await db.all(
      `SELECT rp.grade_id, g.name as grade_name, rp.max_seats, rp.current_seats, rp.end_date
       FROM registration_periods rp
       LEFT JOIN grades g ON rp.grade_id = g.id
       WHERE rp.status = 'open'
       ORDER BY g.display_order, g.name`
    );
    res.json({ periods });
  } catch (err) {
    sendError(res, err, 'Failed to fetch open periods');
  }
});

// ─── Public: Check grade availability ─────────────────────────────
router.get('/check/:gradeId', async (req, res) => {
  try {
    const gradeId = parseInt(req.params.gradeId);
    const now = new Date().toISOString();

    const period = await db.get(
      `SELECT rp.*, g.name as grade_name
       FROM registration_periods rp
       LEFT JOIN grades g ON rp.grade_id = g.id
       WHERE rp.grade_id = ? AND rp.status = 'open'`,
      [gradeId]
    );

    if (!period) {
      return res.json({ available: false, reason: 'Registration not open for this grade' });
    }

    if (now < period.start_date) {
      return res.json({ available: false, reason: `Registration starts on ${period.start_date}` });
    }

    if (now > period.end_date) {
      return res.json({ available: false, reason: 'Registration period has ended' });
    }

    const seatsLeft = period.max_seats - period.current_seats;
    if (seatsLeft <= 0) {
      return res.json({ available: false, reason: 'No seats available', seatsLeft: 0 });
    }

    res.json({
      available: true,
      gradeName: period.grade_name,
      seatsLeft,
      maxSeats: period.max_seats,
      endDate: period.end_date,
    });
  } catch (err) {
    sendError(res, err, 'Failed to check registration');
  }
});

// ─── Public: Submit registration ──────────────────────────────────
router.post('/submit', async (req, res) => {
  try {
    const {
      email,
      password,
      name,
      full_name_mm,
      phone,
      date_of_birth,
      gender,
      nationality,
      ethnicity,
      religion,
      nrc_no,
      birth_cert_no,
      blood_type,
      photo_url,
      grade_id,
      enrollment_type,
      prev_school_name,
      prev_school_location,
      prev_grade_completed,
      transfer_cert_no,
      transfer_cert_date,
      father_name,
      father_nrc,
      father_occupation,
      father_phone,
      father_email,
      mother_name,
      mother_nrc,
      mother_occupation,
      mother_phone,
      mother_email,
      guardian_name,
      guardian_relationship,
      guardian_nrc,
      guardian_phone,
      guardian_email,
      emergency_contact_name,
      emergency_relationship,
      emergency_phone2,
      house_no,
      street,
      ward,
      township,
      state_region,
      permanent_address,
      medical_conditions,
      medications,
      special_needs,
      emergency_medical_consent,
    } = req.body;

    // ── Basic required fields ────────────────────────────────────
    if (!email || !password || !name || !grade_id) {
      return res.status(400).json({ error: 'Name, email, password, and grade are required' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      return res
        .status(400)
        .json({ error: 'Password must include uppercase, lowercase, and a number' });
    }

    // ── Required: date of birth ──────────────────────────────────
    if (!date_of_birth) {
      return res.status(400).json({ error: 'Date of birth is required' });
    }

    // ── Required: NRC or birth certificate (at least one) ────────
    if (!nrc_no && !birth_cert_no) {
      return res.status(400).json({ error: 'NRC number or birth certificate number is required' });
    }

    // ── Required: at least one parent/guardian name + phone ──────
    const hasFather = father_name && father_phone;
    const hasMother = mother_name && mother_phone;
    const hasGuardian = guardian_name && guardian_phone;
    if (!hasFather && !hasMother && !hasGuardian) {
      return res.status(400).json({
        error: 'At least one parent or guardian name and phone number is required',
      });
    }

    // ── Validate registration period ─────────────────────────────
    const now = new Date().toISOString();
    const period = await db.get(
      `SELECT * FROM registration_periods WHERE grade_id = ? AND status = 'open'`,
      [grade_id]
    );

    if (!period) {
      return res.status(400).json({ error: 'Registration is not open for this grade' });
    }

    if (now < period.start_date) {
      return res.status(400).json({ error: `Registration starts on ${period.start_date}` });
    }

    if (now > period.end_date) {
      return res.status(400).json({ error: 'Registration period has ended' });
    }

    // ── Atomic seat reservation (fixes race condition) ───────────
    // UPDATE ... WHERE current_seats < max_seats is atomic — only one
    // concurrent request can succeed; others get changes=0.
    const seatResult = await db.run(
      'UPDATE registration_periods SET current_seats = current_seats + 1 WHERE id = ? AND current_seats < max_seats',
      [period.id]
    );

    if (!seatResult.changes || seatResult.changes === 0) {
      return res.status(400).json({ error: 'No seats available for this grade' });
    }

    // ── Check email uniqueness ───────────────────────────────────
    const existingEmail = await db.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existingEmail) {
      // Roll back seat increment
      await db.run(
        'UPDATE registration_periods SET current_seats = current_seats - 1 WHERE id = ?',
        [period.id]
      );
      return res.status(409).json({ error: 'Email already registered' });
    }

    // ── Duplicate-application detection ──────────────────────────
    const duplicate = await db.get(
      `SELECT id FROM students
       WHERE (nrc_no = ? AND date_of_birth = ?) OR (birth_cert_no = ? AND date_of_birth = ?)`,
      [nrc_no || null, date_of_birth, birth_cert_no || null, date_of_birth]
    );
    if (duplicate && nrc_no && birth_cert_no) {
      // Only block if BOTH match — otherwise a partial match might be coincidental
      // Check each identifier separately
      const dupByNrc = await db.get(
        'SELECT id FROM students WHERE nrc_no = ? AND date_of_birth = ?',
        [nrc_no, date_of_birth]
      );
      const dupByBirthCert = await db.get(
        'SELECT id FROM students WHERE birth_cert_no = ? AND date_of_birth = ?',
        [birth_cert_no, date_of_birth]
      );
      if (dupByNrc || dupByBirthCert) {
        await db.run(
          'UPDATE registration_periods SET current_seats = current_seats - 1 WHERE id = ?',
          [period.id]
        );
        return res.status(409).json({ error: 'An application already exists for this student' });
      }
    } else if (duplicate) {
      await db.run(
        'UPDATE registration_periods SET current_seats = current_seats - 1 WHERE id = ?',
        [period.id]
      );
      return res.status(409).json({ error: 'An application already exists for this student' });
    }

    // ── Create user + student + seat increment in transaction ────
    let userId, studentId;

    await db.transaction(async (txn) => {
      // 1. Create user account
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      const userResult = await txn.run(
        'INSERT INTO users (email, password, name, role, phone, password_changed_at) VALUES (?, ?, ?, ?, ?, ?)',
        [email, hashedPassword, name, 'student', phone || null, new Date().toISOString()]
      );
      userId = userResult.lastInsertRowid;

      // 2. Generate unique student ID with retry
      const yearPrefix = `STU-${new Date().getFullYear()}-`;
      for (let attempt = 0; attempt < 10; attempt++) {
        const maxRow = await txn.get(
          'SELECT student_id FROM students WHERE student_id LIKE ? ORDER BY id DESC LIMIT 1',
          [`${yearPrefix}%`]
        );
        let nextNum = 1;
        if (maxRow?.student_id) {
          const match = maxRow.student_id.match(/(\d+)$/);
          nextNum = match ? parseInt(match[1], 10) + 1 : 1;
        }
        studentId = `${yearPrefix}${String(nextNum).padStart(3, '0')}`;

        try {
          await txn.run(
            `INSERT INTO students (
              user_id, student_id, grade_id, status,
              full_name_mm, date_of_birth, gender, nationality, ethnicity, religion,
              nrc_no, birth_cert_no, blood_type, phone, photo_url, enrollment_type,
              prev_school_name, prev_school_location, prev_grade_completed,
              transfer_cert_no, transfer_cert_date,
              father_name, father_nrc, father_occupation, father_phone, father_email,
              mother_name, mother_nrc, mother_occupation, mother_phone, mother_email,
              guardian_name, guardian_relationship, guardian_nrc, guardian_phone, guardian_email,
              emergency_contact_name, emergency_relationship, emergency_phone,
              house_no, street, ward, township, state_region, permanent_address,
              medical_conditions, medications, special_needs, emergency_medical_consent
            ) VALUES (?, ?, ?, 'applicant',
              ?, ?, ?, ?, ?, ?,
              ?, ?, ?, ?, ?, ?,
              ?, ?, ?,
              ?, ?,
              ?, ?, ?, ?, ?,
              ?, ?, ?, ?, ?,
              ?, ?, ?, ?, ?,
              ?, ?, ?,
              ?, ?, ?, ?, ?,
              ?, ?, ?, ?)`,
            [
              userId,
              studentId,
              grade_id,
              full_name_mm || null,
              date_of_birth || null,
              gender || null,
              nationality || null,
              ethnicity || null,
              religion || null,
              nrc_no || null,
              birth_cert_no || null,
              blood_type || null,
              phone || null,
              photo_url || null,
              enrollment_type || 'new',
              prev_school_name || null,
              prev_school_location || null,
              prev_grade_completed || null,
              transfer_cert_no || null,
              transfer_cert_date || null,
              father_name || null,
              father_nrc || null,
              father_occupation || null,
              father_phone || null,
              father_email || null,
              mother_name || null,
              mother_nrc || null,
              mother_occupation || null,
              mother_phone || null,
              mother_email || null,
              guardian_name || null,
              guardian_relationship || null,
              guardian_nrc || null,
              guardian_phone || null,
              guardian_email || null,
              emergency_contact_name || null,
              emergency_relationship || null,
              emergency_phone2 || null,
              house_no || null,
              street || null,
              ward || null,
              township || null,
              state_region || null,
              permanent_address || null,
              medical_conditions || null,
              medications || null,
              special_needs || null,
              emergency_medical_consent ? 1 : 0,
            ]
          );
          break; // Success — exit retry loop
        } catch (insertErr) {
          if (insertErr.message && insertErr.message.includes('UNIQUE constraint failed')) {
            continue; // Duplicate — retry with next number
          }
          throw insertErr; // Non-duplicate error — rethrow
        }
      }
    });

    // ── Generate verification token (expires in 24 hours) ────────
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await db.run(
      'UPDATE users SET email_verification_token = ?, token_expires_at = ? WHERE id = ?',
      [verificationToken, tokenExpiresAt, userId]
    );

    // ── Send verification email ──────────────────────────────────
    const baseUrl =
      process.env.CLIENT_URL || process.env.APP_URL || 'https://schoolhub-mm.vercel.app';
    const verifyUrl = `${baseUrl}/verify-email?token=${verificationToken}`;
    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,sans-serif;">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;margin-top:20px;margin-bottom:20px;">
          <div style="background:#7c3aed;padding:20px;text-align:center;">
            <h1 style="color:#ffffff;margin:0;font-size:20px;">🏫 SchoolHub</h1>
          </div>
          <div style="padding:30px;">
            <h2 style="color:#1f2937;margin-top:0;">Verify Your Email</h2>
            <p style="color:#4b5563;line-height:1.6;">Hi ${name},</p>
            <p style="color:#4b5563;line-height:1.6;">Thank you for registering. Please click the button below to verify your email address:</p>
            <a href="${verifyUrl}" style="display:inline-block;background:#7c3aed;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;margin-top:15px;">
              Verify Email
            </a>
            <p style="color:#9ca3af;font-size:12px;margin-top:20px;">If the button doesn't work, copy and paste this link into your browser:<br>${verifyUrl}</p>
          </div>
          <div style="background:#f9fafb;padding:15px;text-align:center;border-top:1px solid #e5e7eb;">
            <p style="color:#9ca3af;font-size:12px;margin:0;">This is an automated email from SchoolHub.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    // Send email but don't block registration on failure
    sendResendEmail(email, 'Verify your SchoolHub email', emailHtml).catch((err) =>
      console.error('[Registration] Verification email failed:', err.message)
    );

    res.status(201).json({
      message:
        'Registration submitted. Please check your email to verify your account. Your application is also under admin review — you will be able to log in once both are complete.',
      student: { id: userId, name, email, student_id: studentId, grade_id },
    });
  } catch (err) {
    sendError(res, err, 'Registration failed');
  }
});

// ─── Public: Verify email address ───────────────────────────────
router.get('/verify-email', async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({ error: 'Verification token is required' });
    }

    const user = await db.get(
      'SELECT id, token_expires_at FROM users WHERE email_verification_token = ?',
      [token]
    );

    if (!user) {
      return res.status(400).json({ error: 'Invalid verification token' });
    }

    // Check if token has expired (24-hour window)
    if (user.token_expires_at && new Date(user.token_expires_at) < new Date()) {
      return res.status(400).json({
        error: 'Verification link expired. Please request a new one.',
      });
    }

    await db.run(
      'UPDATE users SET email_verified = TRUE, email_verification_token = NULL, token_expires_at = NULL WHERE id = ?',
      [user.id]
    );

    res.json({ message: 'Email verified successfully' });
  } catch (err) {
    sendError(res, err, 'Email verification failed');
  }
});

// ─── Public: Resend verification email ──────────────────────────
router.post('/resend-verification', verificationLimiter, async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const user = await db.get('SELECT id, email_verified FROM users WHERE email = ?', [email]);

    // Always return success to prevent email enumeration
    if (!user || user.email_verified) {
      return res.json({
        message: 'If that email is registered and unverified, a verification link has been sent.',
      });
    }

    // Generate new token (expires in 24 hours)
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await db.run(
      'UPDATE users SET email_verification_token = ?, token_expires_at = ? WHERE id = ?',
      [verificationToken, tokenExpiresAt, user.id]
    );

    const baseUrl =
      process.env.CLIENT_URL || process.env.APP_URL || 'https://schoolhub-mm.vercel.app';
    const verifyUrl = `${baseUrl}/verify-email?token=${verificationToken}`;
    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,sans-serif;">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;margin-top:20px;margin-bottom:20px;">
          <div style="background:#7c3aed;padding:20px;text-align:center;">
            <h1 style="color:#ffffff;margin:0;font-size:20px;">🏫 SchoolHub</h1>
          </div>
          <div style="padding:30px;">
            <h2 style="color:#1f2937;margin-top:0;">Verify Your Email</h2>
            <p style="color:#4b5563;line-height:1.6;">Please click the button below to verify your email address:</p>
            <a href="${verifyUrl}" style="display:inline-block;background:#7c3aed;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;margin-top:15px;">
              Verify Email
            </a>
            <p style="color:#9ca3af;font-size:12px;margin-top:20px;">If the button doesn't work, copy and paste this link into your browser:<br>${verifyUrl}</p>
          </div>
          <div style="background:#f9fafb;padding:15px;text-align:center;border-top:1px solid #e5e7eb;">
            <p style="color:#9ca3af;font-size:12px;margin:0;">This is an automated email from SchoolHub.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    sendResendEmail(email, 'Verify your SchoolHub email', emailHtml).catch((err) =>
      console.error('[Registration] Resend verification email failed:', err.message)
    );

    res.json({
      message: 'If that email is registered and unverified, a verification link has been sent.',
    });
  } catch (err) {
    sendError(res, err, 'Failed to resend verification email');
  }
});

module.exports = router;
