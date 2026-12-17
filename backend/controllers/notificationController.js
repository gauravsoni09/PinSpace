const Notification = require('../models/Notification');
const mongoose = require('mongoose');

const ACTIVE_NOTIFICATION_MS = 30 * 24 * 60 * 60 * 1000;
const HISTORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const getNotifications = async (req, res) => {
  try {
    const recipient = req.user?._id || req.user?.id || req.user;
    const activeSince = new Date(Date.now() - ACTIVE_NOTIFICATION_MS);
    const activeFilter = { recipient, deletedAt: null, updatedAt: { $gt: activeSince } };
    const [notifications, unreadCount] = await Promise.all([
      Notification.find(activeFilter)
        .sort({ updatedAt: -1 })
        .limit(20)
        .populate('actor', 'name username')
        .populate('pin', 'title imageUrl'),
      Notification.countDocuments({ ...activeFilter, isRead: false }),
    ]);

    const items = notifications.map((notification) => {
      const item = notification.toObject();
      if (item.actor) item.actor.name = item.actor.name || item.actor.username;
      return item;
    });

    return res.status(200).json({ notifications: items, unreadCount });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getDeletedNotifications = async (req, res) => {
  try {
    const recipient = req.user?._id || req.user?.id || req.user;
    const now = Date.now();
    const activeCutoff = new Date(now - ACTIVE_NOTIFICATION_MS);
    const historyCutoff = new Date(now - ACTIVE_NOTIFICATION_MS - HISTORY_RETENTION_MS);
    const notifications = await Notification.find({
      recipient,
      $or: [
        { deletedAt: { $gt: historyCutoff } },
        {
          deletedAt: null,
          updatedAt: { $gt: historyCutoff, $lte: activeCutoff },
        },
      ],
    })
      .sort({ updatedAt: -1 })
      .populate('actor', 'name username')
      .populate('pin', 'title imageUrl');

    const items = notifications.map((notification) => {
      const item = notification.toObject();
      if (item.actor) item.actor.name = item.actor.name || item.actor.username;
      if (!item.deletedAt) {
        item.deletedAt = new Date(new Date(item.updatedAt).getTime() + ACTIVE_NOTIFICATION_MS);
      }
      return item;
    });

    return res.status(200).json({ notifications: items });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const markAllNotificationsRead = async (req, res) => {
  try {
    const recipient = req.user?._id || req.user?.id || req.user;
    const activeSince = new Date(Date.now() - ACTIVE_NOTIFICATION_MS);
    await Notification.updateMany(
      { recipient, deletedAt: null, updatedAt: { $gt: activeSince }, isRead: false },
      { $set: { isRead: true } },
      { timestamps: false }
    );
    return res.status(200).json({ message: 'Notifications marked as read' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const markNotificationRead = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.notificationId)) {
      return res.status(400).json({ message: 'Invalid notification ID' });
    }

    const recipient = req.user?._id || req.user?.id || req.user;
    const activeSince = new Date(Date.now() - ACTIVE_NOTIFICATION_MS);
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.notificationId, recipient, deletedAt: null, updatedAt: { $gt: activeSince } },
      { $set: { isRead: true } },
      { new: true, timestamps: false }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    return res.status(200).json({ message: 'Notification marked as read' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const deleteNotification = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.notificationId)) {
      return res.status(400).json({ message: 'Invalid notification ID' });
    }

    const recipient = req.user?._id || req.user?.id || req.user;
    const deletedAt = new Date();
    const activeSince = new Date(deletedAt.getTime() - ACTIVE_NOTIFICATION_MS);
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.notificationId,
        recipient,
        deletedAt: null,
        updatedAt: { $gt: activeSince },
      },
      {
        $set: {
          deletedAt,
          purgeAt: new Date(deletedAt.getTime() + HISTORY_RETENTION_MS),
          isRead: true,
        },
      },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    const unreadCount = await Notification.countDocuments({
      recipient,
      deletedAt: null,
      updatedAt: { $gt: activeSince },
      isRead: false,
    });

    return res.status(200).json({ message: 'Notification deleted', unreadCount });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getNotifications,
  getDeletedNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  deleteNotification,
};
