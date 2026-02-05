const {
  register,
  login,
  getMe,
  updateDetails,
  updatePassword,
  logout,
  router
} = require('../controllers/auth');

const { protect } = require('../middleware/auth.');

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.put('/updatedetails', protect, updateDetails);
router.put('/updatepassword', protect, updatePassword);
router.get('/logout', logout);

module.exports = router;