const express = require('express');
const protect = require('../middleware/authMiddleware');
const {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} = require('../controllers/notificationController');

const router = express.Router();

router.get('/', protect, getNotifications);
router.put('/read-all', protect, markAllNotificationsRead);
router.put('/:notificationId/read', protect, markNotificationRead);

module.exports = router;
