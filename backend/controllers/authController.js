const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const registerUser = async (req, res) => {
  try {
    const { username, email, password } = req.body;

    const userExist = await User.findOne({ email });
    if (userExist) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({ username, email, password: hashedPassword });
    return res.status(201).json({ message: 'User registered successfully', userId: user._id });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(200).json({
      message: 'Login successful',
      token: token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({ message: 'No account found with this email' });
    }

    const emailUser = process.env.EMAIL_USER?.trim();
    const brevoApiKey = process.env.BREVO_API_KEY?.trim();
    const configuredFrontendUrl = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');
    const missingConfig = [];
    if (!emailUser) missingConfig.push('EMAIL_USER');
    if (!brevoApiKey) missingConfig.push('BREVO_API_KEY');
    if (process.env.NODE_ENV === 'production' && !configuredFrontendUrl) {
      missingConfig.push('FRONTEND_URL');
    }

    if (missingConfig.length) {
      console.error('Email send error:', new Error(`Missing configuration: ${missingConfig.join(', ')}`));
      return res.status(503).json({ message: 'Password reset email is not configured. Please contact support.' });
    }

    const resetToken = crypto.randomBytes(20).toString('hex');
    user.resetPasswordToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');
    user.resetPasswordExpire = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const frontendUrl = configuredFrontendUrl || 'http://localhost:5173';
    const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: #dc2626;">PinSpace Password Reset</h2>
        <p>Hi <strong>${user.username}</strong>,</p>
        <p>You requested a password reset. Click the button below to set a new password (valid for <strong>15 minutes</strong>):</p>
        <a href="${resetUrl}" style="display: inline-block; background-color: #dc2626; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 15px 0;">Reset Password</a>
        <p style="font-size: 12px; color: #666;">If you didn't request this, you can safely ignore this email.</p>
      </div>
    `;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoApiKey,
          'Content-Type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'PinSpace', email: emailUser },
          to: [{ email: user.email }],
          subject: 'PinSpace - Password Reset Link',
          htmlContent,
        }),
        signal: controller.signal,
      });

      const responseBody = await response.text();
      if (!response.ok) {
        throw new Error(`Brevo API returned ${response.status}: ${responseBody}`);
      }
    } catch (error) {
      const timedOut = controller.signal.aborted;
      const emailError = timedOut
        ? new Error('Brevo email request timed out after 10 seconds')
        : error;
      console.error('Email send error:', emailError);
      user.resetPasswordToken = undefined;
      user.resetPasswordExpire = undefined;
      await user.save();
      return res
        .status(timedOut ? 504 : 502)
        .json({ message: timedOut ? 'Email service timed out. Please try again.' : 'Failed to send reset email. Please try again.' });
    } finally {
      clearTimeout(timeout);
    }

    res.status(200).json({ message: 'Password reset link sent to your email!' });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ message: 'Unable to process the password reset request. Please try again.' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const hashedToken = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired reset link' });
    }

    user.password = await bcrypt.hash(password, 10);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    res.status(200).json({ message: 'Password reset successful! You can now login.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { registerUser, loginUser, forgotPassword, resetPassword };