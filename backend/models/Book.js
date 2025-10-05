const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Book title is required'],
    trim: true,
    maxlength: [200, 'Title cannot be more than 200 characters']
  },
  author: {
    type: String,
    required: [true, 'Author name is required'],
    trim: true,
    maxlength: [100, 'Author name cannot be more than 100 characters']
  },
  description: {
    type: String,
    required: [true, 'Book description is required'],
    trim: true,
    maxlength: [2000, 'Description cannot be more than 2000 characters']
  },
  genre: {
    type: String,
    required: [true, 'Genre is required'],
    trim: true,
    maxlength: [50, 'Genre cannot be more than 50 characters']
  },
  year: {
    type: Number,
    required: [true, 'Publication year is required'],
    min: [1000, 'Year must be a valid 4-digit year'],
    max: [new Date().getFullYear() + 1, 'Year cannot be in the future'],
    validate: {
      validator: function(v) {
        return Number.isInteger(v) && v > 0;
      },
      message: 'Year must be a positive integer'
    }
  },
  addedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Book must be added by a user']
  },
  averageRating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5,
    set: function(val) {
      return Math.round(val * 10) / 10; // Round to 1 decimal place
    }
  },
  reviewCount: {
    type: Number,
    default: 0,
    min: 0
  },
  isbn: {
    type: String,
    trim: true,
    sparse: true, // Allow multiple documents with null ISBN
    validate: {
      validator: function(v) {
        if (!v) return true; // Allow empty ISBN
        // Basic ISBN validation (10 or 13 digits with optional hyphens)
        return /^(?:ISBN[-\s]?)?(?=[-\s0-9X]{10,17}$)(?:97[89][-\s]?)?[0-9]{1,5}[-\s]?(?:[0-9][-\s]?){2}[0-9X]$/.test(v);
      },
      message: 'Please enter a valid ISBN'
    }
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: [30, 'Tag cannot be more than 30 characters']
  }],
  isActive: {
    type: Boolean,
    default: true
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

// Indexes for better query performance
bookSchema.index({ title: 'text', author: 'text', description: 'text' });
bookSchema.index({ genre: 1 });
bookSchema.index({ addedBy: 1 });
bookSchema.index({ averageRating: -1 });
bookSchema.index({ createdAt: -1 });
bookSchema.index({ year: -1 });
bookSchema.index({ isActive: 1 });

// Virtual populate for reviews
bookSchema.virtual('reviews', {
  ref: 'Review',
  localField: '_id',
  foreignField: 'bookId'
});

// Method to calculate and update average rating
bookSchema.methods.updateRating = async function() {
  try {
    const Review = mongoose.model('Review');
    const stats = await Review.aggregate([
      {
        $match: { bookId: this._id }
      },
      {
        $group: {
          _id: null,
          averageRating: { $avg: '$rating' },
          reviewCount: { $sum: 1 }
        }
      }
    ]);

    if (stats.length > 0) {
      this.averageRating = stats[0].averageRating;
      this.reviewCount = stats[0].reviewCount;
    } else {
      this.averageRating = 0;
      this.reviewCount = 0;
    }

    await this.save();
    return this;
  } catch (error) {
    throw new Error('Failed to update book rating');
  }
};

// Static method for advanced search
bookSchema.statics.searchBooks = function(query, options = {}) {
  const {
    page = 1,
    limit = 5,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    genre,
    minRating,
    maxRating,
    yearFrom,
    yearTo
  } = options;

  const skip = (page - 1) * limit;
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  // Build search criteria
  const searchCriteria = { isActive: true };

  if (query) {
    searchCriteria.$text = { $search: query };
  }

  if (genre) {
    searchCriteria.genre = new RegExp(genre, 'i');
  }

  if (minRating !== undefined) {
    searchCriteria.averageRating = { $gte: minRating };
  }

  if (maxRating !== undefined) {
    searchCriteria.averageRating = { ...searchCriteria.averageRating, $lte: maxRating };
  }

  if (yearFrom) {
    searchCriteria.year = { $gte: yearFrom };
  }

  if (yearTo) {
    searchCriteria.year = { ...searchCriteria.year, $lte: yearTo };
  }

  return this.find(searchCriteria)
    .populate('addedBy', 'name email')
    .sort(sort)
    .skip(skip)
    .limit(limit);
};

// Pre-remove middleware to clean up associated reviews
bookSchema.pre('remove', async function(next) {
  try {
    const Review = mongoose.model('Review');
    await Review.deleteMany({ bookId: this._id });
    next();
  } catch (error) {
    next(error);
  }
});

module.exports = mongoose.model('Book', bookSchema);