// models/Media.js
const mongoose = require('mongoose');

const mediaSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Media title is required'],
    trim: true
  },
  filename: {
    type: String,
    default: ''
  },
  url: {
    type: String,
    required: [true, 'Media URL is required']
  },
  publicId: {
    type: String,
    default: ''
  },
  mimeType: {
    type: String,
    default: 'image/jpeg'
  },
  resourceType: {
    type: String,
    enum: ['image', 'video', 'document'],
    default: 'image'
  },
  size: {
    type: Number,
    default: 0
  },
  folder: {
    type: String,
    default: 'General',
    trim: true
  },
  category: {
    type: String,
    default: 'Uncategorized',
    trim: true
  },
  altText: {
    type: String,
    default: '',
    trim: true
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  tags: {
    type: [String],
    default: []
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Media', mediaSchema);
