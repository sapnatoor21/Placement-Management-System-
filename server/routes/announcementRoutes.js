const express = require('express');
const mongoose = require('mongoose');
const Notice = require('../models/Notice');
const Notification = require('../models/Notification');
const User = require('../models/User');
const protect = require('../middleware/authMiddleware');
const allowRoles = require('../middleware/roleMiddleware');
const { sendAnnouncementBroadcastEmail } = require('../utils/emailService');

const router = express.Router();
const adminOnly = [protect, allowRoles('admin')];

async function broadcastNoticeNotifications(req, notice) {
  if (!notice?.isPublished) return;
  try {
    const audience = notice.targetAudience || 'all';
    const roleFilter =
      audience === 'students'
        ? { role: 'student' }
        : audience === 'recruiters'
          ? { role: 'recruiter' }
          : { role: { $in: ['student', 'recruiter', 'admin'] } };
    const users = await User.find({ ...roleFilter, isActive: { $ne: false } })
      .select('_id name email')
      .limit(1000)
      .lean();
    if (!users.length) return;
    const docs = users.map((u) => ({
      userId: u._id,
      title: `Notice: ${notice.title}`,
      message: notice.message,
      type: 'announcement',
      relatedEntityId: notice._id,
    }));
    const created = await Notification.insertMany(docs);
    const io = req.app.get('io');
    if (io) {
      created.forEach((n) => io.to(`user:${n.userId}`).emit('notification:new', n));
    }
    sendAnnouncementBroadcastEmail({
      recipients: users,
      notice,
      senderId: req.user?._id || null,
      senderName: req.user?.name || notice.authorName || 'Placement Cell',
    }).catch((err) => console.warn('Notice email broadcast skipped:', err.message));
  } catch (err) {
    console.warn('Notice notification broadcast skipped:', err.message);
  }
}

router.get('/', async (_req, res) => {
  try {
    const now = new Date();
    const announcements = await Notice.find({
      isPublished: true,
      targetAudience: { $in: ['all', 'students', 'recruiters'] },
      startsAt: { $lte: now },
      $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }],
    })
      .sort({ isPinned: -1, createdAt: -1 })
      .lean();
    res.json({ success: true, announcements });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Unable to load campus notices.' });
  }
});

router.get('/manage', ...adminOnly, async (_req, res) => {
  try {
    const announcements = await Notice.find({}).sort({ isPinned: -1, createdAt: -1 }).lean();
    res.json({ success: true, announcements });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Unable to load notices.' });
  }
});

router.post('/', ...adminOnly, async (req, res) => {
  try {
    const {
      title,
      message,
      content,
      category = 'general',
      targetAudience = 'all',
      isPinned = false,
      authorName = 'Placement Management System',
      startsAt,
      expiresAt,
      isPublished = true,
    } = req.body;
    const noticeMessage = message || content;
    if (!title?.trim() || !noticeMessage?.trim()) {
      return res.status(400).json({ success: false, message: 'Title and message are required.' });
    }
    const notice = await Notice.create({
      title,
      message: noticeMessage,
      category,
      targetAudience,
      isPinned: Boolean(isPinned),
      authorName,
      startsAt: startsAt || new Date(),
      expiresAt: expiresAt || null,
      isPublished: Boolean(isPublished),
      createdBy: req.user._id,
    });
    await broadcastNoticeNotifications(req, notice);
    res.status(201).json({ success: true, notice });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

router.patch('/:id', ...adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notice ID.' });
    }
    const previous = await Notice.findById(req.params.id).lean();
    if (!previous) return res.status(404).json({ success: false, message: 'Notice not found.' });

    const allowed = [
      'title',
      'message',
      'category',
      'targetAudience',
      'isPinned',
      'authorName',
      'startsAt',
      'expiresAt',
      'isPublished',
    ];
    const update = Object.fromEntries(Object.entries(req.body || {}).filter(([key]) => allowed.includes(key)));
    if (req.body?.content && !req.body?.message) update.message = req.body.content;
    const notice = await Notice.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!previous.isPublished && notice.isPublished) {
      await broadcastNoticeNotifications(req, notice);
    }
    res.json({ success: true, notice });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message || 'Unable to update notice.' });
  }
});

router.delete('/:id', ...adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notice ID.' });
    }
    const notice = await Notice.findByIdAndDelete(req.params.id);
    if (!notice) return res.status(404).json({ success: false, message: 'Notice not found.' });
    res.json({ success: true, message: 'Notice deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Unable to delete notice.' });
  }
});

module.exports = router;
