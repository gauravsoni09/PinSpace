const Pin = require('../models/pin');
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
    const pins = await Pin.find().sort({ createdAt: -1 });

    res.status(200).json(pins);
  }
  catch (error) {
    res.status(500).json({message: error.message});
  }
}


module.exports = { createPin, getAllPins};