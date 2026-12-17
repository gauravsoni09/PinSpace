const User = require('../models/User');
const Pin = require('../models/pin');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const NAME_CHANGE_LIMIT = 2;
const NAME_CHANGE_WINDOW_MS = 24 * 60 * 60 * 1000;

function getRecentNameChanges(timestamps, now = Date.now()) {
  const cutoff = now - NAME_CHANGE_WINDOW_MS;
  return (timestamps || []).filter((timestamp) => new Date(timestamp).getTime() > cutoff);
}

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
        name: user.name || user.username,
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

const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const [stats] = await Pin.aggregate([
      { $match: { createdBy: user._id } },
      {
        $group: {
          _id: null,
          totalPins: { $sum: 1 },
          totalLikes: {
            $sum: { $size: { $ifNull: ['$likes', []] } },
          },
        },
      },
    ]);

    const recentNameChanges = getRecentNameChanges(user.nameChangeTimestamps);
    const currentName = user.name || user.username;

    return res.status(200).json({
      name: currentName,
      username: user.username,
      email: user.email,
      avatar: user.avatar || '',
      avatarInitial: (currentName || user.email || '?').charAt(0).toUpperCase(),
      remainingNameChanges: Math.max(0, NAME_CHANGE_LIMIT - recentNameChanges.length),
      createdAt: user.createdAt,
      joinedAt: user.createdAt,
      totalPins: stats?.totalPins || 0,
      totalLikes: stats?.totalLikes || 0,
      totalLikesReceived: stats?.totalLikes || 0,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const updateName = async (req, res) => {
  try {
    const rawName = req.body?.name;
    if (typeof rawName !== 'string') {
      return res.status(400).json({ message: 'Name must be between 2 and 40 characters' });
    }

    const name = rawName.trim();
    if (name.length < 2 || name.length > 40) {
      return res.status(400).json({ message: 'Name must be between 2 and 40 characters' });
    }

    const now = new Date();
    const cutoff = new Date(now.getTime() - NAME_CHANGE_WINDOW_MS);
    const recentChangesExpression = {
      $filter: {
        input: { $ifNull: ['$nameChangeTimestamps', []] },
        as: 'changeTimestamp',
        cond: { $gt: ['$$changeTimestamp', cutoff] },
      },
    };
    const user = await User.findOneAndUpdate(
      {
        _id: req.user,
        $expr: {
          $and: [
            { $ne: [{ $ifNull: ['$name', '$username'] }, name] },
            { $lt: [{ $size: recentChangesExpression }, NAME_CHANGE_LIMIT] },
          ],
        },
      },
      [
        {
          $set: {
            name,
            nameChangeTimestamps: {
              $concatArrays: [recentChangesExpression, [now]],
            },
          },
        },
      ],
      { new: true, updatePipeline: true }
    ).select('name username nameChangeTimestamps');

    if (!user) {
      const currentUser = await User.findById(req.user).select('name username nameChangeTimestamps');
      if (!currentUser) {
        return res.status(404).json({ message: 'User not found' });
      }

      const recentChanges = getRecentNameChanges(currentUser.nameChangeTimestamps, now.getTime());
      if ((currentUser.name || currentUser.username) === name) {
        return res.status(200).json({
          message: 'Your name is already set to this value',
          name: currentUser.name || currentUser.username,
          remainingNameChanges: Math.max(0, NAME_CHANGE_LIMIT - recentChanges.length),
        });
      }
      if (recentChanges.length >= NAME_CHANGE_LIMIT) {
        return res.status(429).json({ message: 'You can only change your name 2 times a day.' });
      }

      return res.status(409).json({ message: 'Unable to update your name. Please try again.' });
    }

    const recentChanges = getRecentNameChanges(user.nameChangeTimestamps, now.getTime());
    return res.status(200).json({
      message: 'Name updated successfully',
      name: user.name,
      remainingNameChanges: Math.max(0, NAME_CHANGE_LIMIT - recentChanges.length),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ message: 'Current and new passwords are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const user = await User.findById(req.user);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!(await bcrypt.compare(currentPassword, user.password))) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    return res.status(200).json({ message: 'Password updated successfully' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const deleteAccount = async (req, res) => {
  try {
    const { password } = req.body || {};
    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Password is required' });
    }

    const user = await User.findById(req.user);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Password is incorrect' });
    }

    await Pin.deleteMany({ createdBy: user._id });
    await Pin.updateMany(
      { createdBy: { $ne: user._id } },
      {
        $pull: {
          likes: user._id,
          comments: { user: user._id },
        },
      }
    );
    await user.deleteOne();

    return res.status(200).json({ message: 'Account deleted' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  registerUser,
  loginUser,
  forgotPassword,
  resetPassword,
  getProfile,
  updateName,
  changePassword,
  deleteAccount,
};