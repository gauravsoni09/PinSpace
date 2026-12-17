const express = require('express');

const {createPin, getAllPins, deletePin, updatePin} = require('../controllers/pinController');

const protect = require('../middleware/authMiddleware');

const router = express.Router();
router.get('/', getAllPins);
router.post('/', protect, createPin);
router.delete('/:id', protect, deletePin);
router.put('/:id', protect, updatePin);

module.exports = router;

