const express = require('express');
const {
  getTransplants,
  getTransplant,
  createTransplant,
  updateTransplant,
  deleteTransplant,
  findMatches,
  getTransplantStats
} = require('../controllers/transplants');

const router = express.Router();

const { protect, authorize } = require('../middleware/auth.');

router
  .route('/')
  .get(protect, getTransplants)
  .post(protect, authorize('admin', 'doctor'), createTransplant);

router
  .route('/:id')
  .get(protect, getTransplant)
  .put(protect, authorize('admin', 'doctor'), updateTransplant)
  .delete(protect, authorize('admin'), deleteTransplant);

router.post('/matches/find', protect, authorize('admin', 'doctor'), findMatches);
router.get('/stats/transplants', protect, authorize('admin'), getTransplantStats);

module.exports = router;