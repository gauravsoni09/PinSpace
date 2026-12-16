// 1. Express aur Router import karo
const express = require('express');
const router = express.Router();

// 2. Controller functions import karo
const { registerUser, loginUser } = require('../controllers/authController');

// 3. Routes define karo
router.post('/register', registerUser);
router.post('/login', loginUser);

// 4. Router export karo
module.exports = router;