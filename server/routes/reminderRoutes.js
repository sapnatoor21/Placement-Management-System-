const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/authMiddleware');
const allowRoles = require('../middleware/roleMiddleware');
const Reminder = require('../models/Reminder');
const Notification = require('../models/Notification');
const User = require('../models/User');

const router = express.Router();
router.use(auth);

router.get('/', async (req, res) => {
  try {
    const role = (req.user.role || '').toLowerCase();
    let rows = [];

    if (role === 'student') {
      rows = await Reminder.find({
        creatorRole: { $in: ['admin', 'recruiter'] },
        $or: [{ targetAudience: 'all' }, { user: req.user._id }],
      })
        .sort({ dueAt: 1, createdAt: -1 })
        .lean();

      const uid = String(req.user._id);
      rows = rows.map((r) => {
        const isDoneForMe =
          r.status === 'completed' ||
          (Array.isArray(r.completedBy) && r.completedBy.some((id) => String(id) === uid));
        return {
          ...r,
          status: isDoneForMe ? 'completed' : r.status,
        };
      });
    } else if (role === 'recruiter') {
      rows = await Reminder.find({
        $or: [{ createdBy: req.user._id }, { user: req.user._id, creatorRole: 'recruiter' }],
      })
        .sort({ createdAt: -1 })
        .lean();
    } else if (role === 'admin') {
      rows = await Reminder.find({
        creatorRole: { $in: ['admin', 'recruiter'] },
      })
        .sort({ createdAt: -1 })
        .lean();
    }

    return res.json({ success: true, reminders: rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load reminders.' });
  }
});

router.post('/', allowRoles('admin', 'recruiter'), async (req, res) => {
  try {
    const title = String(req.body.title || '').trim();
    const dueAt = new Date(req.body.dueAt);
    if (!title || !Number.isFinite(dueAt.getTime())) {
      return res.status(400).json({ success: false, message: 'A title and valid due date are required.' });
    }

    const targetStudentId = req.body.targetStudentId && req.body.targetStudentId !== 'all'
      ? req.body.targetStudentId
      : null;

    if (targetStudentId && !mongoose.isValidObjectId(targetStudentId)) {
      return res.status(400).json({ success: false, message: 'Invalid student recipient ID.' });
    }

    const reminder = await Reminder.create({
      user: targetStudentId || req.user._id,
      createdBy: req.user._id,
      creatorRole: req.user.role,
      creatorName: req.user.name || (req.user.role === 'admin' ? 'Placement Cell' : 'Recruiter'),
      companyName: req.user.companyName || '',
      targetAudience: targetStudentId ? 'student' : 'all',
      title,
      description: String(req.body.description || '').trim(),
      dueAt,
    });

    try {
      const studentFilter = targetStudentId
        ? { _id: targetStudentId, role: 'student', isActive: true }
        : { role: 'student', isActive: true };
      const students = await User.find(studentFilter).select('_id').limit(1000).lean();
      if (students.length) {
        const senderLabel =
          req.user.role === 'recruiter' && req.user.companyName
            ? `${req.user.companyName} (${req.user.name || 'Recruiter'})`
            : req.user.name || 'Placement Cell Admin';
        const docs = students.map((s) => ({
          userId: s._id,
          title: `Reminder: ${title}`,
          message: `${senderLabel} scheduled a reminder for ${dueAt.toLocaleString()}.${reminder.description ? ` ${reminder.description}` : ''}`,
          type: 'reminder',
          relatedEntityId: reminder._id,
        }));
        const created = await Notification.insertMany(docs);
        const io = req.app.get('io');
        if (io) {
          created.forEach((n) => io.to(`user:${n.userId}`).emit('notification:new', n));
        }
      }
    } catch (notifErr) {
      console.warn('Reminder notification broadcast skipped:', notifErr.message);
    }

    return res.status(201).json({ success: true, reminder });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Unable to create reminder.' });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid reminder ID.' });
    }
    const r = await Reminder.findById(req.params.id);
    if (!r) return res.status(404).json({ success: false, message: 'Reminder not found.' });

    if (req.user.role === 'student') {
      const canView =
        ['admin', 'recruiter'].includes(r.creatorRole) &&
        (r.targetAudience === 'all' || String(r.user) === String(req.user._id));
      if (!canView) {
        return res.status(403).json({ success: false, message: 'You cannot update this reminder.' });
      }
      if (req.body.status === 'completed') {
        await Reminder.updateOne(
          { _id: r._id },
          { $addToSet: { completedBy: req.user._id } }
        );
      }
      const updated = await Reminder.findById(r._id).lean();
      return res.json({ success: true, reminder: { ...updated, status: 'completed' } });
    }

    const isOwner = String(r.createdBy || r.user) === String(req.user._id);
    if (req.user.role !== 'admin' && !isOwner) {
      return res.status(403).json({ success: false, message: 'You can only update reminders you created.' });
    }

    if (req.body.title !== undefined) r.title = String(req.body.title).slice(0, 180);
    if (req.body.description !== undefined) r.description = String(req.body.description);
    if (req.body.dueAt !== undefined) {
      const d = new Date(req.body.dueAt);
      if (!Number.isFinite(d.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid due date.' });
      }
      r.dueAt = d;
      r.status = 'pending';
    }
    if (req.body.status === 'completed') r.status = 'completed';
    await r.save();
    return res.json({ success: true, reminder: r });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to update reminder.' });
  }
});

router.delete('/:id', allowRoles('admin', 'recruiter'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid reminder ID.' });
    }
    const filter =
      req.user.role === 'admin'
        ? { _id: req.params.id }
        : { _id: req.params.id, $or: [{ createdBy: req.user._id }, { user: req.user._id }] };
    const r = await Reminder.deleteOne(filter);
    return res.json({ success: r.deletedCount === 1 });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to delete reminder.' });
  }
});

module.exports = router;
