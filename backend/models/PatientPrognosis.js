const mongoose = require('mongoose');

const PatientPrognosisSchema = new mongoose.Schema({
  recipientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Recipient',
    required: true
  },
  organType: {
    type: String,
    required: true,
    enum: ['Kidney', 'Liver', 'Heart', 'Lung', 'Pancreas']
  },
  predictionDate: {
    type: Date,
    default: Date.now
  },
  survivalProbability: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  recoveryTime: {
    type: String,
    required: true
  },
  riskFactors: {
    type: String,
    required: true
  },
  recommendations: {
    type: String,
    required: true
  },
  successRate: {
    type: Number,
    default: 85,
    min: 0,
    max: 100
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('PatientPrognosis', PatientPrognosisSchema);