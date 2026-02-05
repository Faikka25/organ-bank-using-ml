const asyncHandler = require('../middleware/asyncHandler');
const ErrorResponse = require('../utils/errorResponse');
const Donor = require('../models/Donor');

// @desc    Get all donors
// @route   GET /api/donors
// @access  Private
exports.getDonors = asyncHandler(async (req, res, next) => {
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
  query = Donor.find(JSON.parse(queryStr)).populate('user hospital');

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
    query = query.sort('-createdAt');
  }

  // Pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 25;
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const total = await Donor.countDocuments();

  query = query.skip(startIndex).limit(limit);

  // Executing query
  const donors = await query;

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
    count: donors.length,
    pagination,
    data: donors
  });
});

// @desc    Get single donor
// @route   GET /api/donors/:id
// @access  Private
exports.getDonor = asyncHandler(async (req, res, next) => {
  const donor = await Donor.findById(req.params.id).populate('user hospital');

  if (!donor) {
    return next(
      new ErrorResponse(`Donor not found with id of ${req.params.id}`, 404)
    );
  }

  res.status(200).json({
    success: true,
    data: donor
  });
});

// @desc    Create new donor
// @route   POST /api/donors
// @access  Private
exports.createDonor = asyncHandler(async (req, res, next) => {
  // Add user to req.body
  req.body.user = req.user.id;

  const donor = await Donor.create(req.body);

  res.status(201).json({
    success: true,
    data: donor
  });
});

// @desc    Update donor
// @route   PUT /api/donors/:id
// @access  Private
exports.updateDonor = asyncHandler(async (req, res, next) => {
  let donor = await Donor.findById(req.params.id);

  if (!donor) {
    return next(
      new ErrorResponse(`Donor not found with id of ${req.params.id}`, 404)
    );
  }

  // Make sure user is donor owner or admin
  if (donor.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(
      new ErrorResponse(
        `User ${req.user.id} is not authorized to update this donor`,
        401
      )
    );
  }

  donor = await Donor.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    data: donor
  });
});

// @desc    Delete donor
// @route   DELETE /api/donors/:id
// @access  Private
exports.deleteDonor = asyncHandler(async (req, res, next) => {
  const donor = await Donor.findById(req.params.id);

  if (!donor) {
    return next(
      new ErrorResponse(`Donor not found with id of ${req.params.id}`, 404)
    );
  }

  // Make sure user is donor owner or admin
  if (donor.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(
      new ErrorResponse(
        `User ${req.user.id} is not authorized to delete this donor`,
        401
      )
    );
  }

  await donor.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

// @desc    Get donor statistics
// @route   GET /api/donors/stats/donors
// @access  Private/Admin
exports.getDonorStats = asyncHandler(async (req, res, next) => {
  const stats = await Donor.aggregate([
    {
      $group: {
        _id: '$bloodGroup',
        count: { $sum: 1 },
        avgAge: { $avg: '$age' }
      }
    }
  ]);

  const organStats = await Donor.aggregate([
    { $unwind: '$organsAvailable' },
    {
      $group: {
        _id: '$organsAvailable.organType',
        count: { $sum: 1 }
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      bloodGroupStats: stats,
      organStats: organStats
    }
  });
});