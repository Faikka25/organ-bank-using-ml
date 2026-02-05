const express = require('express');
const cors = require('cors');
const axios = require('axios');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 5000;

// Database Connection with better timeout settings
mongoose.connect('mongodb://localhost:27017/organbank', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 5000, // 5 seconds
  socketTimeoutMS: 10000, // 10 seconds
})
.then(() => {
  console.log('✅ MongoDB Connected Successfully');
  console.log('📍 Database: organbank');
})
.catch(err => {
  console.error('❌ MongoDB Connection Error:', err.message);
  console.log('💡 Using in-memory storage for development');
  console.log('💡 To use MongoDB:');
  console.log('   1. Install MongoDB from https://www.mongodb.com/try/download/community');
  console.log('   2. Open PowerShell as Administrator');
  console.log('   3. Run: mongod');
});

// MongoDB connection event handlers
mongoose.connection.on('connected', () => {
  console.log('✅ MongoDB connected successfully');
});

mongoose.connection.on('error', (err) => {
  console.error('❌ MongoDB connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  console.log('⚠️ MongoDB disconnected');
});

// Import models
const Donor = require('./models/Donor');
const Recipient = require('./models/Recipient'); 
const User = require('./models/User');
const Hospital = require('./models/Hospital');
const Transplant = require('./models/Transplant');
const Doctor = require('./models/Doctor');

// Organ Inventory Model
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
  quantity: { type: Number, default: 0 },
  available: { type: Number, default: 0 },
  reserved: { type: Number, default: 0 },
  lastUpdated: { type: Date, default: Date.now }
});

const OrganInventory = mongoose.model('OrganInventory', OrganInventorySchema);

// Patient Prognosis Model
const PatientPrognosisSchema = new mongoose.Schema({
  recipientId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Recipient', 
    required: true 
  },
  organType: { 
    type: String, 
    required: true,
    enum: ['Kidney', 'Liver', 'Heart', 'Lung', 'Pancreas']
  },
  predictionDate: { type: Date, default: Date.now },
  survivalProbability: { 
    type: Number, 
    required: true,
    min: 0,
    max: 100
  },
  recoveryTime: { type: String, required: true },
  riskFactors: { type: String, required: true },
  recommendations: { type: String, required: true },
  successRate: {
    type: Number,
    default: 85,
    min: 0,
    max: 100
  }
});

const PatientPrognosis = mongoose.model('PatientPrognosis', PatientPrognosisSchema);

// Notification Model
const NotificationSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User'
  },
  recipientId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Recipient'
  },
  donorId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Donor'
  },
  message: { type: String, required: true },
  type: { 
    type: String, 
    default: 'donor_match',
    enum: ['donor_match', 'recipient_match', 'transplant_scheduled', 'transplant_completed', 'general']
  },
  isRead: { type: Boolean, default: false },
  transplantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transplant'
  }
}, {
  timestamps: true
});

const Notification = mongoose.model('Notification', NotificationSchema);

console.log('✅ All 9 models imported successfully');

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Database status endpoint
app.get('/api/db-status', (req, res) => {
  const dbStatus = isMongoConnected() ? 'connected' : 'disconnected';
  res.json({
    success: true,
    database: dbStatus,
    storage: isMongoConnected() ? 'MongoDB' : 'In-Memory',
    timestamp: new Date().toISOString()
  });
});

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads', 'medical-reports');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve static files from uploads directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'medical-report-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

// In-memory storage as fallback
let memoryStorage = {
  donors: [],
  recipients: [],
  users: [],
  transplants: [],
  organInventory: [],
  prognosis: [],
  notifications: [],
  nextDonorId: 1,
  nextRecipientId: 1,
  nextInventoryId: 1,
  nextNotificationId: 1
};

// Blood type compatibility matrix
const BLOOD_COMPATIBILITY = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+']
};

// Organ-specific weight factors for ML scoring
const ORGAN_WEIGHTS = {
  'Kidney': { age: 0.3, blood: 0.4, urgency: 0.2, distance: 0.1 },
  'Liver': { age: 0.25, blood: 0.35, urgency: 0.3, distance: 0.1 },
  'Heart': { age: 0.35, blood: 0.3, urgency: 0.25, distance: 0.1 },
  'Lung': { age: 0.3, blood: 0.3, urgency: 0.3, distance: 0.1 },
  'Pancreas': { age: 0.25, blood: 0.35, urgency: 0.25, distance: 0.15 }
};

// Calculate blood compatibility score
const calculateBloodCompatibilityScore = (donorBlood, recipientBlood) => {
  const compatible = BLOOD_COMPATIBILITY[donorBlood] || [];
  if (!compatible.includes(recipientBlood)) return 0;
  return donorBlood === recipientBlood ? 100 : 85; // Perfect match vs compatible
};

// Calculate age compatibility score
const calculateAgeCompatibility = (donorAge, recipientAge, organType) => {
  const ageDiff = Math.abs(donorAge - recipientAge);
  let score = 100;
  
  if (ageDiff <= 10) score = 100;
  else if (ageDiff <= 20) score = 85;
  else if (ageDiff <= 30) score = 70;
  else score = 50;
  
  // Adjust for critical organs
  if (['Heart', 'Lung'].includes(organType)) {
    if (donorAge > 60 || recipientAge > 65) score *= 0.8;
  }
  
  return Math.round(score);
};

// Calculate urgency score
const calculateUrgencyScore = (urgencyLevel) => {
  const urgencyMap = {
    'Critical': 100,
    'High': 80,
    'Medium': 60,
    'Low': 40
  };
  return urgencyMap[urgencyLevel] || 60;
};

// Calculate distance score (placeholder - can be enhanced with real location data)
const calculateDistanceScore = () => {
  return 75; // Default score
};

// ML-based compatibility scoring
const calculateCompatibilityScore = (donor, recipient) => {
  const organType = donor.organType || 'Kidney';
  const weights = ORGAN_WEIGHTS[organType] || ORGAN_WEIGHTS['Kidney'];
  
  // Calculate individual scores
  const bloodScore = calculateBloodCompatibilityScore(donor.bloodGroup, recipient.bloodGroup);
  const ageScore = calculateAgeCompatibility(donor.age || 30, recipient.age || 40, organType);
  const urgencyScore = calculateUrgencyScore(recipient.urgencyLevel || 'Medium');
  const distanceScore = calculateDistanceScore();
  
  // Weighted average
  const overallScore = (
    bloodScore * weights.blood +
    ageScore * weights.age +
    urgencyScore * weights.urgency +
    distanceScore * weights.distance
  );
  
  return {
    overallScore: Math.round(overallScore * 100) / 100,
    bloodCompatibility: bloodScore,
    ageCompatibility: ageScore,
    urgencyScore: urgencyScore,
    distanceScore: distanceScore,
    recommendation: getRecommendation(overallScore, bloodScore)
  };
};

// Get recommendation based on score
const getRecommendation = (overallScore, bloodScore) => {
  if (bloodScore === 0) return "Blood type incompatible - Not recommended";
  if (overallScore >= 90) return "Excellent match - Highly recommended";
  if (overallScore >= 75) return "Good match - Recommended";
  if (overallScore >= 60) return "Fair match - Consider with caution";
  return "Poor match - Not recommended";
};

// Check if MongoDB is connected
const isMongoConnected = () => {
  return mongoose.connection.readyState === 1;
};

// Check if donor and recipient match
const checkDonorRecipientMatch = (donor, recipient) => {
  const compatibility = calculateCompatibilityScore(donor, recipient);
  return compatibility.bloodCompatibility > 0 && compatibility.overallScore >= 60;
};

// Helper function to create notification for recipients
const createNotification = async (recipientId, donorId, donorData) => {
  const message = `A matching donor has been registered! Organ: ${donorData.organType}, Blood Group: ${donorData.bloodGroup}, Location: ${donorData.location}`;
  
  try {
    if (isMongoConnected()) {
      const notification = new Notification({
        recipientId,
        donorId,
        message,
        type: 'donor_match'
      });
      await notification.save();
      console.log(`✅ Notification created for recipient ${recipientId}`);
    } else {
      // Use in-memory storage
      const newNotification = {
        _id: (memoryStorage.nextNotificationId++).toString(),
        recipientId,
        donorId,
        message,
        type: 'donor_match',
        isRead: false,
        createdAt: new Date()
      };
      memoryStorage.notifications.push(newNotification);
      console.log(`✅ Notification created in memory for recipient ${recipientId}`);
    }
  } catch (error) {
    console.error('Error creating notification:', error);
  }
};

// Helper function to create notification for donors
const createDonorNotification = async (donorId, recipientId, recipientData) => {
  const message = `A matching recipient is waiting! Organ Needed: ${recipientData.requiredOrgan}, Blood Group: ${recipientData.bloodGroup}, Urgency: ${recipientData.urgencyLevel}`;
  
  try {
    if (isMongoConnected()) {
      const notification = new Notification({
        donorId,
        recipientId,
        message,
        type: 'recipient_match'
      });
      await notification.save();
      console.log(`✅ Notification created for donor ${donorId}`);
    } else {
      // Use in-memory storage
      const newNotification = {
        _id: (memoryStorage.nextNotificationId++).toString(),
        donorId,
        recipientId,
        message,
        type: 'recipient_match',
        isRead: false,
        createdAt: new Date()
      };
      memoryStorage.notifications.push(newNotification);
      console.log(`✅ Notification created in memory for donor ${donorId}`);
    }
  } catch (error) {
    console.error('Error creating donor notification:', error);
  }
};

// Helper function to create transplant completion notification for donors
const createTransplantCompletionNotification = async (donorUserId, recipientName, organType, transplantId) => {
  const message = `Your organ donation has been successfully completed! Your ${organType} was transplanted to ${recipientName}. Thank you for your life-saving contribution!`;
  
  try {
    if (isMongoConnected()) {
      const notification = new Notification({
        userId: donorUserId,
        message,
        type: 'transplant_completed',
        transplantId
      });
      await notification.save();
      console.log(`✅ Transplant completion notification created for donor user ${donorUserId}`);
    } else {
      // Use in-memory storage
      const newNotification = {
        _id: (memoryStorage.nextNotificationId++).toString(),
        userId: donorUserId,
        message,
        type: 'transplant_completed',
        transplantId,
        isRead: false,
        createdAt: new Date()
      };
      memoryStorage.notifications.push(newNotification);
      console.log(`✅ Transplant completion notification created in memory for donor user ${donorUserId}`);
    }
  } catch (error) {
    console.error('Error creating transplant completion notification:', error);
  }
};

// Helper functions for inventory management
const updateInventoryOnTransplant = async (organType, bloodType) => {
  try {
    const inventory = await OrganInventory.findOne({ organType, bloodType });
    if (inventory && inventory.available > 0) {
      inventory.available -= 1;
      inventory.reserved += 1;
      await inventory.save();
      console.log(`✅ Updated inventory: ${organType} ${bloodType}`);
    }
  } catch (error) {
    console.error('Error updating inventory:', error);
  }
};

const updateInventoryOnTransplantMemory = (organType, bloodType) => {
  const inventory = memoryStorage.organInventory.find(
    item => item.organType === organType && item.bloodType === bloodType
  );
  if (inventory && inventory.available > 0) {
    inventory.available -= 1;
    inventory.reserved += 1;
    console.log(`✅ Updated inventory (memory): ${organType} ${bloodType}`);
  }
};

// Initialize demo accounts
const initializeDemoAccounts = async () => {
  try {
    const bcrypt = require('bcryptjs');
    
    if (isMongoConnected()) {
      // Check if demo accounts exist and have valid passwords
      const adminUser = await User.findOne({ email: 'admin@organbank.com' }).select('+password');
      const doctorUser = await User.findOne({ email: 'doctor@organbank.com' }).select('+password');
      
      // Delete invalid demo accounts (without passwords)
      if (adminUser && !adminUser.password) {
        await User.deleteOne({ email: 'admin@organbank.com' });
        console.log('🗑️ Deleted invalid admin account');
      }
      if (doctorUser && !doctorUser.password) {
        await User.deleteOne({ email: 'doctor@organbank.com' });
        console.log('🗑️ Deleted invalid doctor account');
      }
      
      // Create demo accounts if they don't exist
      if (!adminUser || !adminUser.password) {
        console.log('📝 Creating admin demo account...');
        const adminPassword = await bcrypt.hash('admin123', 10);
        await User.create({
          name: 'Admin User',
          email: 'admin@organbank.com',
          password: adminPassword,
          role: 'admin',
          phone: '1234567890'
        });
        console.log('✅ Admin account created: admin@organbank.com / admin123');
      }
      
      if (!doctorUser || !doctorUser.password) {
        console.log('📝 Creating doctor demo account...');
        const doctorPassword = await bcrypt.hash('doctor123', 10);
        await User.create({
          name: 'Dr. Smith',
          email: 'doctor@organbank.com',
          password: doctorPassword,
          role: 'doctor',
          phone: '9876543210'
        });
        console.log('✅ Doctor account created: doctor@organbank.com / doctor123');
      }
    } else {
      // Create demo users in memory if they don't exist
      if (memoryStorage.users.length === 0) {
        console.log('📝 Creating demo accounts in memory...');
        
        const adminPassword = await bcrypt.hash('admin123', 10);
        memoryStorage.users.push({
          _id: '1',
          name: 'Admin User',
          email: 'admin@organbank.com',
          password: adminPassword,
          role: 'admin',
          phone: '1234567890',
          createdAt: new Date()
        });
        
        const doctorPassword = await bcrypt.hash('doctor123', 10);
        memoryStorage.users.push({
          _id: '2',
          name: 'Dr. Smith',
          email: 'doctor@organbank.com',
          password: doctorPassword,
          role: 'doctor',
          phone: '9876543210',
          createdAt: new Date()
        });
        
        console.log('✅ Demo accounts created (in-memory):');
        console.log('   Admin: admin@organbank.com / admin123');
        console.log('   Doctor: doctor@organbank.com / doctor123');
      }
    }
  } catch (error) {
    console.error('Error initializing demo accounts:', error);
  }
};

// Initialize organ inventory
const initializeOrganInventory = async () => {
  try {
    if (isMongoConnected()) {
      const inventoryCount = await OrganInventory.countDocuments();
      if (inventoryCount === 0) {
        console.log('📦 Initializing organ inventory...');
        const organs = ['Kidney', 'Liver', 'Heart', 'Lung', 'Pancreas'];
        const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
        
        for (const organ of organs) {
          for (const bloodType of bloodTypes) {
            await OrganInventory.create({
              organType: organ,
              bloodType: bloodType,
              quantity: 0,
              available: 0,
              reserved: 0
            });
          }
        }
        console.log('✅ Organ inventory initialized');
      }
    } else {
      // Initialize in-memory inventory
      if (memoryStorage.organInventory.length === 0) {
        const organs = ['Kidney', 'Liver', 'Heart', 'Lung', 'Pancreas'];
        const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
        
        organs.forEach(organ => {
          bloodTypes.forEach(bloodType => {
            memoryStorage.organInventory.push({
              _id: (memoryStorage.nextInventoryId++).toString(),
              organType: organ,
              bloodType: bloodType,
              quantity: 0,
              available: 0,
              reserved: 0,
              lastUpdated: new Date()
            });
          });
        });
        console.log('✅ Organ inventory initialized (memory)');
      }
    }
  } catch (error) {
    console.error('Error initializing organ inventory:', error);
  }
};

// ==================== DONOR ROUTES ====================

app.get('/api/donors', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const donors = await Donor.find({}).sort({ createdAt: -1 });
      return res.json({ 
        success: true, 
        count: donors.length,
        data: donors,
        source: 'mongodb'
      });
    } else {
      return res.json({ 
        success: true, 
        count: memoryStorage.donors.length,
        data: memoryStorage.donors,
        source: 'memory'
      });
    }
  } catch (error) {
    console.error('Error fetching donors:', error.message);
    res.json({ 
      success: true, 
      count: memoryStorage.donors.length,
      data: memoryStorage.donors,
      source: 'memory'
    });
  }
});

app.post('/api/donors', async (req, res) => {
  try {
    const donorData = { ...req.body };
    
    if (isMongoConnected()) {
      const donor = new Donor(donorData);
      await donor.save();
      
      // Update organ inventory - increment available count
      if (donor.organType && donor.bloodGroup) {
        const inventory = await OrganInventory.findOne({ 
          organType: donor.organType, 
          bloodType: donor.bloodGroup 
        });
        
        if (inventory) {
          inventory.quantity += 1;
          inventory.available += 1;
          inventory.lastUpdated = new Date();
          await inventory.save();
          console.log(`✅ Organ inventory updated: ${donor.organType} (${donor.bloodGroup}) +1`);
        } else {
          // Create new inventory entry if it doesn't exist
          await OrganInventory.create({
            organType: donor.organType,
            bloodType: donor.bloodGroup,
            quantity: 1,
            available: 1,
            reserved: 0
          });
          console.log(`✅ New organ inventory created: ${donor.organType} (${donor.bloodGroup})`);
        }
      }
      
      // Check for matching recipients and create notifications
      const recipients = await Recipient.find({ 
        requiredOrgan: donor.organType,
        status: 'Waiting'
      });
      
      for (const recipient of recipients) {
        if (checkDonorRecipientMatch(donor, recipient)) {
          await createNotification(recipient._id, donor._id, donor);
        }
      }
      
      return res.json({ 
        success: true, 
        message: 'Donor registered successfully and inventory updated',
        data: donor,
        source: 'mongodb'
      });
    } else {
      // Use in-memory storage
      const newDonor = {
        _id: (memoryStorage.nextDonorId++).toString(),
        ...donorData,
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'Available'
      };
      memoryStorage.donors.push(newDonor);
      
      // Check for matching recipients in memory
      const recipients = memoryStorage.recipients.filter(
        r => r.requiredOrgan === newDonor.organType && r.status === 'Waiting'
      );
      
      for (const recipient of recipients) {
        if (checkDonorRecipientMatch(newDonor, recipient)) {
          await createNotification(recipient._id, newDonor._id, newDonor);
        }
      }
      
      return res.json({ 
        success: true, 
        message: 'Donor registered in memory',
        data: newDonor,
        source: 'memory'
      });
    }
  } catch (error) {
    console.error('Error adding donor:', error.message);
    // Fallback to in-memory storage
    const newDonor = {
      _id: (memoryStorage.nextDonorId++).toString(),
      ...req.body,
      createdAt: new Date(),
      updatedAt: new Date(),
      status: 'Available'
    };
    memoryStorage.donors.push(newDonor);
    
    res.json({ 
      success: true, 
      message: 'Donor added to in-memory storage',
      data: newDonor,
      source: 'memory'
    });
  }
});

app.put('/api/donors/:id', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const donor = await Donor.findByIdAndUpdate(
        req.params.id,
        req.body,
        { new: true, runValidators: true }
      );
      
      if (!donor) {
        return res.status(404).json({
          success: false,
          error: 'Donor not found'
        });
      }
      
      return res.json({ 
        success: true, 
        message: 'Donor updated successfully',
        data: donor 
      });
    } else {
      const index = memoryStorage.donors.findIndex(d => d._id === req.params.id);
      if (index === -1) {
        return res.status(404).json({
          success: false,
          error: 'Donor not found'
        });
      }
      
      memoryStorage.donors[index] = {
        ...memoryStorage.donors[index],
        ...req.body,
        updatedAt: new Date()
      };
      
      return res.json({ 
        success: true, 
        message: 'Donor updated in memory',
        data: memoryStorage.donors[index]
      });
    }
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

app.delete('/api/donors/:id', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const donor = await Donor.findByIdAndDelete(req.params.id);
      
      if (!donor) {
        return res.status(404).json({
          success: false,
          error: 'Donor not found'
        });
      }
      
      return res.json({ 
        success: true, 
        message: 'Donor deleted successfully',
        data: {} 
      });
    } else {
      const index = memoryStorage.donors.findIndex(d => d._id === req.params.id);
      if (index === -1) {
        return res.status(404).json({
          success: false,
          error: 'Donor not found'
        });
      }
      
      memoryStorage.donors.splice(index, 1);
      
      return res.json({ 
        success: true, 
        message: 'Donor deleted from memory',
        data: {}
      });
    }
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// ==================== RECIPIENT ROUTES ====================

app.get('/api/recipients', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const recipients = await Recipient.find({}).sort({ createdAt: -1 });
      return res.json({ 
        success: true, 
        count: recipients.length,
        data: recipients,
        source: 'mongodb'
      });
    } else {
      return res.json({ 
        success: true, 
        count: memoryStorage.recipients.length,
        data: memoryStorage.recipients,
        source: 'memory'
      });
    }
  } catch (error) {
    console.error('Error fetching recipients:', error.message);
    res.json({ 
      success: true, 
      count: memoryStorage.recipients.length,
      data: memoryStorage.recipients,
      source: 'memory'
    });
  }
});

app.post('/api/recipients', async (req, res) => {
  try {
    const recipientData = { ...req.body };
    
    let savedRecipient;
    
    if (isMongoConnected()) {
      const recipient = new Recipient(recipientData);
      await recipient.save();
      savedRecipient = recipient;
      
      // Check for matching donors and create notifications
      const donors = await Donor.find({ 
        organType: recipient.requiredOrgan,
        status: 'Available'
      });
      
      for (const donor of donors) {
        if (checkDonorRecipientMatch(donor, recipient)) {
          await createDonorNotification(donor._id, recipient._id, recipient);
        }
      }
      
      return res.json({ 
        success: true, 
        message: 'Recipient registered successfully',
        data: recipient,
        source: 'mongodb'
      });
    } else {
      // Use in-memory storage
      const newRecipient = {
        _id: (memoryStorage.nextRecipientId++).toString(),
        ...recipientData,
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'Waiting'
      };
      memoryStorage.recipients.push(newRecipient);
      savedRecipient = newRecipient;
      
      // Check for matching donors in memory
      const donors = memoryStorage.donors.filter(
        d => d.organType === newRecipient.requiredOrgan && d.status === 'Available'
      );
      
      for (const donor of donors) {
        if (checkDonorRecipientMatch(donor, newRecipient)) {
          await createDonorNotification(donor._id, newRecipient._id, newRecipient);
        }
      }
      
      return res.json({ 
        success: true, 
        message: 'Recipient registered in memory',
        data: newRecipient,
        source: 'memory'
      });
    }
  } catch (error) {
    console.error('Error adding recipient:', error.message);
    // Fallback to in-memory storage
    const newRecipient = {
      _id: (memoryStorage.nextRecipientId++).toString(),
      ...req.body,
      createdAt: new Date(),
      updatedAt: new Date(),
      status: 'Waiting'
    };
    memoryStorage.recipients.push(newRecipient);
    
    // Check for matching donors in memory
    const donors = memoryStorage.donors.filter(
      d => d.organType === newRecipient.requiredOrgan && d.status === 'Available'
    );
    
    for (const donor of donors) {
      if (checkDonorRecipientMatch(donor, newRecipient)) {
        await createDonorNotification(donor._id, newRecipient._id, newRecipient);
      }
    }
    
    res.json({ 
      success: true, 
      message: 'Recipient added to in-memory storage',
      data: newRecipient,
      source: 'memory'
    });
  }
});

app.put('/api/recipients/:id', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const recipient = await Recipient.findByIdAndUpdate(
        req.params.id,
        req.body,
        { new: true, runValidators: true }
      );
      
      if (!recipient) {
        return res.status(404).json({
          success: false,
          error: 'Recipient not found'
        });
      }
      
      return res.json({ 
        success: true, 
        message: 'Recipient updated successfully',
        data: recipient 
      });
    } else {
      const index = memoryStorage.recipients.findIndex(r => r._id === req.params.id);
      if (index === -1) {
        return res.status(404).json({
          success: false,
          error: 'Recipient not found'
        });
      }
      
      memoryStorage.recipients[index] = {
        ...memoryStorage.recipients[index],
        ...req.body,
        updatedAt: new Date()
      };
      
      return res.json({ 
        success: true, 
        message: 'Recipient updated in memory',
        data: memoryStorage.recipients[index]
      });
    }
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

app.delete('/api/recipients/:id', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const recipient = await Recipient.findByIdAndDelete(req.params.id);
      
      if (!recipient) {
        return res.status(404).json({
          success: false,
          error: 'Recipient not found'
        });
      }
      
      return res.json({ 
        success: true, 
        message: 'Recipient deleted successfully',
        data: {} 
      });
    } else {
      const index = memoryStorage.recipients.findIndex(r => r._id === req.params.id);
      if (index === -1) {
        return res.status(404).json({
          success: false,
          error: 'Recipient not found'
        });
      }
      
      memoryStorage.recipients.splice(index, 1);
      
      return res.json({ 
        success: true, 
        message: 'Recipient deleted from memory',
        data: {}
      });
    }
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// ==================== ORGAN INVENTORY ROUTES ====================

app.get('/api/organ-inventory', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const inventory = await OrganInventory.find({}).sort({ organType: 1, bloodType: 1 });
      return res.json({ 
        success: true, 
        count: inventory.length,
        data: inventory,
        source: 'mongodb'
      });
    } else {
      // Use in-memory storage
      return res.json({ 
        success: true, 
        count: memoryStorage.organInventory.length,
        data: memoryStorage.organInventory,
        source: 'memory'
      });
    }
  } catch (error) {
    console.error('Error fetching organ inventory:', error.message);
    res.json({ 
      success: true, 
      count: memoryStorage.organInventory.length,
      data: memoryStorage.organInventory,
      source: 'memory'
    });
  }
});

app.put('/api/organ-inventory/:id', async (req, res) => {
  try {
    const { quantity, available, reserved } = req.body;
    
    if (isMongoConnected()) {
      const inventory = await OrganInventory.findByIdAndUpdate(
        req.params.id,
        { 
          quantity, 
          available, 
          reserved, 
          lastUpdated: new Date() 
        },
        { new: true }
      );

      if (!inventory) {
        return res.status(404).json({
          success: false,
          error: 'Inventory item not found'
        });
      }

      return res.json({ 
        success: true, 
        message: 'Inventory updated successfully',
        data: inventory 
      });
    } else {
      // Use in-memory storage
      const index = memoryStorage.organInventory.findIndex(item => item._id === req.params.id);
      if (index === -1) {
        return res.status(404).json({
          success: false,
          error: 'Inventory item not found'
        });
      }
      
      memoryStorage.organInventory[index] = {
        ...memoryStorage.organInventory[index],
        quantity,
        available,
        reserved,
        lastUpdated: new Date()
      };

      return res.json({ 
        success: true, 
        message: 'Inventory updated in memory',
        data: memoryStorage.organInventory[index]
      });
    }
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

app.post('/api/organ-inventory', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const inventoryItem = new OrganInventory(req.body);
      await inventoryItem.save();

      return res.json({
        success: true,
        message: 'Organ inventory item added successfully',
        data: inventoryItem
      });
    } else {
      // Use in-memory storage
      const newInventoryItem = {
        _id: (memoryStorage.nextInventoryId++).toString(),
        ...req.body,
        lastUpdated: new Date()
      };
      memoryStorage.organInventory.push(newInventoryItem);

      return res.json({
        success: true,
        message: 'Organ inventory item added to in-memory storage',
        data: newInventoryItem,
        source: 'memory'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== PATIENT PROGNOSIS ROUTES ====================

app.get('/api/prognosis', async (req, res) => {
  try {
    const prognosis = await PatientPrognosis.find({})
      .populate('recipientId', 'name age bloodGroup requiredOrgan medicalHistory urgencyLevel')
      .sort({ predictionDate: -1 });

    res.json({
      success: true,
      count: prognosis.length,
      data: prognosis
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.get('/api/prognosis/:recipientId', async (req, res) => {
  try {
    const prognosis = await PatientPrognosis.find({ 
      recipientId: req.params.recipientId 
    })
    .populate('recipientId', 'name age bloodGroup requiredOrgan medicalHistory urgencyLevel')
    .sort({ predictionDate: -1 });

    res.json({ 
      success: true, 
      count: prognosis.length,
      data: prognosis 
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

app.post('/api/prognosis/generate', async (req, res) => {
  try {
    const { recipientId, organType, successRate } = req.body;

    const prognosis = await generatePrognosis(recipientId, organType, successRate);

    res.json({
      success: true,
      message: 'Prognosis generated successfully',
      data: prognosis
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== TRANSPLANT RECORDS ROUTES ====================

app.get('/api/transplant-records', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const transplants = await Transplant.find({})
        .populate('donor', 'name age bloodGroup organType')
        .populate('recipient', 'name age bloodGroup requiredOrgan')
        .sort({ transplantDate: -1 });
      
      return res.json({
        success: true,
        count: transplants.length,
        data: transplants,
        source: 'mongodb'
      });
    } else {
      // Use in-memory storage
      return res.json({
        success: true,
        count: memoryStorage.transplants.length,
        data: memoryStorage.transplants,
        source: 'memory'
      });
    }
  } catch (error) {
    console.error('Error fetching transplant records:', error);
    res.json({
      success: false,
      error: error.message
    });
  }
});

app.post('/api/transplant-records', async (req, res) => {
  try {
    const recordData = { ...req.body };
    
    if (isMongoConnected()) {
      const transplant = new Transplant(recordData);
      await transplant.save();
      
      // Update organ inventory
      if (recordData.organType && recordData.donorBloodType) {
        await updateInventoryOnTransplant(recordData.organType, recordData.donorBloodType);
      }
      
      // Update donor status to "Transplanted" and get donor info
      let donorUserId = null;
      if (recordData.donorId) {
        const donor = await Donor.findByIdAndUpdate(
          recordData.donorId, 
          { status: 'Transplanted' },
          { new: true }
        );
        console.log(`✅ Updated donor ${recordData.donorId} status to Transplanted`);
        
        // Find the user associated with this donor
        if (donor && donor.email) {
          const donorUser = await User.findOne({ email: donor.email });
          if (donorUser) {
            donorUserId = donorUser._id;
          }
        }
      }
      
      // Update recipient status to "Transplanted" and get recipient info
      let recipientName = 'a patient';
      if (recordData.recipientId) {
        const recipient = await Recipient.findByIdAndUpdate(
          recordData.recipientId, 
          { status: 'Transplanted' },
          { new: true }
        );
        if (recipient) {
          recipientName = recipient.name;
        }
        console.log(`✅ Updated recipient ${recordData.recipientId} status to Transplanted`);
      }
      
      // Create transplant completion notification for donor
      if (donorUserId && recordData.organType) {
        await createTransplantCompletionNotification(
          donorUserId,
          recipientName,
          recordData.organType,
          transplant._id
        );
      }
      
      return res.json({
        success: true,
        message: 'Transplant record added successfully and statuses updated',
        data: transplant,
        source: 'mongodb'
      });
    } else {
      // Use in-memory storage
      const newRecord = {
        _id: Date.now().toString(),
        ...recordData,
        createdAt: new Date()
      };
      memoryStorage.transplants.push(newRecord);
      
      // Update organ inventory in memory
      if (recordData.organType && recordData.donorBloodType) {
        updateInventoryOnTransplantMemory(recordData.organType, recordData.donorBloodType);
      }
      
      // Update donor status in memory
      if (recordData.donorId) {
        const donor = memoryStorage.donors.find(d => d._id === recordData.donorId);
        if (donor) {
          donor.status = 'Transplanted';
          console.log(`✅ Updated donor ${recordData.donorId} status to Transplanted (memory)`);
        }
      }
      
      // Update recipient status in memory
      if (recordData.recipientId) {
        const recipient = memoryStorage.recipients.find(r => r._id === recordData.recipientId);
        if (recipient) {
          recipient.status = 'Transplanted';
          console.log(`✅ Updated recipient ${recordData.recipientId} status to Transplanted (memory)`);
        }
      }
      
      return res.json({
        success: true,
        message: 'Transplant record added to memory and statuses updated',
        data: newRecord,
        source: 'memory'
      });
    }
  } catch (error) {
    console.error('Error adding transplant record:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== NOTIFICATION ROUTES ====================

app.get('/api/notifications/:recipientId', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const notifications = await Notification.find({ recipientId: req.params.recipientId })
        .populate('donorId', 'name age bloodGroup organType location')
        .sort({ createdAt: -1 });
      
      return res.json({
        success: true,
        count: notifications.length,
        data: notifications
      });
    } else {
      // Use in-memory storage
      const notifications = memoryStorage.notifications.filter(
        n => n.recipientId === req.params.recipientId
      ).sort((a, b) => b.createdAt - a.createdAt);
      
      return res.json({
        success: true,
        count: notifications.length,
        data: notifications,
        source: 'memory'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.put('/api/notifications/:id/read', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const notification = await Notification.findByIdAndUpdate(
        req.params.id,
        { isRead: true },
        { new: true }
      );
      
      if (!notification) {
        return res.status(404).json({
          success: false,
          error: 'Notification not found'
        });
      }
      
      return res.json({
        success: true,
        data: notification
      });
    } else {
      // Use in-memory storage
      const notification = memoryStorage.notifications.find(n => n._id === req.params.id);
      
      if (!notification) {
        return res.status(404).json({
          success: false,
          error: 'Notification not found'
        });
      }
      
      notification.isRead = true;
      
      return res.json({
        success: true,
        data: notification,
        source: 'memory'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.get('/api/notifications/:recipientId/unread-count', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const count = await Notification.countDocuments({
        recipientId: req.params.recipientId,
        isRead: false
      });
      
      return res.json({
        success: true,
        count: count
      });
    } else {
      // Use in-memory storage
      const count = memoryStorage.notifications.filter(
        n => n.recipientId === req.params.recipientId && !n.isRead
      ).length;
      
      return res.json({
        success: true,
        count: count,
        source: 'memory'
      });
    }
  } catch (error) {
    console.error('Error fetching unread notification count:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ... (rest of the code remains the same)

app.get('/api/notifications/user/:userId', async (req, res) => {
  try {
    const userId = req.params.userId;
    
    if (isMongoConnected()) {
      // Check if user is a recipient
      const recipient = await Recipient.findOne({ userId: userId });
      
      if (recipient) {
        // Fetch notifications for this recipient
        const notifications = await Notification.find({ recipientId: recipient._id })
          .populate('donorId', 'name age bloodGroup organType location')
          .sort({ createdAt: -1 });
        
        return res.json({
          success: true,
          count: notifications.length,
          data: notifications,
          userType: 'recipient'
        });
      }
      
      // Check if user is a donor
      const donor = await Donor.findOne({ userId: userId });
      
      if (donor) {
        // Fetch notifications for this donor
        const notifications = await Notification.find({ donorId: donor._id })
          .populate('recipientId', 'name age bloodGroup requiredOrgan urgencyLevel')
          .sort({ createdAt: -1 });
        
        return res.json({
          success: true,
          count: notifications.length,
          data: notifications,
          userType: 'donor'
        });
      }
      
      // No recipient or donor found
      return res.json({
        success: true,
        count: 0,
        data: [],
        message: 'No recipient or donor profile found for this user'
      });
    } else {
      // Use in-memory storage
      // Find recipient by userId
      const recipient = memoryStorage.recipients.find(r => r.userId === userId);
      
      if (recipient) {
        const notifications = memoryStorage.notifications.filter(
          n => n.recipientId === recipient._id
        ).sort((a, b) => b.createdAt - a.createdAt);
        
        return res.json({
          success: true,
          count: notifications.length,
          data: notifications,
          source: 'memory',
          userType: 'recipient'
        });
      }
      
      // Find donor by userId
      const donor = memoryStorage.donors.find(d => d.userId === userId);
      
      if (donor) {
        const notifications = memoryStorage.notifications.filter(
          n => n.donorId === donor._id
        ).sort((a, b) => b.createdAt - a.createdAt);
        
        return res.json({
          success: true,
          count: notifications.length,
          data: notifications,
          source: 'memory',
          userType: 'donor'
        });
      }
      
      return res.json({
        success: true,
        count: 0,
        data: [],
        source: 'memory',
        message: 'No recipient or donor profile found for this user'
      });
    }
  } catch (error) {
    console.error('Error fetching user notifications:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// AI Prognosis Generation
const generatePrognosis = async (recipientId, organType, successRate = 85) => {
  try {
    const recipient = await Recipient.findById(recipientId);
    if (!recipient) {
      throw new Error('Recipient not found');
    }

    // Calculate prognosis factors
    const survivalProbability = calculateSurvivalProbability(recipient, successRate);
    const recoveryTime = calculateRecoveryTime(recipient, organType);
    const riskFactors = identifyRiskFactors(recipient);
    const recommendations = generateRecommendations(recipient, organType);

    const prognosis = new PatientPrognosis({
      recipientId,
      organType,
      survivalProbability,
      recoveryTime,
      riskFactors,
      recommendations,
      successRate
    });

    await prognosis.save();
    console.log(`✅ Prognosis generated for recipient ${recipientId}`);
    
    return prognosis;
  } catch (error) {
    console.error('❌ Error generating prognosis:', error);
    throw error;
  }
};

// AI Prediction Functions (keep the same as before)
const calculateSurvivalProbability = (recipient, successRate) => {
  let baseProbability = successRate || 80;
  
  // Adjust based on age
  if (recipient.age < 30) baseProbability += 10;
  else if (recipient.age > 60) baseProbability -= 15;
  else if (recipient.age > 50) baseProbability -= 5;
  
  // Adjust based on medical urgency
  const urgency = recipient.urgencyLevel || 'Medium';
  if (urgency === 'Critical') baseProbability -= 10;
  else if (urgency === 'High') baseProbability -= 5;
  else if (urgency === 'Low') baseProbability += 5;
  
  return Math.max(50, Math.min(95, Math.round(baseProbability)));
};

const calculateRecoveryTime = (recipient, organType) => {
  const organRecoveryTimes = {
    'Kidney': '3-6 months',
    'Liver': '6-12 months',
    'Heart': '9-12 months',
    'Lung': '12-18 months',
    'Pancreas': '6-9 months'
  };
  
  let baseTime = organRecoveryTimes[organType] || '6-12 months';
  
  // Adjust based on age
  if (recipient.age > 50) {
    const times = baseTime.split('-').map(t => parseInt(t) + 3);
    baseTime = times.join('-') + ' months';
  }
  
  return baseTime;
};

const identifyRiskFactors = (recipient) => {
  let factors = [];
  
  if (recipient.age > 60) factors.push('Advanced age');
  if (recipient.age > 70) factors.push('Very advanced age');
  
  const urgency = recipient.urgencyLevel || 'Medium';
  if (urgency === 'Critical') factors.push('Critical pre-transplant condition');
  else if (urgency === 'High') factors.push('High urgency status');
  
  if (recipient.medicalHistory) {
    const history = recipient.medicalHistory.toLowerCase();
    if (history.includes('diabetes')) factors.push('Diabetes');
    if (history.includes('heart') || history.includes('cardiac')) factors.push('Cardiac issues');
    if (history.includes('hypertension') || history.includes('blood pressure')) factors.push('Hypertension');
    if (history.includes('obesity') || history.includes('overweight')) factors.push('Weight issues');
    if (history.includes('smok') || history.includes('tobacco')) factors.push('Smoking history');
  }
  
  return factors.length > 0 ? factors.join(', ') : 'Low risk profile';
};

const generateRecommendations = (recipient, organType) => {
  let recommendations = [];
  
  // General recommendations
  recommendations.push('Regular follow-up appointments');
  recommendations.push('Strict medication adherence');
  recommendations.push('Healthy diet and lifestyle');
  
  // Age-based recommendations
  if (recipient.age > 50) recommendations.push('Enhanced physical therapy program');
  
  // Urgency-based recommendations
  const urgency = recipient.urgencyLevel || 'Medium';
  if (urgency === 'Critical') recommendations.push('Intensive care monitoring post-transplant');
  if (urgency === 'High') recommendations.push('Close vital signs monitoring');
  
  // Organ-specific recommendations
  if (organType === 'Kidney') {
    recommendations.push('Regular kidney function tests');
    recommendations.push('Fluid intake monitoring');
  }
  if (organType === 'Heart') {
    recommendations.push('Cardiac rehabilitation program');
    recommendations.push('Regular ECG and echocardiogram');
  }
  if (organType === 'Liver') {
    recommendations.push('Liver function monitoring');
    recommendations.push('Avoid alcohol completely');
  }
  if (organType === 'Lung') {
    recommendations.push('Pulmonary rehabilitation');
    recommendations.push('Smoking cessation if applicable');
  }
  if (organType === 'Pancreas') {
    recommendations.push('Blood sugar monitoring');
    recommendations.push('Diabetes management education');
  }
  
  return recommendations.join('; ');
};

// ==================== ML PREDICTION ENDPOINTS ====================

app.get('/api/ml/test', (req, res) => {
  res.json({
    success: true,
    message: 'ML service endpoints are ready!',
    database: isMongoConnected() ? 'connected' : 'in-memory'
  });
});

app.get('/api/ml/predict', (req, res) => {
  res.json({
    success: true,
    message: "Organ matching prediction endpoint",
    usage: {
      method: "POST",
      url: "/api/ml/predict", 
      body: {
        patient_data: {
          blood_type: "A+",
          age: 45,
          medical_urgency: "high"
        },
        donor_data: {
          blood_type: "A+", 
          age: 30,
          organ_type: "kidney"
        }
      }
    }
  });
});

app.post('/api/ml/predict', async (req, res) => {
  try {
    console.log('📊 Received prediction request:', req.body);
    
    const { patient_data, donor_data } = req.body;

    if (!patient_data || !donor_data) {
      return res.status(400).json({
        success: false,
        message: "Missing patient_data or donor_data"
      });
    }

    // Use internal ML-based prediction
    const donor = {
      organType: donor_data.organ_type || donor_data.organType,
      bloodGroup: donor_data.blood_type || donor_data.bloodGroup,
      age: donor_data.age || 30
    };
    
    const recipient = {
      requiredOrgan: patient_data.required_organ || donor.organType,
      bloodGroup: patient_data.blood_type || patient_data.bloodGroup,
      age: patient_data.age || 40,
      urgencyLevel: patient_data.medical_urgency || patient_data.urgencyLevel || 'Medium'
    };
    
    const compatibility = calculateCompatibilityScore(donor, recipient);

    res.json({
      success: true,
      message: "Organ compatibility prediction completed",
      compatibility: compatibility,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Prediction Error:', error.message);
    res.status(500).json({
      success: false,
      message: "Prediction failed",
      error: error.message
    });
  }
});

// Find all compatible donors for a recipient
app.post('/api/ml/find-matches', async (req, res) => {
  try {
    const { recipientId } = req.body;
    
    if (!recipientId) {
      return res.status(400).json({
        success: false,
        error: 'Recipient ID is required'
      });
    }
    
    // Get recipient data
    let recipient;
    if (isMongoConnected()) {
      recipient = await Recipient.findById(recipientId);
    } else {
      recipient = memoryStorage.recipients.find(r => r._id === recipientId);
    }
    
    if (!recipient) {
      return res.status(404).json({
        success: false,
        error: 'Recipient not found'
      });
    }
    
    // Get all available donors
    let donors;
    if (isMongoConnected()) {
      donors = await Donor.find({ status: 'Available', organType: recipient.requiredOrgan });
    } else {
      donors = memoryStorage.donors.filter(
        d => d.status === 'Available' && d.organType === recipient.requiredOrgan
      );
    }
    
    // Calculate compatibility for each donor
    const matches = donors
      .map(donor => {
        const compatibility = calculateCompatibilityScore(donor, recipient);
        return {
          donor: {
            id: donor._id,
            name: donor.name,
            age: donor.age,
            bloodGroup: donor.bloodGroup,
            organType: donor.organType,
            location: donor.location
          },
          compatibility
        };
      })
      .filter(match => match.compatibility.bloodCompatibility > 0) // Only compatible blood types
      .sort((a, b) => b.compatibility.overallScore - a.compatibility.overallScore); // Sort by score
    
    res.json({
      success: true,
      recipientName: recipient.name,
      requiredOrgan: recipient.requiredOrgan,
      totalMatches: matches.length,
      matches: matches,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error finding matches:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Check compatibility between specific donor and recipient
app.post('/api/ml/check-match', async (req, res) => {
  try {
    const { donorId, recipientId } = req.body;
    
    if (!donorId || !recipientId) {
      return res.status(400).json({
        success: false,
        error: 'Both donor ID and recipient ID are required'
      });
    }
    
    // Get donor and recipient data
    let donor, recipient;
    if (isMongoConnected()) {
      donor = await Donor.findById(donorId);
      recipient = await Recipient.findById(recipientId);
    } else {
      donor = memoryStorage.donors.find(d => d._id === donorId);
      recipient = memoryStorage.recipients.find(r => r._id === recipientId);
    }
    
    if (!donor) {
      return res.status(404).json({
        success: false,
        error: 'Donor not found'
      });
    }
    
    if (!recipient) {
      return res.status(404).json({
        success: false,
        error: 'Recipient not found'
      });
    }
    
    // Calculate compatibility
    const compatibility = calculateCompatibilityScore(donor, recipient);
    
    res.json({
      success: true,
      donor: {
        id: donor._id,
        name: donor.name,
        age: donor.age,
        bloodGroup: donor.bloodGroup,
        organType: donor.organType
      },
      recipient: {
        id: recipient._id,
        name: recipient.name,
        age: recipient.age,
        bloodGroup: recipient.bloodGroup,
        requiredOrgan: recipient.requiredOrgan,
        urgencyLevel: recipient.urgencyLevel
      },
      compatibility,
      isCompatible: compatibility.bloodCompatibility > 0,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error checking match:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== AUTHENTICATION ROUTES ====================

app.post('/api/auth/register', upload.single('medicalReport'), async (req, res) => {
  try {
    const { 
      name, email, password, role, 
      phone, hospital, licenseNumber,
      age, bloodGroup, requiredOrgan, urgencyLevel,
      organType, location 
    } = req.body;
    
    // Validation
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide name, email, and password'
      });
    }
    
    // Check if user already exists
    let existingUser;
    if (isMongoConnected()) {
      existingUser = await User.findOne({ email });
    } else {
      existingUser = memoryStorage.users.find(u => u.email === email);
    }
    
    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'User with this email already exists'
      });
    }
    
    // Create user data object (password will be hashed by User model's pre-save hook)
    const userData = {
      name,
      email,
      password,
      role: role || 'user',
      phone: phone || '0000000000'
    };
    
    // Add role-specific fields
    if (hospital) userData.hospital = hospital;
    if (licenseNumber) userData.licenseNumber = licenseNumber;
    if (age) userData.age = age;
    if (bloodGroup) userData.bloodGroup = bloodGroup;
    if (requiredOrgan) userData.requiredOrgan = requiredOrgan;
    if (urgencyLevel) userData.urgencyLevel = urgencyLevel;
    if (organType) userData.organType = organType;
    if (location) userData.location = location;
    
    // Create user
    if (isMongoConnected()) {
      const user = new User(userData);
      await user.save();
      
      // If user is a donor, create a Donor entry
      if (role === 'donor' && organType && bloodGroup) {
        const donorData = {
          name,
          age: age || 0,
          bloodGroup,
          organType,
          contact: phone || '0000000000',
          location: location || 'Not specified',
          status: 'Available',
          userId: user._id
        };
        
        const donor = new Donor(donorData);
        await donor.save();
        console.log('✅ Donor entry created for user:', name);
        
        // Update organ inventory
        const inventory = await OrganInventory.findOne({ 
          organType: organType, 
          bloodType: bloodGroup 
        });
        
        if (inventory) {
          inventory.quantity += 1;
          inventory.available += 1;
          inventory.lastUpdated = new Date();
          await inventory.save();
          console.log(`✅ Organ inventory updated: ${organType} (${bloodGroup}) +1`);
        } else {
          await OrganInventory.create({
            organType: organType,
            bloodType: bloodGroup,
            quantity: 1,
            available: 1,
            reserved: 0
          });
          console.log(`✅ New organ inventory created: ${organType} (${bloodGroup})`);
        }
      }
      
      // If user is a recipient, create a Recipient entry
      if (role === 'recipient' && requiredOrgan && bloodGroup) {
        const recipientData = {
          name,
          age: age || 0,
          bloodGroup,
          requiredOrgan,
          contact: phone || '0000000000',
          location: location || 'Not specified',
          urgencyLevel: urgencyLevel || 'Medium',
          status: 'Waiting',
          userId: user._id
        };
        
        const recipient = new Recipient(recipientData);
        await recipient.save();
        console.log('✅ Recipient entry created for user:', name);
        
        // Check for matching donors and create notifications
        const donors = await Donor.find({ 
          organType: requiredOrgan,
          status: 'Available'
        });
        
        for (const donor of donors) {
          if (checkDonorRecipientMatch(donor, recipient)) {
            await createNotification(recipient._id, donor._id, donor);
          }
        }
      }
      
      // Prepare user data with all fields
      const responseData = {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        hospital: user.hospital,
        licenseNumber: user.licenseNumber,
        age: user.age,
        bloodGroup: user.bloodGroup,
        requiredOrgan: user.requiredOrgan,
        urgencyLevel: user.urgencyLevel,
        organType: user.organType,
        location: user.location
      };
      
      return res.json({
        success: true,
        message: 'User registered successfully',
        data: responseData
      });
    } else {
      // Use in-memory storage
      const bcrypt = require('bcryptjs');
      const hashedPassword = await bcrypt.hash(password, 10);
      const newUser = {
        _id: Date.now().toString(),
        name,
        email,
        password: hashedPassword,
        role: role || 'user',
        createdAt: new Date()
      };
      memoryStorage.users.push(newUser);
      
      return res.json({
        success: true,
        message: 'User registered successfully (in-memory)',
        data: {
          id: newUser._id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role
        }
      });
    }
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      error: 'Registration failed: ' + error.message
    });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Validation
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide email and password'
      });
    }
    
    // Find user (explicitly select password field)
    let user;
    if (isMongoConnected()) {
      user = await User.findOne({ email }).select('+password');
    } else {
      user = memoryStorage.users.find(u => u.email === email);
    }
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }
    
    // Verify password
    const bcrypt = require('bcryptjs');
    const isPasswordValid = await bcrypt.compare(password, user.password);
    
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }
    
    // Generate JWT token
    const jwt = require('jsonwebtoken');
    const token = jwt.sign(
      { id: user._id, email: user.email, role: user.role },
      process.env.JWT_SECRET || 'organ-bank-secret-key-2024',
      { expiresIn: '24h' }
    );
    
    // Prepare user data with all fields
    const userData = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      token
    };
    
    // Add donor-specific fields if user is a donor
    if (user.role === 'donor') {
      userData.organType = user.organType;
      userData.bloodGroup = user.bloodGroup;
      userData.location = user.location;
      userData.age = user.age;
      userData.status = user.status || 'Available';
      userData.registrationDate = user.createdAt;
    }
    
    // Add recipient-specific fields if user is a recipient
    if (user.role === 'recipient') {
      userData.requiredOrgan = user.requiredOrgan;
      userData.bloodGroup = user.bloodGroup;
      userData.location = user.location;
      userData.age = user.age;
      userData.urgencyLevel = user.urgencyLevel;
      userData.status = user.status || 'Waiting';
      userData.registrationDate = user.createdAt;
    }
    
    // Add doctor-specific fields if user is a doctor
    if (user.role === 'doctor' || user.role === 'admin') {
      userData.hospital = user.hospital;
      userData.licenseNumber = user.licenseNumber;
    }
    
    res.json({
      success: true,
      message: 'Login successful',
      data: userData
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      error: 'Login failed: ' + error.message
    });
  }
});

app.get('/api/auth/verify', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No token provided'
      });
    }
    
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'organ-bank-secret-key-2024');
    
    res.json({
      success: true,
      data: decoded
    });
  } catch (error) {
    res.status(401).json({
      success: false,
      error: 'Invalid token'
    });
  }
});

// Initialize server
const startServer = async () => {
  // await initializeDemoAccounts(); // Disabled - using real user accounts only
  await initializeOrganInventory();
  
  app.listen(PORT, () => {
    console.log('='.repeat(60));
    console.log('');
    console.log('='.repeat(60));
    console.log(` Server: http://localhost:${PORT}`);
    console.log(`  Health: http://localhost:${PORT}/api/health`);
    console.log(`  DB Status: http://localhost:${PORT}/api/db-status`);
    console.log('\n ML ENDPOINTS:');
    console.log(`   • Test ML: http://localhost:${PORT}/api/ml/test`);
    console.log(`   • Single Match: POST http://localhost:${PORT}/api/ml/check-match`);
    console.log(`   • Find All Matches: POST http://localhost:${PORT}/api/ml/find-matches`);
    console.log(`   • Compatibility Score: POST http://localhost:${PORT}/api/ml/predict`);
    console.log(`\n Storage: ${isMongoConnected() ? 'MongoDB' : 'In-Memory (Fallback)'}`);
    console.log(` Features: Organ Inventory, Patient Prognosis, AI Predictions`);
    console.log('='.repeat(60));
    console.log(' To use MongoDB: Install and run "mongod" in PowerShell');
    console.log(' Current data will persist until server restart');
    console.log('='.repeat(60));
  });
};

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down server gracefully...');
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.close();
    console.log('✅ MongoDB connection closed');
  }
  console.log('✅ Server shut down successfully');
  process.exit(0);
});

startServer();