const express = require('express');
const { db } = require('../data');
const { authMiddleware } = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');
const { classRules } = require('../middleware/validate');
const { sendError } = require('../utils/errorHandler');

const router = express.Router();

// Migration 022 creates this table, but older installations may not have run it yet.
function isMissingClassSubjectTeachersTable(err) {
  const message = String(err?.message || err || '').toLowerCase();
  return (
    message.includes('class_subject_teachers') &&
    (message.includes('no such table') ||
      message.includes('does not exist') ||
      (message.includes('relation') && message.includes('not found')))
  );
}

// Get all classes (public)
router.get('/', async (req, res) => {
  try {
    const { academic_year_id, grade_id, status } = req.query;

    let where = [];
    let params = [];

    if (academic_year_id) {
      where.push('c.academic_year_id = ?');
      params.push(academic_year_id);
    }
    if (grade_id) {
      where.push('c.grade_id = ?');
      params.push(grade_id);
    }
    if (status) {
      where.push('c.status = ?');
      params.push(status);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const classQuery = `
      SELECT c.*, u.name as teacher_name, g.name as grade_name, ay.name as year_name,
        (SELECT COUNT(*) FROM enrollments WHERE class_id = c.id) as student_count,
        (SELECT COUNT(*) FROM class_subject_teachers WHERE class_id = c.id) as total_subjects,
        (SELECT COUNT(*) FROM class_subject_teachers WHERE class_id = c.id AND teacher_id IS NOT NULL) as assigned_teachers
      FROM classes c
      LEFT JOIN users u ON c.teacher_id = u.id
      LEFT JOIN grades g ON c.grade_id = g.id
      LEFT JOIN academic_years ay ON c.academic_year_id = ay.id
      ${whereClause}
      ORDER BY c.name
    `;

    let classes;
    try {
      classes = await db.all(classQuery, params);
    } catch (err) {
      if (!isMissingClassSubjectTeachersTable(err)) throw err;

      // Keep the core class listing available until the optional readiness migration runs.
      classes = await db.all(
        `
        SELECT c.*, u.name as teacher_name, g.name as grade_name, ay.name as year_name,
          (SELECT COUNT(*) FROM enrollments WHERE class_id = c.id) as student_count,
          0 as total_subjects,
          0 as assigned_teachers
        FROM classes c
        LEFT JOIN users u ON c.teacher_id = u.id
        LEFT JOIN grades g ON c.grade_id = g.id
        LEFT JOIN academic_years ay ON c.academic_year_id = ay.id
        ${whereClause}
        ORDER BY c.name
      `,
        params
      );
    }

    res.json({ classes });
  } catch (err) {
    sendError(res, err, 'Failed to fetch classes');
  }
});

// Get single class with enrollments
router.get('/:id', async (req, res) => {
  try {
    const classData = await db.get(
      `
      SELECT c.*, u.name as teacher_name
      FROM classes c
      LEFT JOIN users u ON c.teacher_id = u.id
      WHERE c.id = ?
    `,
      [req.params.id]
    );

    if (!classData) {
      return res.status(404).json({ error: 'Class not found' });
    }

    // Get enrolled students
    const students = await db.all(
      `
      SELECT u.id, u.name, u.email
      FROM enrollments e
      JOIN users u ON e.student_id = u.id
      WHERE e.class_id = ?
      ORDER BY u.name
    `,
      [req.params.id]
    );

    res.json({ class: { ...classData, students } });
  } catch (err) {
    sendError(res, err, 'Failed to fetch class');
  }
});

// Create class (admin only)
router.post(
  '/',
  authMiddleware,
  requirePermission('classes', 'create'),
  classRules,
  async (req, res) => {
    try {
      const {
        name,
        description,
        teacher_id,
        academic_year_id,
        grade_id,
        section,
        capacity,
        schedule,
        room,
      } = req.body;

      if (!name) {
        return res.status(400).json({ error: 'Class name is required' });
      }

      const result = await db.run(
        `INSERT INTO classes (name, description, teacher_id, academic_year_id, grade_id, section, capacity, schedule, room)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          name,
          description || null,
          teacher_id || null,
          academic_year_id || null,
          grade_id || null,
          section || 'A',
          capacity || 40,
          schedule || null,
          room || null,
        ]
      );

      const classData = await db.get('SELECT * FROM classes WHERE id = ?', [
        result.lastInsertRowid,
      ]);

      // Auto-apply curriculum if grade and academic year are provided
      let curriculumApplied = 0;
      if (classData.grade_id && classData.academic_year_id) {
        const gradeSubjects = await db.all(
          `SELECT gs.* FROM grade_subjects gs
           WHERE gs.grade_id = ? AND gs.academic_year_id = ?`,
          [classData.grade_id, classData.academic_year_id]
        );

        if (gradeSubjects.length > 0) {
          for (const gs of gradeSubjects) {
            await db.run(
              `INSERT INTO class_subject_teachers (class_id, subject_id, academic_year_id, is_required)
               VALUES (?, ?, ?, ?)`,
              [classData.id, gs.subject_id, classData.academic_year_id, gs.is_required]
            );
            curriculumApplied++;
          }
          await db.run(
            "UPDATE classes SET status = 'incomplete', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            [classData.id]
          );
          classData.status = 'incomplete';
        }
      }

      res.status(201).json({
        message:
          curriculumApplied > 0
            ? `Class created and curriculum applied (${curriculumApplied} subjects)`
            : 'Class created',
        class: classData,
        curriculum_applied: curriculumApplied,
      });
    } catch (err) {
      sendError(res, err, 'Failed to create class');
    }
  }
);

// Update class (admin only)
router.put('/:id', authMiddleware, requirePermission('classes', 'update'), async (req, res) => {
  try {
    const {
      name,
      description,
      teacher_id,
      academic_year_id,
      grade_id,
      section,
      capacity,
      schedule,
      room,
    } = req.body;

    const existing = await db.get('SELECT * FROM classes WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Class not found' });
    }

    if (!name) {
      return res.status(400).json({ error: 'Class name is required' });
    }

    await db.run(
      `UPDATE classes SET name = ?, description = ?, teacher_id = ?, academic_year_id = ?,
       grade_id = ?, section = ?, capacity = ?, schedule = ?, room = ?,
       updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [
        name,
        description ?? existing.description,
        teacher_id ?? existing.teacher_id,
        academic_year_id ?? existing.academic_year_id,
        grade_id ?? existing.grade_id,
        section ?? existing.section,
        capacity ?? existing.capacity,
        schedule ?? existing.schedule,
        room ?? existing.room,
        req.params.id,
      ]
    );

    const classData = await db.get('SELECT * FROM classes WHERE id = ?', [req.params.id]);

    res.json({ message: 'Class updated', class: classData });
  } catch (err) {
    sendError(res, err, 'Failed to update class');
  }
});

// Delete class (admin only)
router.delete('/:id', authMiddleware, requirePermission('classes', 'delete'), async (req, res) => {
  try {
    const classData = await db.get('SELECT * FROM classes WHERE id = ?', [req.params.id]);
    if (!classData) {
      return res.status(404).json({ error: 'Class not found' });
    }

    // Check for enrolled students
    const enrollmentCount = await db.get(
      'SELECT COUNT(*) as count FROM enrollments WHERE class_id = ?',
      [req.params.id]
    );
    if (enrollmentCount.count > 0) {
      return res.status(400).json({
        error: 'Cannot delete class with enrolled students. Remove students first.',
      });
    }

    // Remove subject-teacher assignments first
    await db.run('DELETE FROM class_subject_teachers WHERE class_id = ?', [req.params.id]);
    await db.run('DELETE FROM classes WHERE id = ?', [req.params.id]);

    res.json({ message: 'Class deleted' });
  } catch (err) {
    sendError(res, err, 'Failed to delete class');
  }
});

// Enroll student (admin or teacher)
router.post(
  '/:id/enroll',
  authMiddleware,
  requirePermission('classes', 'update'),
  async (req, res) => {
    try {
      const { student_id } = req.body;

      if (!student_id) {
        return res.status(400).json({ error: 'Student ID is required' });
      }

      const classData = await db.get('SELECT * FROM classes WHERE id = ?', [req.params.id]);
      if (!classData) {
        return res.status(404).json({ error: 'Class not found' });
      }

      const student = await db.get('SELECT * FROM users WHERE id = ? AND role = ?', [
        student_id,
        'student',
      ]);
      if (!student) {
        return res.status(404).json({ error: 'Student not found' });
      }

      const existing = await db.get(
        'SELECT * FROM enrollments WHERE class_id = ? AND student_id = ?',
        [req.params.id, student_id]
      );
      if (existing) {
        return res.status(409).json({ error: 'Student already enrolled' });
      }

      await db.run('INSERT INTO enrollments (class_id, student_id) VALUES (?, ?)', [
        req.params.id,
        student_id,
      ]);

      res.json({ message: 'Student enrolled successfully' });
    } catch (err) {
      sendError(res, err, 'Failed to enroll student');
    }
  }
);

// Get class schedule
router.get('/:id/schedule', async (req, res) => {
  try {
    const classData = await db.get('SELECT id, name, schedule, room FROM classes WHERE id = ?', [
      req.params.id,
    ]);

    if (!classData) {
      return res.status(404).json({ error: 'Class not found' });
    }

    res.json({ schedule: classData });
  } catch (err) {
    sendError(res, err, 'Failed to fetch schedule');
  }
});

module.exports = router;
