const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  bookId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Book',
    required: [true, 'Book ID is required']
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  rating: {
    type: Number,
    required: [true, 'Rating is required'],
    min: [1, 'Rating must be at least 1'],
    max: [5, 'Rating cannot be more than 5'],
    validate: {
      validator: function(v) {
        return Number.isInteger(v);
      },
      message: 'Rating must be an integer between 1 and 5'
    }
  },
  reviewText: {
    type: String,
    required: [true, 'Review text is required'],
    trim: true,
    minlength: [10, 'Review must be at least 10 characters long'],
    maxlength: [2000, 'Review cannot be more than 2000 characters']
  },
  likes: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  likesCount: {
    type: Number,
    default: 0,
    min: 0
  },
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      ret.id = ret._id;
      delete ret._id;
      delete ret.__v;
      return ret;
    }
  }
});

// Compound index to prevent duplicate reviews from same user for same book
reviewSchema.index({ bookId: 1, userId: 1 }, { unique: true });

// Indexes for better query performance
reviewSchema.index({ bookId: 1, createdAt: -1 });
reviewSchema.index({ userId: 1, createdAt: -1 });
reviewSchema.index({ rating: -1 });
reviewSchema.index({ likesCount: -1 });

// Virtual for likes count
reviewSchema.virtual('totalLikes').get(function() {
  return this.likes ? this.likes.length : 0;
});

// Method to add/remove like
reviewSchema.methods.toggleLike = async function(userId) {
  const existingLikeIndex = this.likes.findIndex(
    like => like.user.toString() === userId.toString()
  );

  if (existingLikeIndex > -1) {
    // Remove like
    this.likes.splice(existingLikeIndex, 1);
  } else {
    // Add like
    this.likes.push({ user: userId });
  }

  this.likesCount = this.likes.length;
  await this.save();
  return this;
};

// Pre-save middleware to update likesCount and editedAt
reviewSchema.pre('save', function(next) {
  if (this.likes) {
    this.likesCount = this.likes.length;
  }

  // Check if review text or rating was modified (excluding new documents)
  if (!this.isNew && (this.isModified('reviewText') || this.isModified('rating'))) {
    this.isEdited = true;
    this.editedAt = new Date();
  }

  next();
});

// Post-save middleware to update book rating
reviewSchema.post('save', async function() {
  try {
    const Book = mongoose.model('Book');
    const book = await Book.findById(this.bookId);
    if (book) {
      await book.updateRating();
    }
  } catch (error) {
    console.error('Error updating book rating after review save:', error);
  }
});

// Post-remove middleware to update book rating
reviewSchema.post('remove', async function() {
  try {
    const Book = mongoose.model('Book');
    const book = await Book.findById(this.bookId);
    if (book) {
      await book.updateRating();
    }
  } catch (error) {
    console.error('Error updating book rating after review removal:', error);
  }
});

// Static method to get reviews with populated user data
reviewSchema.statics.getBookReviews = function(bookId, options = {}) {
  const {
    page = 1,
    limit = 10,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = options;

  const skip = (page - 1) * limit;
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  return this.find({ bookId })
    .populate('userId', 'name email')
    .sort(sort)
    .skip(skip)
    .limit(limit);
};

// Static method to get user's reviews
reviewSchema.statics.getUserReviews = function(userId, options = {}) {
  const {
    page = 1,
    limit = 10,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = options;

  const skip = (page - 1) * limit;
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  return this.find({ userId })
    .populate('bookId', 'title author genre')
    .sort(sort)
    .skip(skip)
    .limit(limit);
};

// Static method to check if user has already reviewed a book
reviewSchema.statics.hasUserReviewed = function(bookId, userId) {
  return this.findOne({ bookId, userId });
};

module.exports = mongoose.model('Review', reviewSchema);