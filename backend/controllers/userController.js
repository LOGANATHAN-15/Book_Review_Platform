const User = require('../models/User');
const Book = require('../models/Book');
const Review = require('../models/Review');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Get user profile
// @route   GET /api/user/profile
// @access  Private
const getUserProfile = asyncHandler(async (req, res) => {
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
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        lastLogin: user.lastLogin
      }
    }
  });
});

// @desc    Update user profile
// @route   PUT /api/user/profile
// @access  Private
const updateUserProfile = asyncHandler(async (req, res) => {
  const { name, email } = req.body;
  
  const user = await User.findById(req.user._id);
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Check if email is being changed and if it's already taken
  if (email && email !== user.email) {
    const existingUser = await User.findOne({ 
      email: email.toLowerCase().trim(),
      _id: { $ne: req.user._id }
    });
    
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Email is already in use by another account'
      });
    }
  }

  // Update user
  const updates = {};
  if (name) updates.name = name.trim();
  if (email) updates.email = email.toLowerCase().trim();

  const updatedUser = await User.findByIdAndUpdate(
    req.user._id,
    updates,
    { new: true, runValidators: true }
  );

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: {
      user: {
        id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        createdAt: updatedUser.createdAt,
        lastLogin: updatedUser.lastLogin
      }
    }
  });
});

// @desc    Get user's books
// @route   GET /api/user/books
// @access  Private
const getUserBooks = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const skip = (page - 1) * limit;
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  const books = await Book.find({ 
    addedBy: req.user._id,
    isActive: true 
  })
    .populate('addedBy', 'name email')
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit));

  const totalBooks = await Book.countDocuments({ 
    addedBy: req.user._id,
    isActive: true 
  });
  
  const totalPages = Math.ceil(totalBooks / limit);

  res.status(200).json({
    success: true,
    data: {
      books,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalBooks,
        limit: parseInt(limit),
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    }
  });
});

// @desc    Get user's reviews
// @route   GET /api/user/reviews
// @access  Private
const getUserReviews = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const reviews = await Review.getUserReviews(req.user._id, {
    page: parseInt(page),
    limit: parseInt(limit),
    sortBy,
    sortOrder
  });

  const totalReviews = await Review.countDocuments({ userId: req.user._id });
  const totalPages = Math.ceil(totalReviews / limit);

  res.status(200).json({
    success: true,
    data: {
      reviews,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalReviews,
        limit: parseInt(limit),
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    }
  });
});

// @desc    Get user's dashboard statistics
// @route   GET /api/user/dashboard
// @access  Private
const getUserDashboard = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  // Get user statistics
  const [
    booksCount,
    reviewsCount,
    recentBooks,
    recentReviews,
    userStats
  ] = await Promise.all([
    Book.countDocuments({ addedBy: userId, isActive: true }),
    Review.countDocuments({ userId }),
    Book.find({ addedBy: userId, isActive: true })
      .populate('addedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(5),
    Review.find({ userId })
      .populate('bookId', 'title author')
      .sort({ createdAt: -1 })
      .limit(5),
    Review.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: null,
          averageRating: { $avg: '$rating' },
          totalLikes: { $sum: '$likesCount' }
        }
      }
    ])
  ]);

  // Get books by genre for user
  const booksByGenre = await Book.aggregate([
    { $match: { addedBy: userId, isActive: true } },
    {
      $group: {
        _id: '$genre',
        count: { $sum: 1 }
      }
    },
    { $sort: { count: -1 } }
  ]);

  // Get rating distribution for user's reviews
  const ratingDistribution = await Review.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: '$rating',
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  const stats = {
    booksAdded: booksCount,
    reviewsWritten: reviewsCount,
    averageRatingGiven: userStats.length > 0 ? userStats[0].averageRating : 0,
    totalLikesReceived: userStats.length > 0 ? userStats[0].totalLikes : 0,
    memberSince: req.user.createdAt
  };

  res.status(200).json({
    success: true,
    data: {
      stats,
      recentBooks,
      recentReviews,
      booksByGenre,
      ratingDistribution
    }
  });
});

// @desc    Get user's activity feed
// @route   GET /api/user/activity
// @access  Private
const getUserActivity = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const userId = req.user._id;

  // Get recent books and reviews
  const [recentBooks, recentReviews] = await Promise.all([
    Book.find({ addedBy: userId, isActive: true })
      .populate('addedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    Review.find({ userId })
      .populate('bookId', 'title author')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
  ]);

  // Combine and sort activities
  const activities = [];

  recentBooks.forEach(book => {
    activities.push({
      type: 'book_added',
      data: book,
      createdAt: book.createdAt
    });
  });

  recentReviews.forEach(review => {
    activities.push({
      type: 'review_written',
      data: review,
      createdAt: review.createdAt
    });
  });

  // Sort by date and paginate
  activities.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  
  const skip = (page - 1) * limit;
  const paginatedActivities = activities.slice(skip, skip + parseInt(limit));
  const totalActivities = activities.length;
  const totalPages = Math.ceil(totalActivities / limit);

  res.status(200).json({
    success: true,
    data: {
      activities: paginatedActivities,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalActivities,
        limit: parseInt(limit),
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    }
  });
});

// @desc    Delete user account
// @route   DELETE /api/user/account
// @access  Private
const deleteUserAccount = asyncHandler(async (req, res) => {
  const { password } = req.body;
  
  if (!password) {
    return res.status(400).json({
      success: false,
      message: 'Password is required to delete account'
    });
  }

  // Get user with password
  const user = await User.findById(req.user._id).select('+password');
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Verify password
  const isPasswordValid = await user.comparePassword(password);
  
  if (!isPasswordValid) {
    return res.status(400).json({
      success: false,
      message: 'Invalid password'
    });
  }

  // Soft delete user and their content
  await Promise.all([
    User.findByIdAndUpdate(req.user._id, { isActive: false }),
    Book.updateMany({ addedBy: req.user._id }, { isActive: false }),
    // Note: Reviews are kept for data integrity, but could be deleted if needed
    // Review.deleteMany({ userId: req.user._id })
  ]);

  res.status(200).json({
    success: true,
    message: 'Account deleted successfully'
  });
});

// @desc    Get user by ID (public profile)
// @route   GET /api/user/:id
// @access  Private
const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await User.findById(id).where('isActive', true);
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Get user's public statistics
  const [booksCount, reviewsCount, recentBooks] = await Promise.all([
    Book.countDocuments({ addedBy: id, isActive: true }),
    Review.countDocuments({ userId: id }),
    Book.find({ addedBy: id, isActive: true })
      .populate('addedBy', 'name')
      .sort({ createdAt: -1 })
      .limit(5)
  ]);

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: user._id,
        name: user.name,
        createdAt: user.createdAt
      },
      stats: {
        booksAdded: booksCount,
        reviewsWritten: reviewsCount
      },
      recentBooks
    }
  });
});

module.exports = {
  getUserProfile,
  updateUserProfile,
  getUserBooks,
  getUserReviews,
  getUserDashboard,
  getUserActivity,
  deleteUserAccount,
  getUserById
};