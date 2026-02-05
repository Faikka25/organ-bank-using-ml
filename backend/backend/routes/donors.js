const express = require('express');
const {
  getDonors,
  getDonor,
  createDonor,
  updateDonor,
  deleteDonor,
  getDonorStats
} = require('../controllers/donors');

const router = express.Router();

const { protect, authorize } = require('../middleware/auth.');

router
  .route('/')
  .get(protect, getDonors)
  .post(protect, authorize('admin', 'doctor'), createDonor);

router
  .route('/:id')
  .get(protect, getDonor)
  .put(protect, authorize('admin', 'doctor'), updateDonor)
  .delete(protect, authorize('admin'), deleteDonor);

router.get('/stats/donors', protect, authorize('admin'), getDonorStats);

module.exports = router;