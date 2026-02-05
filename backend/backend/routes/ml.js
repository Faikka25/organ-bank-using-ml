const express = require('express');
const axios = require('axios');
const router = express.Router();

// Test ML connection
router.get('/test', async (req, res) => {
  try {
    const response = await axios.get('http://localhost:5001/health');
    res.json({
      success: true,
      message: '✅ ML service is connected and working!',
      mlService: response.data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '❌ ML service is not available',
      error: error.message
    });
  }
});

// Find organ matches
router.post('/matches', async (req, res) => {
  try {
    const { recipient, donors } = req.body;
    
    console.log('🔍 Finding organ matches for:', recipient.name);
    
    const response = await axios.post('http://localhost:5001/predict/matches', {
      recipient,
      donors
    });
    
    console.log('✅ Found', response.data.matchesFound, 'potential matches');
    res.json(response.data);
    
  } catch (error) {
    console.error('❌ ML service error:', error.message);
    res.status(500).json({
      success: false,
      error: 'Organ matching service unavailable',
      details: 'Please ensure the Python ML service is running on port 5001'
    });
  }
});

// Get compatibility score between donor and recipient
router.post('/compatibility', async (req, res) => {
  try {
    const { donor, recipient } = req.body;
    
    const response = await axios.post('http://localhost:5001/predict/compatibility', {
      donor,
      recipient
    });
    
    res.json(response.data);
    
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Compatibility check failed'
    });
  }
});
// ✅ ADD PREDICT ROUTES HERE
router.get('/predict', (req, res) => {
  // GET endpoint code here
});

router.post('/predict', async (req, res) => {
  // POST endpoint code here  
});



module.exports = router;