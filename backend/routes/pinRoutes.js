const express = require('express');

const {
  createPin,
  getAllPins,
  toggleLike,
  verifyAdmin,
  deletePinAsAdmin,
  deletePin,
  updatePin,
} = require('../controllers/pinController');

const protect = require('../middleware/authMiddleware');

const router = express.Router();
router.get('/', getAllPins);
router.post('/', protect, createPin);
router.post('/admin/verify', verifyAdmin);
router.delete('/admin/:id', deletePinAsAdmin);
router.post('/:id/like', protect, toggleLike);
router.delete('/:id', protect, deletePin);
router.put('/:id', protect, updatePin);

module.exports = router;

