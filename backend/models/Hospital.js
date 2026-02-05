const mongoose = require('mongoose');

const hospitalSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true
  },
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  },
  contact: {
    phone: String,
    email: String,
    emergencyContact: String
  },
  facilities: [String],
  transplantSpecialties: [String],
  bedCapacity: Number,
  icuBeds: Number,
  transplantTeam: [{
    doctor: {
      type: mongoose.Schema.ObjectId,
      ref: 'Doctor'
    },
    specialty: String
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Hospital', hospitalSchema);