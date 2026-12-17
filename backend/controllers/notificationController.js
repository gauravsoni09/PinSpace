const Notification = require('../models/Notification');
const mongoose = require('mongoose');

const getNotifications = async (req, res) => {
  try {
    const recipient = req.user?._id || req.user?.id || req.user;
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient })
        .sort({ updatedAt: -1 })
        .limit(20)
        .populate('actor', 'name username')
        .populate('pin', 'title imageUrl'),
      Notification.countDocuments({ recipient, isRead: false }),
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

const markAllNotificationsRead = async (req, res) => {
  try {
    const recipient = req.user?._id || req.user?.id || req.user;
    await Notification.updateMany(
      { recipient, isRead: false },
      { $set: { isRead: true } }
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
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.notificationId, recipient },
      { $set: { isRead: true } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    return res.status(200).json({ message: 'Notification marked as read' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = { getNotifications, markAllNotificationsRead, markNotificationRead };
