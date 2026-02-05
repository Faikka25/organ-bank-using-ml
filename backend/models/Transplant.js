const mongoose = require('mongoose');

const transplantSchema = new mongoose.Schema({
  donor: {
    type: mongoose.Schema.ObjectId,
    ref: 'Donor',
    required: true
  },
  recipient: {
    type: mongoose.Schema.ObjectId,
    ref: 'Recipient',
    required: true
  },
  organType: {
    type: String,
    enum: ['Liver', 'Kidney', 'Heart', 'Lung'],
    required: true
  },
  compatibilityScore: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  matchResult: {
    type: String,
    enum: ['Yes', 'No'],
    required: true
  },
  transplantDate: {
    type: Date,
    default: Date.now
  },
  urgencyLevel: {
    type: String,
    enum: ['Low', 'Medium', 'High'],
    required: true
  },
  surgeryDetails: {
    hospital: {
      type: mongoose.Schema.ObjectId,
      ref: 'Hospital',
      required: false
    },
    surgicalTeam: [{
      type: mongoose.Schema.ObjectId,
      ref: 'Doctor'
    }],
    surgeryDuration: Number,
    complications: String
  },
  outcome: {
    type: String,
    enum: ['Success', 'Failure', 'Not Done', 'In Progress'],
    default: 'Not Done'
  },
  followUp: {
    recoveryProgress: String,
    medication: String,
    nextCheckup: Date,
    notes: String
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Transplant', transplantSchema);