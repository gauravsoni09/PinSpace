const Notification = require('../models/Notification');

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

module.exports = { getNotifications, markAllNotificationsRead };
