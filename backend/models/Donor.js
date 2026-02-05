const mongoose = require('mongoose');

const DonorSchema = new mongoose.Schema({
  name: { type: String, required: true },
  age: { type: Number, required: true },
  bloodGroup: { type: String, required: true },
  organType: { type: String, required: true },
  contact: { type: String, required: false },
  email: { type: String },
  medicalHistory: { type: String, default: '' },
  location: { type: String, required: true },
  status: { type: String, default: 'Available' },
  registrationDate: { type: Date, default: Date.now },
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: false 
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Donor', DonorSchema);