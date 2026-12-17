const Pin = require('../models/pin');
const Notification = require('../models/Notification');
const mongoose = require('mongoose');
const { timingSafeEqual } = require('crypto');

const isAdminPasswordValid = (password) => {
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (typeof password !== 'string' || !expectedPassword) {
    return false;
  }

  const expected = Buffer.from(expectedPassword);
  const provided = Buffer.from(password);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
};

const createPin = async (req, res) => {
    try {const {title, description, imageUrl} = req.body;
    
    const pin = await Pin.create({title, description, imageUrl, createdBy: req.user})
    return res.status(201).json(pin);
}


   catch (error) {
    res.status(500).json({ message: error.message}); 
   }
   
   
}

const getAllPins = async (req, res) => {
  try {
    const hasPagination = req.query.limit !== undefined || req.query.page !== undefined;
    let query = Pin.find()
      .populate('createdBy', '_id username')
      .sort({ createdAt: -1 });

    if (hasPagination) {
      const page = req.query.page === undefined ? 1 : Number(req.query.page);
      const limit = req.query.limit === undefined ? 20 : Number(req.query.limit);
      const skip = (page - 1) * limit;
      if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100 ||
        !Number.isSafeInteger(skip)
      ) {
        return res.status(400).json({ message: 'Page must be positive and limit must be between 1 and 100' });
      }

      query = query.skip(skip).limit(limit);
    }

    const pins = await query.exec();
    return res.status(200).json(pins);
  } catch (error) {
    console.error('Failed to fetch pins:', error);
    return res.status(500).json({ message: 'Failed to load pins' });
  }
};

const toggleLike = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const pin = await Pin.findById(req.params.id);
    if (!pin) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const userId = String(req.user?._id || req.user?.id || req.user);
    const likeIndex = pin.likes.findIndex((like) => String(like) === userId);
    if (likeIndex === -1) {
      pin.likes.push(userId);
    } else {
      pin.likes.splice(likeIndex, 1);
    }

    await pin.save();
    const ownerId = pin.createdBy?._id || pin.createdBy;
    if (likeIndex === -1 && String(ownerId) !== userId) {
      try {
        await Notification.updateOne(
          { recipient: ownerId, actor: userId, pin: pin._id, type: 'like' },
          {
            $set: { isRead: false, deletedAt: null, purgeAt: null },
            $setOnInsert: { recipient: ownerId, actor: userId, pin: pin._id, type: 'like' },
          },
          { upsert: true }
        );
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
    }

    const likes = [...pin.likes];
    return res.status(200).json({ likes, likeCount: likes.length });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const addComment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      return res.status(400).json({ message: 'Comment text is required' });
    }
    if (text.length > 280) {
      return res.status(400).json({ message: 'Comment must be 280 characters or fewer' });
    }

    const pin = await Pin.findById(req.params.id);
    if (!pin) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const actorId = req.user?._id || req.user?.id || req.user;
    const ownerId = pin.createdBy?._id || pin.createdBy;
    pin.comments.push({ user: actorId, text });
    await pin.save();

    if (String(actorId) !== String(ownerId)) {
      await Notification.create({
        recipient: ownerId,
        actor: actorId,
        type: 'comment',
        pin: pin._id,
        commentText: text.slice(0, 160),
      });
    }

    return res.status(201).json({ message: 'Comment added' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const verifyAdmin = (req, res) => {
  if (!isAdminPasswordValid(req.body?.password)) {
    return res.status(401).json({ message: 'Invalid admin password' });
  }
  return res.status(200).json({ message: 'Admin password verified' });
};

const deletePinAsAdmin = async (req, res) => {
  if (!isAdminPasswordValid(req.get('x-admin-password'))) {
    return res.status(401).json({ message: 'Invalid admin password' });
  }

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const pin = await Pin.findById(req.params.id);
    if (!pin) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    await pin.deleteOne();
    return res.status(200).json({ message: 'Pin deleted by admin', id: pin._id });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const deletePin = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const pin = await Pin.findById(req.params.id);
    if (!pin) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const ownerId = pin.createdBy?._id || pin.createdBy;
    const requesterId = req.user?._id || req.user?.id || req.user;
    if (String(ownerId) !== String(requesterId)) {
      return res.status(403).json({ message: 'Not authorized to delete this pin' });
    }

    await pin.deleteOne();
    return res.status(200).json({ message: 'Pin deleted', id: pin._id });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const updatePin = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const pin = await Pin.findById(req.params.id);
    if (!pin) {
      return res.status(404).json({ message: 'Pin not found' });
    }

    const ownerId = pin.createdBy?._id || pin.createdBy;
    const requesterId = req.user?._id || req.user?.id || req.user;
    if (String(ownerId) !== String(requesterId)) {
      return res.status(403).json({ message: 'Not authorized to update this pin' });
    }

    const body = req.body || {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      return res.status(400).json({ message: 'Title is required' });
    }
    if (title.length > 100) {
      return res.status(400).json({ message: 'Title must be 100 characters or fewer' });
    }

    let description = pin.description || '';
    if (body.description !== undefined) {
      if (typeof body.description !== 'string') {
        return res.status(400).json({ message: 'Description must be a string' });
      }
      description = body.description.trim();
      if (description.length > 500) {
        return res.status(400).json({ message: 'Description must be 500 characters or fewer' });
      }
    }

    const changed = title !== pin.title || description !== (pin.description || '');
    pin.title = title;
    pin.description = description;
    if (changed) {
      pin.edited = true;
      pin.editedAt = new Date();
    }
    await pin.save();
    await pin.populate('createdBy', '_id username');
    return res.status(200).json(pin);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createPin,
  getAllPins,
  toggleLike,
  addComment,
  verifyAdmin,
  deletePinAsAdmin,
  deletePin,
  updatePin,
};