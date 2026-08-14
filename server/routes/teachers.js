const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../data');
const { authMiddleware } = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');
const { sendError } = require('../utils/errorHandler');
const { auditLog } = require('../middleware/audit');

const router = express.Router();

// Get all teachers (admin)
router.get('/', authMiddleware, requirePermission('teachers', 'read'), async (req, res) => {
  try {
    const { search } = req.query;

    let where = ["u.role = 'teacher'"];
    let params = [];

    if (search) {
      where.push('(u.name LIKE ? OR t.teacher_id LIKE ? OR u.email LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const teachers = await db.all(
      `
      SELECT u.id, u.name, u.email, u.created_at,
        t.id as profile_id, t.teacher_id, t.phone, t.qualification,
        t.specialization, t.hire_date, t.status
      FROM users u
      LEFT JOIN teachers t ON t.user_id = u.id
      WHERE ${where.join(' AND ')}
      ORDER BY u.name
    `,
      params
    );

    res.json({ teachers });
  } catch (err) {
    sendError(res, err, 'Failed to fetch teachers');
  }
});

// Get single teacher
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id);

    if (req.user.role === 'teacher' && req.user.id !== id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const teacher = await db.get(
      `
      SELECT u.id, u.name, u.email, u.created_at,
        t.id as profile_id, t.teacher_id, t.phone, t.qualification,
        t.specialization, t.hire_date, t.status
      FROM users u
      LEFT JOIN teachers t ON t.user_id = u.id
      WHERE u.id = ?
    `,
      [id]
    );

    if (!teacher) return res.status(404).json({ error: 'Teacher not found' });

    // Get classes taught
    const classes = await db.all(
      `
      SELECT id, name, schedule, room FROM classes WHERE teacher_id = ?
    `,
      [id]
    );

    res.json({ teacher: { ...teacher, classes } });
  } catch (err) {
    sendError(res, err, 'Failed to fetch teacher');
  }
});

// Create teacher (admin only)
router.post('/', authMiddleware, requirePermission('teachers', 'create'), async (req, res) => {
  try {
    const { name, email, password, phone, qualification, specialization, hire_date } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const existing = await db.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const salt = bcrypt.genSaltSync(10);
    const hashedPassword = bcrypt.hashSync(password, salt);
    const userResult = await db.run(
      'INSERT INTO users (email, password, name, role, password_changed_at) VALUES (?, ?, ?, ?, ?)',
      [email, hashedPassword, name, 'teacher', new Date().toISOString()]
    );
    const userId = userResult.lastInsertRowid;

    // Generate unique teacher ID with retry to handle concurrent requests
    let teacherId;
    const yearPrefix = `TCH-${new Date().getFullYear()}-`;
    for (let attempt = 0; attempt < 10; attempt++) {
      const maxRow = await db.get(
        'SELECT teacher_id FROM teachers WHERE teacher_id LIKE ? ORDER BY id DESC LIMIT 1',
        [`${yearPrefix}%`]
      );
      let nextNum = 1;
      if (maxRow?.teacher_id) {
        const match = maxRow.teacher_id.match(/(\d+)$/);
        nextNum = match ? parseInt(match[1], 10) + 1 : 1;
      }
      teacherId = `${yearPrefix}${String(nextNum).padStart(3, '0')}`;

      // UNIQUE constraint on teacher_id will catch duplicates — retry if needed
      try {
        await db.run(
          `
          INSERT INTO teachers (user_id, teacher_id, phone, qualification, specialization, hire_date)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
          [
            userId,
            teacherId,
            phone || null,
            qualification || null,
            specialization || null,
            hire_date || null,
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

    res.status(201).json({
      message: 'Teacher created',
      teacher: { id: userId, name, email, teacher_id: teacherId },
    });

    auditLog(req, {
      action: 'create',
      entityType: 'teacher',
      entityId: userId,
      newValues: { name, email, teacher_id: teacherId },
    });
  } catch (err) {
    sendError(res, err, 'Failed to create teacher');
  }
});

// Update teacher (admin only)
router.put('/:id', authMiddleware, requirePermission('teachers', 'update'), async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    const { name, phone, qualification, specialization, status } = req.body;

    const user = await db.get('SELECT * FROM users WHERE id = ? AND role = ?', [userId, 'teacher']);
    if (!user) return res.status(404).json({ error: 'Teacher not found' });

    if (name) await db.run('UPDATE users SET name = ? WHERE id = ?', [name, userId]);

    const profile = await db.get('SELECT * FROM teachers WHERE user_id = ?', [userId]);
    if (profile) {
      await db.run(
        `
        UPDATE teachers SET phone = ?, qualification = ?, specialization = ?, status = ?
        WHERE user_id = ?
      `,
        [
          phone ?? profile.phone,
          qualification ?? profile.qualification,
          specialization ?? profile.specialization,
          status ?? profile.status,
          userId,
        ]
      );
    }

    res.json({ message: 'Teacher updated' });

    auditLog(req, {
      action: 'update',
      entityType: 'teacher',
      entityId: userId,
      newValues: { name, status, specialization },
    });
  } catch (err) {
    sendError(res, err, 'Failed to update teacher');
  }
});

// Delete teacher (admin only)
router.delete('/:id', authMiddleware, requirePermission('teachers', 'delete'), async (req, res) => {
  try {
    const userId = parseInt(req.params.id);

    const user = await db.get('SELECT * FROM users WHERE id = ? AND role = ?', [userId, 'teacher']);
    if (!user) return res.status(404).json({ error: 'Teacher not found' });

    await db.run('DELETE FROM users WHERE id = ?', [userId]);
    res.json({ message: 'Teacher deleted' });

    auditLog(req, { action: 'delete', entityType: 'teacher', entityId: userId });
  } catch (err) {
    sendError(res, err, 'Failed to delete teacher');
  }
});

module.exports = router;
