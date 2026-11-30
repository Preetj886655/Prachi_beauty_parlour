// models/Product.js
const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['product', 'service'],
    default: 'product',
    required: true
  },
  sku: {
    type: String,
    trim: true,
    unique: true,
    sparse: true
  },
  name: {
    type: String,
    required: [true, 'Product name is required'],
    trim: true
  },
  description: {
    type: String,
    required: [true, 'Description is required']
  },
  price: {
    type: Number,
    default: 0,
    min: [0, 'Price cannot be negative']
  },
  originalPrice: {
    type: Number,
    default: 0
  },
  pricingLabel: {
    type: String,
    default: ''
  },
  category: {
    type: String,
    required: true,
    trim: true,
    default: 'Other'
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    default: null
  },
  subcategory: {
    type: String,
    trim: true,
    default: ''
  },
  subcategoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    default: null
  },
  imageUrl: {
    type: String,
    default: ''
  },
  images: {
    type: [String],
    default: []
  },
  videoUrl: {
    type: String,
    default: ''
  },
  brochureUrl: {
    type: String,
    default: ''
  },
  bookingLink: {
    type: String,
    trim: true,
    default: ''
  },
  displayOrder: {
    type: Number,
    default: 0
  },
  features: {
    type: [String],
    default: []
  },
  sizes: {
    type: [String],
    default: []
  },
  colors: {
    type: [String],
    default: []
  },
  specifications: {
    type: Map,
    of: String,
    default: {}
  },
  customFields: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  tags: {
    type: [String],
    default: []
  },
  stock: {
    type: Number,
    default: function () { return this.type === 'service' ? 0 : 50; },
    min: 0
  },
  rating: {
    type: Number,
    default: 4.0,
    min: 0,
    max: 5
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['published', 'draft', 'archived'],
    default: 'published'
  },
  isAvailable: {
    type: Boolean,
    default: true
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

productSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  if (this.status) {
    this.isAvailable = this.status === 'published';
  } else {
    this.status = this.isAvailable ? 'published' : 'archived';
  }
  if (!this.imageUrl && Array.isArray(this.images) && this.images.length > 0) {
    this.imageUrl = this.images[0];
  }
  next();
});

module.exports = mongoose.model('Product', productSchema);
