// models/Category.js
const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Collection / Category name is required'],
    trim: true
  },
  slug: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  matchKey: {
    type: String,
    trim: true,
    default: ''
  },
  type: {
    type: String,
    enum: ['collection', 'product', 'service', 'media'],
    default: 'collection'
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  imageUrl: {
    type: String,
    default: '',
    trim: true
  },
  bannerUrl: {
    type: String,
    default: '',
    trim: true
  },
  thumbnailUrl: {
    type: String,
    default: '',
    trim: true
  },
  parentCategory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    default: null
  },
  customUrl: {
    type: String,
    default: '',
    trim: true
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  showInNav: {
    type: Boolean,
    default: true
  },
  visibility: {
    type: String,
    enum: ['published', 'draft', 'hidden'],
    default: 'published'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  seoTitle: {
    type: String,
    default: '',
    trim: true
  },
  seoDescription: {
    type: String,
    default: '',
    trim: true
  },
  tags: {
    type: [String],
    default: []
  },
  order: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

categorySchema.index({ slug: 1, type: 1 }, { unique: true });

categorySchema.pre('save', function (next) {
  this.updatedAt = new Date();
  if (this.visibility) {
    this.isActive = this.visibility === 'published';
  } else {
    this.visibility = this.isActive ? 'published' : 'hidden';
  }
  if (!this.imageUrl && (this.thumbnailUrl || this.bannerUrl)) {
    this.imageUrl = this.thumbnailUrl || this.bannerUrl;
  }
  if (!this.thumbnailUrl && this.imageUrl) {
    this.thumbnailUrl = this.imageUrl;
  }
  next();
});

module.exports = mongoose.model('Category', categorySchema);
