// routes/auth.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const SiteContent = require('../models/SiteContent');
const auth = require('../middleware/authMiddleware');
const { hasDashboardAccess } = require('../utils/permissions');
const { logActivity } = require('../utils/logger');

function createToken(userId) {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  try {
    const content = await SiteContent.findOne({ key: 'main' });
    if (content?.settings?.allowSignup === false) {
      return res.status(403).json({ message: 'New user registrations are currently disabled by the administrator.' });
    }

    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'This email is already registered. Please login.' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = new User({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword
    });
    await user.save();

    const token = createToken(user._id);

    res.status(201).json({
      message: `Welcome to Prachi Beauty Shop, ${user.name}!`,
      token,
      user
    });
  } catch (error) {
    console.error('Signup error:', error.message);
    res.status(500).json({ message: 'Server error during signup. Please try again.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    if (user.isActive === false) {
      return res.status(403).json({ message: 'Your account has been disabled. Contact the Super Admin.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    user.lastLogin = new Date();
    await user.save();

    if (hasDashboardAccess(user)) {
      await logActivity({
        req,
        user,
        action: 'ADMIN_LOGIN',
        entityType: 'auth',
        entityId: user._id,
        details: `${user.name} (${user.role}) signed in to the system.`
      });
    }

    const token = createToken(user._id);

    res.json({
      message: `Welcome back, ${user.name}!`,
      token,
      user
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ message: 'Server error during login. Please try again.' });
  }
});

// POST /api/auth/logout (protected)
router.post('/logout', auth, async (req, res) => {
  if (hasDashboardAccess(req.user)) {
    await logActivity({
      req,
      action: 'ADMIN_LOGOUT',
      entityType: 'auth',
      entityId: req.userId,
      details: `${req.user.name} signed out.`
    });
  }
  res.json({ message: 'Logged out successfully. Come back soon!' });
});

// GET /api/auth/me (protected)
router.get('/me', auth, async (req, res) => {
  res.json({ user: req.user });
});

// PUT /api/auth/profile (protected)
router.put('/profile', auth, async (req, res) => {
  try {
    const { name, phone, address } = req.body;
    const updates = {};
    if (name && name.trim().length >= 2) updates.name = name.trim();
    if (phone !== undefined) updates.phone = String(phone).trim();
    if (address) updates.address = address;

    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: updates },
      { new: true, runValidators: true }
    );
    res.json({ message: 'Profile updated!', user });
  } catch (error) {
    res.status(500).json({ message: 'Could not update profile' });
  }
});

// PUT /api/auth/change-password (protected)
router.put('/change-password', auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.userId);
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();

    if (hasDashboardAccess(user)) {
      await logActivity({
        req,
        user,
        action: 'PASSWORD_CHANGED',
        entityType: 'auth',
        entityId: user._id,
        details: `${user.name} updated their account password.`
      });
    }

    res.json({ message: 'Password updated successfully.' });
  } catch (error) {
    res.status(500).json({ message: 'Could not change password.' });
  }
});

module.exports = router;
