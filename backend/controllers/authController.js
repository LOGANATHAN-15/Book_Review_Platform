const jwt = require('jsonwebtoken');
const User = require('../models/User');
 const { asyncHandler } = require('../middleware/errorHandler');

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { 
      expiresIn: '7d',
      issuer: 'book-review-api',
      audience: 'book-review-app'
    }
  );
};

// Create user response object (without sensitive data)
const createUserResponse = (user) => {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    lastLogin: user.lastLogin
  };
};

// @desc    Register a new user
// @route   POST /api/auth/signup
// @access  Public
const signup = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'User with this email already exists'
    });
  }

  // Create new user
  const user = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    password
  });

  // Update last login
  await user.updateLastLogin();

  // Generate token
  const token = generateToken(user._id);

  // Send response
  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: {
      user: createUserResponse(user),
      token
    }
  });
});

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Find user by email with password
  const user = await User.findByEmailWithPassword(email.toLowerCase().trim());
  
  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password'
    });
  }

  // Check password
  const isPasswordValid = await user.comparePassword(password);
  
  if (!isPasswordValid) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password'
    });
  }

  // Update last login
  await user.updateLastLogin();

  // Generate token
  const token = generateToken(user._id);

  // Send response
  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: createUserResponse(user),
      token
    }
  });
});

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  res.status(200).json({
    success: true,
    data: {
      user: createUserResponse(user)
    }
  });
});

// @desc    Refresh token
// @route   POST /api/auth/refresh
// @access  Private
const refreshToken = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Generate new token
  const token = generateToken(user._id);

  res.status(200).json({
    success: true,
    message: 'Token refreshed successfully',
    data: {
      user: createUserResponse(user),
      token
    }
  });
});

// @desc    Logout user (client-side token removal)
// @route   POST /api/auth/logout
// @access  Private
const logout = asyncHandler(async (req, res) => {
  // In a JWT-based system, logout is primarily handled client-side
  // by removing the token from storage. This endpoint can be used
  // for logging purposes or token blacklisting if implemented.
  
  res.status(200).json({
    success: true,
    message: 'Logout successful'
  });
});

// @desc    Change password
// @route   PUT /api/auth/change-password
// @access  Private
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  
  // Get user with password
  const user = await User.findById(req.user._id).select('+password');
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Verify current password
  const isCurrentPasswordValid = await user.comparePassword(currentPassword);
  
  if (!isCurrentPasswordValid) {
    return res.status(400).json({
      success: false,
      message: 'Current password is incorrect'
    });
  }

  // Update password
  user.password = newPassword;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password changed successfully'
  });
});

// @desc    Forgot password (placeholder for future implementation)
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = asyncHandler(async (req, res) => {
  // This would typically involve sending a reset email
  // For now, return a placeholder response
  
  res.status(200).json({
    success: true,
    message: 'Password reset functionality not implemented yet'
  });
});

// @desc    Get user statistics
// @route   GET /api/auth/stats
// @access  Private
const getUserStats = asyncHandler(async (req, res) => {
  const Book = require('../models/Book');
  const Review = require('../models/Review');
  
  const userId = req.user._id;

  // Get user statistics
  const [booksCount, reviewsCount, totalLikes] = await Promise.all([
    Book.countDocuments({ addedBy: userId }),
    Review.countDocuments({ userId }),
    Review.aggregate([
      { $match: { userId } },
      { $group: { _id: null, totalLikes: { $sum: '$likesCount' } } }
    ])
  ]);

  const stats = {
    booksAdded: booksCount,
    reviewsWritten: reviewsCount,
    totalLikesReceived: totalLikes.length > 0 ? totalLikes[0].totalLikes : 0,
    memberSince: req.user.createdAt
  };

  res.status(200).json({
    success: true,
    data: { stats }
  });
});

module.exports = {
  signup,
  login,
  getMe,
  refreshToken,
  logout,
  changePassword,
  forgotPassword,
  getUserStats
};