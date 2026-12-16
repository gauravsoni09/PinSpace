const express = require('express');

const {createPin, getAllPins} = require('../controllers/pinController');

const protect = require('../middleware/authMiddleware');

const router = express.Router();
router.get('/', getAllPins);
router.post('/', protect, createPin);

module.exports = router;

