const Review = require('../models/Review');
const Book = require('../models/Book');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Create a new review for a book
// @route   POST /api/books/:bookId/reviews
// @access  Private
const createReview = asyncHandler(async (req, res) => {
  const { bookId } = req.params;
  const { rating, reviewText } = req.body;
  const userId = req.user._id;

  // Check if book exists
  const book = await Book.findById(bookId).where('isActive', true);
  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Book not found'
    });
  }

  // Check if user has already reviewed this book
  const existingReview = await Review.hasUserReviewed(bookId, userId);
  if (existingReview) {
    return res.status(400).json({
      success: false,
      message: 'You have already reviewed this book. You can update your existing review instead.'
    });
  }

  // Prevent users from reviewing their own books
  if (book.addedBy.toString() === userId.toString()) {
    return res.status(400).json({
      success: false,
      message: 'You cannot review your own book'
    });
  }

  // Create review
  const review = await Review.create({
    bookId,
    userId,
    rating: parseInt(rating),
    reviewText: reviewText.trim()
  });

  // Populate user information
  await review.populate('userId', 'name email');

  res.status(201).json({
    success: true,
    message: 'Review created successfully',
    data: { review }
  });
});

// @desc    Get reviews for a specific book
// @route   GET /api/books/:bookId/reviews
// @access  Private
const getBookReviews = asyncHandler(async (req, res) => {
  const { bookId } = req.params;
  const {
    page = 1,
    limit = 10,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  // Check if book exists
  const book = await Book.findById(bookId).where('isActive', true);
  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Book not found'
    });
  }

  // Get reviews
  const reviews = await Review.getBookReviews(bookId, {
    page: parseInt(page),
    limit: parseInt(limit),
    sortBy,
    sortOrder
  });

  // Get total count for pagination
  const totalReviews = await Review.countDocuments({ bookId });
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

// @desc    Update a review
// @route   PUT /api/reviews/:id
// @access  Private (Owner only)
const updateReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { rating, reviewText } = req.body;

  const review = await Review.findById(id);
  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Review not found'
    });
  }

  // Check ownership
  if (review.userId.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only update your own reviews'
    });
  }

  // Update review
  const updates = {};
  if (rating !== undefined) updates.rating = parseInt(rating);
  if (reviewText !== undefined) updates.reviewText = reviewText.trim();

  const updatedReview = await Review.findByIdAndUpdate(
    id,
    updates,
    { new: true, runValidators: true }
  ).populate('userId', 'name email');

  res.status(200).json({
    success: true,
    message: 'Review updated successfully',
    data: { review: updatedReview }
  });
});

// @desc    Delete a review
// @route   DELETE /api/reviews/:id
// @access  Private (Owner or Admin)
const deleteReview = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const review = await Review.findById(id);
  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Review not found'
    });
  }

  // Check ownership (admin can delete any review)
  if (review.userId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'You can only delete your own reviews'
    });
  }

  await Review.findByIdAndDelete(id);

  res.status(200).json({
    success: true,
    message: 'Review deleted successfully'
  });
});

// @desc    Get single review
// @route   GET /api/reviews/:id
// @access  Private
const getReview = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const review = await Review.findById(id)
    .populate('userId', 'name email')
    .populate('bookId', 'title author');

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Review not found'
    });
  }

  res.status(200).json({
    success: true,
    data: { review }
  });
});

// @desc    Like/unlike a review
// @route   POST /api/reviews/:id/like
// @access  Private
const toggleReviewLike = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user._id;

  const review = await Review.findById(id);
  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Review not found'
    });
  }

  // Prevent users from liking their own reviews
  if (review.userId.toString() === userId.toString()) {
    return res.status(400).json({
      success: false,
      message: 'You cannot like your own review'
    });
  }

  // Toggle like
  const updatedReview = await review.toggleLike(userId);
  await updatedReview.populate('userId', 'name email');

  const isLiked = updatedReview.likes.some(
    like => like.user.toString() === userId.toString()
  );

  res.status(200).json({
    success: true,
    message: isLiked ? 'Review liked' : 'Review unliked',
    data: {
      review: updatedReview,
      isLiked,
      likesCount: updatedReview.likesCount
    }
  });
});

// @desc    Get user's reviews
// @route   GET /api/reviews/user/:userId
// @access  Private
const getUserReviews = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const {
    page = 1,
    limit = 10,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  // Get reviews
  const reviews = await Review.getUserReviews(userId, {
    page: parseInt(page),
    limit: parseInt(limit),
    sortBy,
    sortOrder
  });

  // Get total count for pagination
  const totalReviews = await Review.countDocuments({ userId });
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

// @desc    Get reviews by rating
// @route   GET /api/reviews/rating/:rating
// @access  Private
const getReviewsByRating = asyncHandler(async (req, res) => {
  const { rating } = req.params;
  const {
    page = 1,
    limit = 10,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const ratingValue = parseInt(rating);
  if (ratingValue < 1 || ratingValue > 5) {
    return res.status(400).json({
      success: false,
      message: 'Rating must be between 1 and 5'
    });
  }

  const skip = (page - 1) * limit;
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  const reviews = await Review.find({ rating: ratingValue })
    .populate('userId', 'name email')
    .populate('bookId', 'title author genre')
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit));

  const totalReviews = await Review.countDocuments({ rating: ratingValue });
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

// @desc    Get review statistics
// @route   GET /api/reviews/stats
// @access  Private
const getReviewStats = asyncHandler(async (req, res) => {
  const stats = await Review.aggregate([
    {
      $group: {
        _id: null,
        totalReviews: { $sum: 1 },
        averageRating: { $avg: '$rating' },
        totalLikes: { $sum: '$likesCount' }
      }
    }
  ]);

  const ratingDistribution = await Review.aggregate([
    {
      $group: {
        _id: '$rating',
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  const topReviewers = await Review.aggregate([
    {
      $group: {
        _id: '$userId',
        reviewCount: { $sum: 1 },
        averageRating: { $avg: '$rating' },
        totalLikes: { $sum: '$likesCount' }
      }
    },
    { $sort: { reviewCount: -1 } },
    { $limit: 10 },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user'
      }
    },
    { $unwind: '$user' },
    {
      $project: {
        _id: 1,
        reviewCount: 1,
        averageRating: 1,
        totalLikes: 1,
        'user.name': 1,
        'user.email': 1
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      stats: stats.length > 0 ? stats[0] : { totalReviews: 0, averageRating: 0, totalLikes: 0 },
      ratingDistribution,
      topReviewers
    }
  });
});

module.exports = {
  createReview,
  getBookReviews,
  updateReview,
  deleteReview,
  getReview,
  toggleReviewLike,
  getUserReviews,
  getReviewsByRating,
  getReviewStats
};