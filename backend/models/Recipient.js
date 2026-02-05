const mongoose = require('mongoose');

const RecipientSchema = new mongoose.Schema({
  name: { type: String, required: true },
  age: { type: Number, required: true },
  bloodGroup: { type: String, required: true },
  requiredOrgan: { type: String, required: true },
  urgencyLevel: { type: String, default: 'Medium' },
  contact: { type: String, required: false },
  email: { type: String },
  location: { type: String, default: '' },
  medicalHistory: { type: String, default: '' },
  medicalReportPath: { type: String, default: '' },
  status: { type: String, default: 'Waiting' },
  registrationDate: { type: Date, default: Date.now },
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: false 
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Recipient', RecipientSchema);