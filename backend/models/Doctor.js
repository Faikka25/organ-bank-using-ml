const mongoose = require('mongoose');

const doctorSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  licenseNumber: {
    type: String,
    required: true,
    unique: true
  },
  specialization: {
    type: String,
    required: true
  },
  qualifications: [String],
  experience: Number,
  hospital: {
    type: mongoose.Schema.ObjectId,
    ref: 'Hospital',
    required: true
  },
  contact: {
    phone: String,
    emergencyContact: String
  },
  availability: {
    type: Boolean,
    default: true
  },
  transplantSpecialties: [String],
  isVerified: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Doctor', doctorSchema);