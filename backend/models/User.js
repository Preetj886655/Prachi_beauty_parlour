// models/User.js
const mongoose = require('mongoose');
const { ALL_PERMISSIONS, getEffectivePermissions } = require('../utils/permissions');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters']
  },
  phone: {
    type: String,
    default: ''
  },
  address: {
    street:  { type: String, default: '' },
    city:    { type: String, default: '' },
    state:   { type: String, default: '' },
    pincode: { type: String, default: '' }
  },
  role: {
    type: String,
    enum: ['super_admin', 'admin', 'content_manager', 'viewer', 'user', 'editor'],
    default: 'user'
  },
  permissions: {
    type: [String],
    enum: ALL_PERMISSIONS,
    default: []
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
    default: null
  },
  invitedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Never return password in API responses; attach computed effectivePermissions
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  obj.effectivePermissions = getEffectivePermissions(this);
  return obj;
};

module.exports = mongoose.model('User', userSchema);
