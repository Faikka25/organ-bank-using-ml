const express = require('express');
const {
  getRecipients,
  getRecipient,
  createRecipient,
  updateRecipient,
  deleteRecipient,
  getWaitlist,
  getRecipientStats
} = require('../controllers/recipients');

const router = express.Router();

const { protect, authorize } = require('../middleware/auth.');

router
  .route('/')
  .get(protect, getRecipients)
  .post(protect, authorize('admin', 'doctor'), createRecipient);

router
  .route('/:id')
  .get(protect, getRecipient)
  .put(protect, authorize('admin', 'doctor'), updateRecipient)
  .delete(protect, authorize('admin'), deleteRecipient);

router.get('/waitlist/all', protect, getWaitlist);
router.get('/stats/recipients', protect, authorize('admin'), getRecipientStats);

module.exports = router;