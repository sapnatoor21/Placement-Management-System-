const express = require('express');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const protect = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);

router.get('/', async (req, res) => {
  try {
    const status = String(req.query.status || 'all').toLowerCase();
    const category = String(req.query.category || req.query.type || '').trim();
    const search = String(req.query.search || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 100));

    const baseQuery = { userId: req.user._id };
    const filterQuery = { ...baseQuery };

    if (status === 'unread') filterQuery.isRead = false;
    else if (status === 'read' || status === 'history') filterQuery.isRead = true;

    if (category && category !== 'all') {
      filterQuery.type = new RegExp(`^${category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }

    if (search) {
      const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(safe, 'i');
      filterQuery.$or = [{ title: regex }, { message: regex }, { type: regex }];
    }

    const [notifications, totalFiltered, totalCount, unreadCount] = await Promise.all([
      Notification.find(filterQuery)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filterQuery),
      Notification.countDocuments(baseQuery),
      Notification.countDocuments({ ...baseQuery, isRead: false }),
    ]);

    const readCount = Math.max(0, totalCount - unreadCount);
    const totalPages = Math.max(1, Math.ceil(totalFiltered / limit));

    return res.json({
      success: true,
      notifications,
      unreadCount,
      readCount,
      totalCount,
      filteredCount: totalFiltered,
      page,
      limit,
      totalPages,
      hasMore: page < totalPages,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Unable to load notifications.' });
  }
});

router.patch('/read-all', async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return res.json({
      success: true,
      updatedCount: result.modifiedCount || 0,
      message: 'All notifications marked as read and preserved in your Notification History.',
    });
  } catch {
    return res.status(500).json({ success: false, message: 'Unable to update notifications.' });
  }
});

router.patch('/:id/read', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid notification ID.' });
  }
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );
  if (!notification) {
    return res.status(404).json({ success: false, message: 'Notification not found.' });
  }
  return res.json({ success: true, notification });
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid notification ID.' });
  }
  const notification = await Notification.findOneAndDelete({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!notification) {
    return res.status(404).json({ success: false, message: 'Notification not found.' });
  }
  return res.json({ success: true });
});

module.exports = router;
