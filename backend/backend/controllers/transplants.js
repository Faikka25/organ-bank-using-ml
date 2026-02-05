const asyncHandler = require('../middleware/asyncHandler');
const ErrorResponse = require('../utils/errorResponse');
const Transplant = require('../models/Transplant');
const Donor = require('../models/Donor');
const Recipient = require('../models/Recipient');

// @desc    Get all transplants
// @route   GET /api/transplants
// @access  Private
// @desc    Get single transplant
// @route   GET /api/transplants/:id
// @access  Private
exports.getTransplant = asyncHandler(async (req, res, next) => {
  const transplant = await Transplant.findById(req.params.id)
    .populate('donor recipient surgeryDetails.hospital surgeryDetails.surgicalTeam');

  if (!transplant) {
    return next(
      new ErrorResponse(`Transplant not found with id of ${req.params.id}`, 404)
    );
  }

  res.status(200).json({
    success: true,
    data: transplant
  });
});

// @desc    Create new transplant
// @route   POST /api/transplants
// @access  Private
exports.createTransplant = asyncHandler(async (req, res, next) => {
  const transplant = await Transplant.create(req.body);

  res.status(201).json({
    success: true,
    data: transplant
  });
});

// @desc    Update transplant
// @route   PUT /api/transplants/:id
// @access  Private
exports.updateTransplant = asyncHandler(async (req, res, next) => {
  let transplant = await Transplant.findById(req.params.id);

  if (!transplant) {
    return next(
      new ErrorResponse(`Transplant not found with id of ${req.params.id}`, 404)
    );
  }

  transplant = await Transplant.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    data: transplant
  });
});

// @desc    Delete transplant
// @route   DELETE /api/transplants/:id
// @access  Private
exports.deleteTransplant = asyncHandler(async (req, res, next) => {
  const transplant = await Transplant.findById(req.params.id);

  if (!transplant) {
    return next(
      new ErrorResponse(`Transplant not found with id of ${req.params.id}`, 404)
    );
  }

  await transplant.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

// @desc    Find matches for a recipient
// @route   POST /api/transplants/matches/find
// @access  Private
exports.findMatches = asyncHandler(async (req, res, next) => {
  const { recipientId, organType } = req.body;

  const recipient = await Recipient.findById(recipientId);
  if (!recipient) {
    return next(new ErrorResponse('Recipient not found', 404));
  }

  // Find compatible donors
  const compatibleDonors = await Donor.find({
    'organsAvailable.organType': organType,
    'organsAvailable.isAvailable': true,
    status: 'active',
    bloodGroup: recipient.bloodGroup // Basic blood group compatibility
  }).populate('user hospital');

  // Enhanced matching algorithm
  const matches = compatibleDonors.map(donor => {
    const compatibilityScore = calculateCompatibility(recipient, donor);
    return {
      donor,
      recipient,
      compatibilityScore,
      matchResult: compatibilityScore > 70 ? 'Yes' : 'No',
      organType,
      urgencyLevel: recipient.urgencyLevel
    };
  }).filter(match => match.compatibilityScore > 50)
    .sort((a, b) => b.compatibilityScore - a.compatibilityScore);

  res.status(200).json({
    success: true,
    count: matches.length,
    data: matches
  });
});

// @desc    Get transplant statistics
// @route   GET /api/transplants/stats/transplants
// @access  Private/Admin
exports.getTransplantStats = asyncHandler(async (req, res, next) => {
  const outcomeStats = await Transplant.aggregate([
    {
      $group: {
        _id: '$outcome',
        count: { $sum: 1 },
        avgCompatibility: { $avg: '$compatibilityScore' }
      }
    }
  ]);

  const organStats = await Transplant.aggregate([
    {
      $group: {
        _id: '$organType',
        count: { $sum: 1 },
        successRate: {
          $avg: {
            $cond: [{ $eq: ['$outcome', 'Success'] }, 1, 0]
          }
        }
      }
    }
  ]);

  const monthlyStats = await Transplant.aggregate([
    {
      $group: {
        _id: {
          year: { $year: '$transplantDate' },
          month: { $month: '$transplantDate' }
        },
        count: { $sum: 1 },
        successCount: {
          $sum: {
            $cond: [{ $eq: ['$outcome', 'Success'] }, 1, 0]
          }
        }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1 } }
  ]);

  res.status(200).json({
    success: true,
    data: {
      outcomeStats,
      organStats,
      monthlyStats
    }
  });
});

// Enhanced compatibility calculation
const calculateCompatibility = (recipient, donor) => {
  let score = 0;
  
  // Blood group compatibility (40% weight)
  const bloodGroupScore = calculateBloodGroupCompatibility(recipient.bloodGroup, donor.bloodGroup);
  score += bloodGroupScore * 0.4;
  
  // HLA matching (40% weight)
  const hlaScore = calculateHLAMatch(recipient.hla, donor.hla);
  score += hlaScore * 0.4;
  
  // Age compatibility (10% weight)
  const ageScore = calculateAgeCompatibility(recipient.age, donor.age);
  score += ageScore * 0.1;
  
  // Urgency bonus (10% weight)
  const urgencyScore = calculateUrgencyScore(recipient.urgencyLevel);
  score += urgencyScore * 0.1;
  
  return Math.min(100, Math.round(score));
};

const calculateBloodGroupCompatibility = (recipientBG, donorBG) => {
  const compatibilityMatrix = {
    'O': { 'O': 100, 'A': 0, 'B': 0, 'AB': 0 },
    'A': { 'O': 100, 'A': 100, 'B': 0, 'AB': 0 },
    'B': { 'O': 100, 'A': 0, 'B': 100, 'AB': 0 },
    'AB': { 'O': 100, 'A': 100, 'B': 100, 'AB': 100 }
  };
  return compatibilityMatrix[recipientBG][donorBG] || 0;
};

const calculateHLAMatch = (recipientHLA, donorHLA) => {
  const matches = recipientHLA.filter(hla => donorHLA.includes(hla));
  return (matches.length / Math.max(recipientHLA.length, donorHLA.length)) * 100;
};

const calculateAgeCompatibility = (recipientAge, donorAge) => {
  const ageDiff = Math.abs(recipientAge - donorAge);
  return Math.max(0, 100 - ageDiff);
};

const calculateUrgencyScore = (urgencyLevel) => {
  const urgencyScores = {
    'Low': 10,
    'Medium': 30,
    'High': 60,
    'Critical': 100
  };
  return urgencyScores[urgencyLevel] || 0;
};