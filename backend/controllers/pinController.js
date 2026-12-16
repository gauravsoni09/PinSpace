const Pin = require('../models/pin');
const mongoose = require('mongoose');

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
    const pins = await Pin.find()
      .populate('createdBy', '_id username')
      .sort({ createdAt: -1 });

    res.status(200).json(pins);
  }
  catch (error) {
    res.status(500).json({message: error.message});
  }
}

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


module.exports = { createPin, getAllPins, deletePin };