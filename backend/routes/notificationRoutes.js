const express = require('express');
const protect = require('../middleware/authMiddleware');
const {
  getNotifications,
  getDeletedNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  deleteNotification,
} = require('../controllers/notificationController');

const router = express.Router();

router.get('/', protect, getNotifications);
router.get('/deleted', protect, getDeletedNotifications);
router.put('/read-all', protect, markAllNotificationsRead);
router.put('/:notificationId/read', protect, markNotificationRead);
router.delete('/:notificationId', protect, deleteNotification);

module.exports = router;
