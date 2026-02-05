const asyncHandler = require('../middleware/asyncHandler');
const ErrorResponse = require('../utils/errorResponse');
const Recipient = require('../models/Recipient');

// @desc    Get all recipients
// @route   GET /api/recipients
// @access  Private
exports.getRecipients = asyncHandler(async (req, res, next) => {
  let query;

  // Copy req.query
  const reqQuery = { ...req.query };

  // Fields to exclude
  const removeFields = ['select', 'sort', 'page', 'limit'];

  // Loop over removeFields and delete them from reqQuery
  removeFields.forEach(param => delete reqQuery[param]);

  // Create query string
  let queryStr = JSON.stringify(reqQuery);

  // Create operators ($gt, $gte, etc)
  queryStr = queryStr.replace(/\b(gt|gte|lt|lte|in)\b/g, match => `$${match}`);

  // Finding resource
  query = Recipient.find(JSON.parse(queryStr)).populate('user hospital doctor');

  // Select Fields
  if (req.query.select) {
    const fields = req.query.select.split(',').join(' ');
    query = query.select(fields);
  }

  // Sort
  if (req.query.sort) {
    const sortBy = req.query.sort.split(',').join(' ');
    query = query.sort(sortBy);
  } else {
    query = query.sort('-dateAdded');
  }

  // Pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 25;
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const total = await Recipient.countDocuments();

  query = query.skip(startIndex).limit(limit);

  // Executing query
  const recipients = await query;

  // Pagination result
  const pagination = {};

  if (endIndex < total) {
    pagination.next = {
      page: page + 1,
      limit
    };
  }

  if (startIndex > 0) {
    pagination.prev = {
      page: page - 1,
      limit
    };
  }

  res.status(200).json({
    success: true,
    count: recipients.length,
    pagination,
    data: recipients
  });
});

// @desc    Get single recipient
// @route   GET /api/recipients/:id
// @access  Private
exports.getRecipient = asyncHandler(async (req, res, next) => {
  const recipient = await Recipient.findById(req.params.id).populate('user hospital doctor');

  if (!recipient) {
    return next(
      new ErrorResponse(`Recipient not found with id of ${req.params.id}`, 404)
    );
  }

  res.status(200).json({
    success: true,
    data: recipient
  });
});

// @desc    Create new recipient
// @route   POST /api/recipients
// @access  Private
exports.createRecipient = asyncHandler(async (req, res, next) => {
  // Add user to req.body
  req.body.user = req.user.id;

  const recipient = await Recipient.create(req.body);

  res.status(201).json({
    success: true,
    data: recipient
  });
});

// @desc    Update recipient
// @route   PUT /api/recipients/:id
// @access  Private
exports.updateRecipient = asyncHandler(async (req, res, next) => {
  let recipient = await Recipient.findById(req.params.id);

  if (!recipient) {
    return next(
      new ErrorResponse(`Recipient not found with id of ${req.params.id}`, 404)
    );
  }

  // Make sure user is recipient owner or admin/doctor
  if (recipient.user.toString() !== req.user.id && 
      !['admin', 'doctor'].includes(req.user.role)) {
    return next(
      new ErrorResponse(
        `User ${req.user.id} is not authorized to update this recipient`,
        401
      )
    );
  }

  recipient = await Recipient.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    data: recipient
  });
});

// @desc    Delete recipient
// @route   DELETE /api/recipients/:id
// @access  Private
exports.deleteRecipient = asyncHandler(async (req, res, next) => {
  const recipient = await Recipient.findById(req.params.id);

  if (!recipient) {
    return next(
      new ErrorResponse(`Recipient not found with id of ${req.params.id}`, 404)
    );
  }

  // Make sure user is recipient owner or admin
  if (recipient.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(
      new ErrorResponse(
        `User ${req.user.id} is not authorized to delete this recipient`,
        401
      )
    );
  }

  await recipient.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

// @desc    Get waitlist
// @route   GET /api/recipients/waitlist/all
// @access  Private
exports.getWaitlist = asyncHandler(async (req, res, next) => {
  const waitlist = await Recipient.find({ currentStatus: 'waiting' })
    .populate('user hospital doctor')
    .sort('urgencyLevel dateAdded');

  res.status(200).json({
    success: true,
    count: waitlist.length,
    data: waitlist
  });
});

// @desc    Get recipient statistics
// @route   GET /api/recipients/stats/recipients
// @access  Private/Admin
exports.getRecipientStats = asyncHandler(async (req, res, next) => {
  const stats = await Recipient.aggregate([
    {
      $group: {
        _id: '$bloodGroup',
        count: { $sum: 1 },
        avgAge: { $avg: '$age' }
      }
    }
  ]);

  const organStats = await Recipient.aggregate([
    {
      $group: {
        _id: '$requiredOrgan',
        count: { $sum: 1 }
      }
    }
  ]);

  const urgencyStats = await Recipient.aggregate([
    {
      $group: {
        _id: '$urgencyLevel',
        count: { $sum: 1 }
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      bloodGroupStats: stats,
      organStats: organStats,
      urgencyStats: urgencyStats
    }
  });
});