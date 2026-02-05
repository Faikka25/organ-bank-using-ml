const mongoose = require('mongoose');

const OrganInventorySchema = new mongoose.Schema({
  organType: {
    type: String,
    required: true,
    enum: ['Kidney', 'Liver', 'Heart', 'Lung', 'Pancreas']
  },
  bloodType: {
    type: String,
    required: true,
    enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
  },
  quantity: {
    type: Number,
    default: 0,
    min: 0
  },
  available: {
    type: Number,
    default: 0,
    min: 0
  },
  reserved: {
    type: Number,
    default: 0,
    min: 0
  },
  lastUpdated: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Create compound index for unique organType + bloodType combination
OrganInventorySchema.index({ organType: 1, bloodType: 1 }, { unique: true });

module.exports = mongoose.model('OrganInventory', OrganInventorySchema);