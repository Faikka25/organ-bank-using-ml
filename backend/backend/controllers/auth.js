const asyncHandler = require('../middleware/asyncHandler');
const ErrorResponse = require('../utils/errorResponse');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const express = require('express');

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = asyncHandler(async (req, res, next) => {
  const { name, email, password, role, phone, address } = req.body;

  // Create user
  const user = await User.create({
    name,
    email,
    password,
    role,
    phone,
    address
  });

  // If user is a donor, create donor record
  if (role === 'donor') {
    try {
      const Donor = require('../models/Donor');
      const { age, bloodGroup, organType, location } = req.body;
      
      await Donor.create({
        name,
        email,
        age,
        bloodGroup,
        organType,
        location,
        contact: phone,
        status: 'Available'
      });
      console.log(`✅ Donor record created for ${email}`);
    } catch (error) {
      console.error('Error creating donor record:', error);
    }
  }

  // If user is a recipient, create recipient record
  if (role === 'recipient') {
    try {
      const Recipient = require('../models/Recipient');
      const { age, bloodGroup, requiredOrgan, urgencyLevel, medicalHistory } = req.body;
      
      await Recipient.create({
        name,
        email,
        age,
        bloodGroup,
        requiredOrgan,
        urgencyLevel: urgencyLevel || 'Medium',
        medicalHistory: medicalHistory || '',
        contact: phone,
        status: 'Waiting'
      });
      console.log(`✅ Recipient record created for ${email}`);
    } catch (error) {
      console.error('Error creating recipient record:', error);
    }
  }

  await sendTokenResponse(user, 200, res);
});

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;

  // Validate email & password
  if (!email || !password) {
    return next(new ErrorResponse('Please provide an email and password', 400));
  }

  // Check for user
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    return next(new ErrorResponse('Invalid credentials', 401));
  }

  // Check if password matches
  const isMatch = await user.matchPassword(password);

  if (!isMatch) {
    return next(new ErrorResponse('Invalid credentials', 401));
  }

  sendTokenResponse(user, 200, res);
});

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id);

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Update user details
// @route   PUT /api/auth/updatedetails
// @access  Private
exports.updateDetails = asyncHandler(async (req, res, next) => {
  const fieldsToUpdate = {
    name: req.body.name,
    email: req.body.email,
    phone: req.body.phone,
    address: req.body.address
  };

  const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Update password
// @route   PUT /api/auth/updatepassword
// @access  Private
exports.updatePassword = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+password');

  // Check current password
  if (!(await user.matchPassword(req.body.currentPassword))) {
    return next(new ErrorResponse('Password is incorrect', 401));
  }

  user.password = req.body.newPassword;
  await user.save();

  sendTokenResponse(user, 200, res);
});

// @desc    Log user out / clear cookie
// @route   GET /api/auth/logout
// @access  Private
exports.logout = asyncHandler(async (req, res, next) => {
  res.status(200).json({
    success: true,
    data: {}
  });
});

// Get token from model, create cookie and send response
const sendTokenResponse = async (user, statusCode, res) => {
  // Create token
  const token = generateToken(user._id);

  const options = {
    expires: new Date(
      Date.now() + process.env.JWT_COOKIE_EXPIRE * 24 * 60 * 60 * 1000
    ),
    httpOnly: true
  };

  if (process.env.NODE_ENV === 'production') {
    options.secure = true;
  }

  // Build user response object
  const userResponse = {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    address: user.address
  };

  // If user is a donor, fetch their donor data
  if (user.role === 'donor') {
    try {
      const Donor = require('../models/Donor');
      const donorData = await Donor.findOne({ email: user.email });
      if (donorData) {
        userResponse.donorData = {
          organType: donorData.organType,
          bloodGroup: donorData.bloodGroup,
          location: donorData.location,
          age: donorData.age,
          status: donorData.status,
          contact: donorData.contact,
          registrationDate: donorData.createdAt
        };
      }
    } catch (error) {
      console.error('Error fetching donor data:', error);
    }
  }

  // If user is a recipient, fetch their recipient data
  if (user.role === 'recipient') {
    try {
      const Recipient = require('../models/Recipient');
      const recipientData = await Recipient.findOne({ email: user.email });
      if (recipientData) {
        userResponse.recipientData = {
          requiredOrgan: recipientData.requiredOrgan,
          bloodGroup: recipientData.bloodGroup,
          urgencyLevel: recipientData.urgencyLevel,
          age: recipientData.age,
          status: recipientData.status,
          contact: recipientData.contact,
          medicalHistory: recipientData.medicalHistory,
          registrationDate: recipientData.createdAt
        };
      }
    } catch (error) {
      console.error('Error fetching recipient data:', error);
    }
  }

  res
    .status(statusCode)
    .cookie('token', token, options)
    .json({
      success: true,
      token,
      data: userResponse
    });
};
const router = express.Router();
exports.router = router;
