// routes/admin.js
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();

const Product = require('../models/Product');
const Service = require('../models/Service');
const User = require('../models/User');
const Media = require('../models/Media');
const Category = require('../models/Category');
const SiteContent = require('../models/SiteContent');
const ActivityLog = require('../models/ActivityLog');
const Order = require('../models/Order');

const auth = require('../middleware/authMiddleware');
const {
  ALL_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  hasPermission
} = require('../utils/permissions');
const { logActivity } = require('../utils/logger');
const { ensureDefaultContent } = require('./content');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

router.use(auth);

function isValidUrlOrLocalPath(val) {
  if (!val) return true;
  return /^https?:\/\//i.test(val) || val.startsWith('/uploads/');
}

function itemFields(body) {
  const fields = {};
  const strings = ['type', 'sku', 'name', 'description', 'category', 'subcategory', 'imageUrl', 'videoUrl', 'brochureUrl', 'pricingLabel', 'bookingLink', 'status'];

  strings.forEach(key => {
    if (body[key] !== undefined) {
      if (typeof body[key] !== 'string') {
        throw new Error(`${key} must be text.`);
      }
      fields[key] = body[key].trim();
    }
  });

  if (body.categoryId !== undefined) {
    fields.categoryId = body.categoryId || null;
  }
  if (body.subcategoryId !== undefined) {
    fields.subcategoryId = body.subcategoryId || null;
  }

  ['price', 'originalPrice', 'stock', 'rating', 'displayOrder'].forEach(key => {
    if (body[key] !== undefined && body[key] !== '') {
      const value = Number(body[key]);
      if (!Number.isFinite(value)) throw new Error(`${key} must be a number.`);
      fields[key] = value;
    }
  });

  if (Array.isArray(body.images)) {
    fields.images = body.images.map(u => String(u).trim()).filter(Boolean);
  }
  if (Array.isArray(body.features)) {
    fields.features = body.features.map(f => String(f).trim()).filter(Boolean);
  }
  ['sizes', 'colors'].forEach(key => {
    if (body[key] !== undefined) {
      if (!Array.isArray(body[key]) || body[key].some(value => typeof value !== 'string')) {
        throw new Error(`${key} must be a list of text values.`);
      }
      fields[key] = body[key].map(value => value.trim()).filter(Boolean);
    }
  });
  if (Array.isArray(body.tags)) {
    fields.tags = body.tags.map(t => String(t).trim()).filter(Boolean);
  }
  if (body.specifications && typeof body.specifications === 'object' && !Array.isArray(body.specifications)) {
    fields.specifications = body.specifications;
  }
  if (body.customFields && typeof body.customFields === 'object' && !Array.isArray(body.customFields)) {
    fields.customFields = body.customFields;
  }

  if (body.status !== undefined) {
    if (!['published', 'draft', 'archived'].includes(fields.status)) {
      throw new Error('Status must be published, draft, or archived.');
    }
    fields.isAvailable = fields.status === 'published';
  } else if (body.isAvailable !== undefined) {
    const avail = body.isAvailable === true || body.isAvailable === 'true';
    fields.isAvailable = avail;
    fields.status = avail ? 'published' : 'archived';
  }
  if (body.isFeatured !== undefined) {
    fields.isFeatured = body.isFeatured === true || body.isFeatured === 'true';
  }

  ['imageUrl', 'videoUrl', 'brochureUrl'].forEach(key => {
    if (fields[key] && !isValidUrlOrLocalPath(fields[key])) {
      throw new Error(`${key} must start with http://, https://, or /uploads/.`);
    }
  });
  if (fields.bookingLink && !/^(https?:\/\/|\/(?!\/)|[a-z0-9_-]+\.html(?:[?#]|$))/i.test(fields.bookingLink)) {
    throw new Error('Booking link must be a site-relative URL or use http:// or https://.');
  }

  if (fields.images) {
    for (const img of fields.images) {
      if (!isValidUrlOrLocalPath(img)) {
        throw new Error('All image URLs must start with http://, https://, or /uploads/.');
      }
    }
    if (!fields.imageUrl && fields.images.length > 0) {
      fields.imageUrl = fields.images[0];
    }
  }

  if (fields.type && !['product', 'service'].includes(fields.type)) {
    throw new Error('Type must be product or service.');
  }

  if (fields.sku === '') delete fields.sku;

  return fields;
}

function checkItemPermission(req, itemType) {
  const perm = itemType === 'service' ? 'manage_services' : 'manage_products';
  return hasPermission(req.user, perm);
}

// ============================================================
// 1. DASHBOARD OVERVIEW STATS
// ============================================================
router.get('/stats', auth.requireDashboardAccess, async (req, res) => {
  try {
    const [
      totalProducts,
      publishedProducts,
      totalServices,
      publishedServices,
      totalMedia,
      totalUsers,
      totalCategories,
      recentLogs
    ] = await Promise.all([
      Product.countDocuments({ $or: [{ type: 'product' }, { type: { $exists: false } }] }),
      Product.countDocuments({ $or: [{ type: 'product' }, { type: { $exists: false } }], isAvailable: true }),
      Service.countDocuments(),
      Service.countDocuments({ isAvailable: true }),
      Media.countDocuments(),
      User.countDocuments(),
      Category.countDocuments(),
      ActivityLog.find().sort({ createdAt: -1 }).limit(10)
    ]);

    res.json({
      stats: {
        totalProducts,
        publishedProducts,
        unpublishedProducts: totalProducts - publishedProducts,
        totalServices,
        publishedServices,
        unpublishedServices: totalServices - publishedServices,
        totalMedia,
        totalUsers,
        totalCategories
      },
      recentLogs: hasPermission(req.user, 'view_logs') ? recentLogs : []
    });
  } catch (error) {
    console.error('Stats error:', error.message);
    res.status(500).json({ message: 'Could not load dashboard statistics.' });
  }
});

router.get('/orders', auth.requireDashboardAccess, async (req, res) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'all') {
      if (!['placed', 'confirmed', 'shipped', 'delivered', 'cancelled'].includes(req.query.status)) {
        return res.status(400).json({ message: 'Invalid order status filter.' });
      }
      filter.orderStatus = req.query.status;
    }

    const search = String(req.query.search || '').trim();
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchConditions = [
        { 'shippingAddress.name': { $regex: escaped, $options: 'i' } },
        { 'shippingAddress.phone': { $regex: escaped, $options: 'i' } }
      ];
      if (/^[a-f\d]{24}$/i.test(search)) searchConditions.push({ _id: search });
      filter.$or = searchConditions;
    }

    const orders = await Order.find(filter)
      .populate('user', 'name email')
      .sort({ placedAt: -1 })
      .limit(100);
    res.json({ orders });
  } catch (error) {
    console.error('Admin orders error:', error.message);
    res.status(500).json({ message: 'Could not load orders.' });
  }
});

router.patch('/orders/:id/status', auth.requireDashboardAccess, async (req, res) => {
  const allowedStatuses = ['placed', 'confirmed', 'shipped', 'delivered', 'cancelled'];
  if (!allowedStatuses.includes(req.body.status)) {
    return res.status(400).json({ message: 'Invalid order status.' });
  }

  try {
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { $set: { orderStatus: req.body.status } },
      { new: true, runValidators: true }
    );
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    await logActivity({
      req,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'order',
      entityId: order._id,
      details: `Updated order status to ${order.orderStatus}.`
    });
    res.json({ message: 'Order status updated.', order });
  } catch (error) {
    console.error('Admin order update error:', error.message);
    res.status(400).json({ message: 'Could not update order status.' });
  }
});

// ============================================================
// 2. USER & ROLE-BASED ACCESS MANAGEMENT (Super Admin Only)
// ============================================================
router.get('/users', auth.requireSuperAdmin, async (req, res) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.json({
      users,
      availablePermissions: ALL_PERMISSIONS,
      roleDefaults: ROLE_DEFAULT_PERMISSIONS
    });
  } catch (error) {
    console.error('Admin user list error:', error.message);
    res.status(500).json({ message: 'Could not load users.' });
  }
});

router.post('/users', auth.requireSuperAdmin, async (req, res) => {
  try {
    const { name, email, password, role, permissions, isActive } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }
    const allowedRoles = ['admin', 'content_manager', 'viewer', 'user'];
    const targetRole = allowedRoles.includes(role) ? role : 'viewer';

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'A user with this email already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const validPerms = Array.isArray(permissions)
      ? permissions.filter(p => ALL_PERMISSIONS.includes(p))
      : [];

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      role: targetRole,
      permissions: validPerms,
      isActive: isActive !== false,
      invitedBy: req.userId
    });

    await logActivity({
      req,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: user._id,
      details: `Created user ${user.email} with role ${user.role}.`
    });

    res.status(201).json({ message: 'User created successfully.', user });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Could not create user.' });
  }
});

router.patch('/users/:id', auth.requireSuperAdmin, async (req, res) => {
  try {
    if (req.params.id === String(req.userId)) {
      return res.status(400).json({ message: 'You cannot modify your own Super Admin role or status.' });
    }

    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found.' });
    if (target.role === 'super_admin') {
      return res.status(403).json({ message: 'Another Super Admin account cannot be modified.' });
    }

    const updates = {};
    if (req.body.role !== undefined) {
      if (!['admin', 'content_manager', 'viewer', 'user'].includes(req.body.role)) {
        return res.status(400).json({ message: 'Invalid role.' });
      }
      updates.role = req.body.role;
      // Reset custom permissions to role defaults if permissions weren't explicitly sent
      if (req.body.permissions === undefined) {
        updates.permissions = [];
      }
    }
    if (Array.isArray(req.body.permissions)) {
      updates.permissions = req.body.permissions.filter(p => ALL_PERMISSIONS.includes(p));
    }
    if (req.body.isActive !== undefined) {
      updates.isActive = Boolean(req.body.isActive);
    }

    const updated = await User.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    await logActivity({
      req,
      action: 'USER_ACCESS_UPDATED',
      entityType: 'user',
      entityId: updated._id,
      details: `Updated ${updated.email}: role=${updated.role}, active=${updated.isActive}`
    });

    res.json({ message: 'User access updated.', user: updated });
  } catch (error) {
    res.status(400).json({ message: 'Could not update user access.' });
  }
});

// Legacy route alias for role-only update
router.patch('/users/:id/role', auth.requireSuperAdmin, async (req, res) => {
  req.body = { role: req.body.role };
  try {
    if (req.params.id === String(req.userId)) {
      return res.status(400).json({ message: 'You cannot change your own access.' });
    }
    const { role } = req.body;
    if (!['user', 'editor', 'content_manager', 'viewer', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role.' });
    }
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: { $ne: 'super_admin' } },
      { $set: { role, permissions: [] } },
      { new: true, runValidators: true }
    );
    if (!user) return res.status(404).json({ message: 'User not found or cannot be changed.' });

    await logActivity({
      req,
      action: 'USER_ROLE_UPDATED',
      entityType: 'user',
      entityId: user._id,
      details: `Changed ${user.email} role to ${role}.`
    });

    res.json({ message: 'Access updated.', user });
  } catch (error) {
    res.status(400).json({ message: 'Could not update user access.' });
  }
});

router.delete('/users/:id', auth.requireSuperAdmin, async (req, res) => {
  try {
    if (req.params.id === String(req.userId)) {
      return res.status(400).json({ message: 'You cannot delete your own account.' });
    }
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found.' });
    if (target.role === 'super_admin') {
      return res.status(403).json({ message: 'Cannot delete a Super Admin account.' });
    }

    await User.findByIdAndDelete(req.params.id);
    await logActivity({
      req,
      action: 'USER_DELETED',
      entityType: 'user',
      entityId: req.params.id,
      details: `Deleted user ${target.email}.`
    });
    res.json({ message: 'User removed.' });
  } catch (error) {
    res.status(500).json({ message: 'Could not delete user.' });
  }
});

// ============================================================
// 3. DYNAMIC MEDIA LIBRARY
// ============================================================
router.get('/media', auth.requireDashboardAccess, async (req, res) => {
  try {
    const { folder, category, resourceType, search } = req.query;
    const filter = {};
    if (folder && folder !== 'All') filter.folder = folder;
    if (category && category !== 'All') filter.category = category;
    if (resourceType && resourceType !== 'All') filter.resourceType = resourceType;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { tags: { $regex: search, $options: 'i' } },
        { altText: { $regex: search, $options: 'i' } }
      ];
    }

    const media = await Media.find(filter).sort({ createdAt: -1 });
    const folders = await Media.distinct('folder');
    res.json({ media, folders });
  } catch (error) {
    res.status(500).json({ message: 'Could not load media library.' });
  }
});

router.get('/upload-signature', auth.requirePermission('manage_media'), (req, res) => {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
  if (!cloudName || !apiKey || !apiSecret) {
    return res.status(503).json({ message: 'Cloudinary is not configured. Configure Cloudinary credentials before uploading media.' });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'prachi-beauty';
  const signature = crypto
    .createHash('sha1')
    .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
    .digest('hex');

  res.json({ cloudName, apiKey, timestamp, folder, signature });
});

router.post('/media/upload-local', auth.requirePermission('manage_media'), async (req, res) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ message: 'Local media uploads are disabled in production. Configure Cloudinary for persistent uploads.' });
    }
    const { title, filename, mimeType, dataBase64, folder, category, altText, description, tags } = req.body;
    if (!dataBase64 || !filename) {
      return res.status(400).json({ message: 'File data and filename are required.' });
    }

    const allowedMimes = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
      'video/mp4', 'application/pdf'
    ];
    if (mimeType && !allowedMimes.includes(mimeType)) {
      return res.status(400).json({ message: 'Unsupported file format. Allowed: JPG, JPEG, PNG, WEBP, SVG, MP4, PDF.' });
    }

    const base64Clean = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Clean, 'base64');

    if (buffer.length > 15 * 1024 * 1024) {
      return res.status(400).json({ message: 'File size exceeds 15 MB limit.' });
    }

    const signatures = {
      'image/jpeg': buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
      'image/jpg': buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
      'image/png': buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      'image/webp': buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
      'image/gif': buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6)),
      'video/mp4': buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp',
      'application/pdf': buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-'
    };
    if (!signatures[mimeType]) {
      return res.status(400).json({ message: 'File content does not match the selected image or media type.' });
    }

    const extensions = {
      'image/jpeg': '.jpg',
      'image/jpg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/gif': '.gif',
      'video/mp4': '.mp4',
      'application/pdf': '.pdf'
    };
    const ext = extensions[mimeType];
    const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const destPath = path.join(UPLOADS_DIR, safeName);
    await fs.promises.writeFile(destPath, buffer);

    let resourceType = 'image';
    if (mimeType === 'video/mp4' || ext === '.mp4') resourceType = 'video';
    else if (mimeType === 'application/pdf' || ext === '.pdf') resourceType = 'document';

    const url = `/uploads/${safeName}`;
    const media = await Media.create({
      title: (title || filename).trim(),
      filename: safeName,
      url,
      mimeType: mimeType || 'application/octet-stream',
      resourceType,
      size: buffer.length,
      folder: (folder || 'General').trim(),
      category: (category || 'Uncategorized').trim(),
      altText: (altText || title || filename).trim(),
      description: (description || '').trim(),
      tags: Array.isArray(tags) ? tags : [],
      uploadedBy: req.userId
    });

    await logActivity({
      req,
      action: 'MEDIA_UPLOADED',
      entityType: 'media',
      entityId: media._id,
      details: `Uploaded ${media.title} (${media.resourceType}) to ${media.folder}.`
    });

    res.status(201).json({ message: 'Media uploaded successfully.', media });
  } catch (error) {
    console.error('Local upload error:', error.message);
    res.status(500).json({ message: 'Could not upload file.' });
  }
});

router.post('/media', auth.requirePermission('manage_media'), async (req, res) => {
  try {
    const { title, filename, url, publicId, mimeType, resourceType, size, folder, category, altText, description, tags } = req.body;
    if (!url || !isValidUrlOrLocalPath(url)) {
      return res.status(400).json({ message: 'Valid media URL is required.' });
    }

    const media = await Media.create({
      title: (title || filename || 'Untitled Media').trim(),
      filename: filename || '',
      url: url.trim(),
      publicId: publicId || '',
      mimeType: mimeType || 'image/jpeg',
      resourceType: ['image', 'video', 'document'].includes(resourceType) ? resourceType : 'image',
      size: Number(size) || 0,
      folder: (folder || 'General').trim(),
      category: (category || 'Uncategorized').trim(),
      altText: (altText || title || '').trim(),
      description: (description || '').trim(),
      tags: Array.isArray(tags) ? tags.map(t => String(t).trim()).filter(Boolean) : [],
      uploadedBy: req.userId
    });

    await logActivity({
      req,
      action: 'MEDIA_CREATED',
      entityType: 'media',
      entityId: media._id,
      details: `Added media "${media.title}" (${media.resourceType}).`
    });

    res.status(201).json({ message: 'Media saved to library.', media });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Could not save media.' });
  }
});

router.put('/media/:id', auth.requirePermission('manage_media'), async (req, res) => {
  try {
    const updates = {};
    ['title', 'folder', 'category', 'altText', 'description', 'url'].forEach(k => {
      if (req.body[k] !== undefined) updates[k] = String(req.body[k]).trim();
    });
    if (updates.url && !isValidUrlOrLocalPath(updates.url)) {
      return res.status(400).json({ message: 'Invalid media URL.' });
    }
    if (Array.isArray(req.body.tags)) {
      updates.tags = req.body.tags.map(t => String(t).trim()).filter(Boolean);
    }

    const media = await Media.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
    if (!media) return res.status(404).json({ message: 'Media not found.' });

    await logActivity({
      req,
      action: 'MEDIA_UPDATED',
      entityType: 'media',
      entityId: media._id,
      details: `Updated media "${media.title}".`
    });

    res.json({ message: 'Media updated.', media });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/media/:id', auth.requirePermission('manage_media'), async (req, res) => {
  try {
    const media = await Media.findByIdAndDelete(req.params.id);
    if (!media) return res.status(404).json({ message: 'Media not found.' });

    if (media.url && media.url.startsWith('/uploads/')) {
      const filePath = path.join(UPLOADS_DIR, path.basename(media.url));
      if (fs.existsSync(filePath)) {
        fs.unlink(filePath, () => {});
      }
    }

    await logActivity({
      req,
      action: 'MEDIA_DELETED',
      entityType: 'media',
      entityId: req.params.id,
      details: `Deleted media "${media.title}".`
    });

    res.json({ message: 'Media deleted.' });
  } catch (error) {
    res.status(500).json({ message: 'Could not delete media.' });
  }
});

// ============================================================
// 4 & 5. DYNAMIC PRODUCTS & SERVICES MANAGEMENT
// ============================================================
router.get('/items', auth.requireDashboardAccess, async (req, res) => {
  try {
    const { type, status, category, search } = req.query;
    const filter = {};
    if (status === 'published') filter.isAvailable = true;
    else if (status === 'archived' || status === 'draft') filter.status = status;
    if (category && category !== 'All') filter.category = category;
    if (search) {
      const safeSearch = String(search).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$and = [{
        $or: [
          { name: { $regex: safeSearch, $options: 'i' } },
          { sku: { $regex: safeSearch, $options: 'i' } },
          { description: { $regex: safeSearch, $options: 'i' } }
        ]
      }];
    }

    const productFilter = {
      ...filter,
      $and: [
        ...(filter.$and || []),
        { $or: [{ type: 'product' }, { type: { $exists: false } }] }
      ]
    };
    const sortOption = type === 'service' ? { displayOrder: 1, createdAt: -1 } : { createdAt: -1 };
    let items;
    if (type === 'service') {
      items = await Service.find(filter).sort(sortOption);
    } else if (type === 'product') {
      items = await Product.find(productFilter).sort(sortOption);
    } else {
      const [products, services] = await Promise.all([
        Product.find(productFilter).sort(sortOption),
        Service.find(filter).sort({ displayOrder: 1, createdAt: -1 })
      ]);
      items = [...products, ...services].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
    res.json({ items });
  } catch (error) {
    console.error('Admin item list error:', error.message);
    res.status(500).json({ message: 'Could not load listings.' });
  }
});

async function resolveCategoryLink(fields, itemType) {
  if (fields.categoryId) {
    const cat = await Category.findById(fields.categoryId);
    if (!cat) throw new Error('Selected collection or category was not found.');
    const allowedTypes = itemType === 'service' ? ['service'] : ['collection', 'product'];
    if (!allowedTypes.includes(cat.type)) {
      throw new Error(`Select a ${itemType === 'service' ? 'service' : 'product'} category.`);
    }
    fields.category = cat.matchKey || cat.name;
  } else if (fields.category) {
    const allowedTypes = itemType === 'service' ? ['service'] : ['collection', 'product'];
    const cat = await Category.findOne({
      type: { $in: allowedTypes },
      $or: [{ name: fields.category }, { matchKey: fields.category }, { slug: fields.category.toLowerCase() }]
    });
    if (!cat) throw new Error('Create and select a matching collection or category first.');
    fields.categoryId = cat._id;
  }
  if (fields.subcategoryId) {
    const sub = await Category.findById(fields.subcategoryId);
    if (!sub || (fields.categoryId && String(sub.parentCategory) !== String(fields.categoryId))) {
      throw new Error('Selected subcategory does not belong to the selected collection.');
    }
    fields.subcategory = sub.name;
  }
}

router.post('/items', auth.requireDashboardAccess, async (req, res) => {
  try {
    const fields = itemFields(req.body);
    const targetType = fields.type || 'product';
    if (!checkItemPermission(req, targetType)) {
      return res.status(403).json({ message: `Permission denied to manage ${targetType}s.` });
    }
    if (!fields.name || !fields.description) {
      return res.status(400).json({ message: 'Name and description are required.' });
    }
    if (fields.price === undefined) fields.price = 0;
    if (targetType === 'service') fields.stock = 0;
    await resolveCategoryLink(fields, targetType);

    const Model = targetType === 'service' ? Service : Product;
    const item = await Model.create(fields);

    await logActivity({
      req,
      action: targetType === 'service' ? 'SERVICE_CREATED' : 'PRODUCT_CREATED',
      entityType: targetType,
      entityId: item._id,
      details: `Created ${targetType} "${item.name}" (${item.status}).`
    });

    res.status(201).json({ message: `${targetType === 'service' ? 'Service' : 'Product'} created.`, item });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/items/:id', auth.requireDashboardAccess, async (req, res) => {
  try {
    const targetType = req.body.type;
    const Model = targetType === 'service' ? Service : Product;
    const existing = await Model.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Listing not found.' });

    const actualType = targetType || existing.type || 'product';
    if (targetType && targetType !== actualType) {
      return res.status(400).json({ message: 'A listing cannot be changed between product and service.' });
    }
    if (!checkItemPermission(req, actualType)) {
      return res.status(403).json({ message: `Permission denied to manage ${actualType}s.` });
    }

    const fields = itemFields(req.body);
    if (actualType === 'service') fields.stock = 0;
    await resolveCategoryLink(fields, actualType);
    fields.updatedAt = new Date();

    const item = await Model.findByIdAndUpdate(
      req.params.id,
      { $set: fields },
      { new: true, runValidators: true }
    );

    await logActivity({
      req,
      action: actualType === 'service' ? 'SERVICE_UPDATED' : 'PRODUCT_UPDATED',
      entityType: actualType,
      entityId: item._id,
      details: `Updated ${actualType} "${item.name}".`
    });

    res.json({ message: 'Listing updated.', item });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.post('/items/:id/duplicate', auth.requireDashboardAccess, async (req, res) => {
  try {
    const Model = req.query.type === 'service' ? Service : Product;
    const source = await Model.findById(req.params.id).lean();
    if (!source) return res.status(404).json({ message: 'Listing not found.' });

    const targetType = req.query.type === 'service' ? 'service' : 'product';
    if (!checkItemPermission(req, targetType)) {
      return res.status(403).json({ message: `Permission denied to duplicate ${targetType}s.` });
    }

    delete source._id;
    delete source.createdAt;
    delete source.updatedAt;
    source.name = `${source.name} (Copy)`;
    if (source.sku) source.sku = `${source.sku}-COPY-${Date.now().toString().slice(-4)}`;
    source.status = 'draft';
    source.isAvailable = false;

    const copy = await Model.create(source);

    await logActivity({
      req,
      action: targetType === 'service' ? 'SERVICE_DUPLICATED' : 'PRODUCT_DUPLICATED',
      entityType: targetType,
      entityId: copy._id,
      details: `Duplicated ${targetType} "${copy.name}".`
    });

    res.status(201).json({ message: 'Listing duplicated as draft.', item: copy });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/items/:id', auth.requireDashboardAccess, async (req, res) => {
  try {
    const targetType = req.query.type === 'service' ? 'service' : 'product';
    const Model = targetType === 'service' ? Service : Product;
    const existing = await Model.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Listing not found.' });

    if (!checkItemPermission(req, targetType)) {
      return res.status(403).json({ message: `Permission denied to delete ${targetType}s.` });
    }

    if (req.query.permanent === 'true') {
      await Model.findByIdAndDelete(req.params.id);
      await logActivity({
        req,
        action: targetType === 'service' ? 'SERVICE_DELETED' : 'PRODUCT_DELETED',
        entityType: targetType,
        entityId: req.params.id,
        details: `Permanently deleted ${targetType} "${existing.name}".`
      });
      return res.json({ message: 'Listing permanently deleted.' });
    }

    await Model.findByIdAndUpdate(
      req.params.id,
      { $set: { isAvailable: false, status: 'archived', updatedAt: new Date() } }
    );
    await logActivity({
      req,
      action: targetType === 'service' ? 'SERVICE_ARCHIVED' : 'PRODUCT_ARCHIVED',
      entityType: targetType,
      entityId: req.params.id,
      details: `Archived ${targetType} "${existing.name}".`
    });
    res.json({ message: 'Listing archived.' });
  } catch (error) {
    console.error('Admin delete error:', error.message);
    res.status(500).json({ message: 'Could not delete listing.' });
  }
});

// ============================================================
// 6. COLLECTIONS, CATEGORIES & TAGS
// ============================================================
function makeSlug(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function countLinkedListings(cat) {
  const names = [cat.name, cat.matchKey, cat.slug].filter(Boolean);
  const query = {
    $or: [
      { categoryId: cat._id },
      { subcategoryId: cat._id },
      { category: { $in: names } },
      { subcategory: { $in: names } }
    ]
  };
  const [products, services] = await Promise.all([
    Product.countDocuments(query),
    Service.countDocuments(query)
  ]);
  return products + services;
}

function isSafeSiteLink(value) {
  return /^(https?:\/\/|\/(?!\/)|[a-z0-9_-]+\.html(?:[?#]|$))/i.test(value);
}

router.get('/categories', auth.requireDashboardAccess, async (req, res) => {
  try {
    const categories = await Category.find()
      .populate('parentCategory', 'name slug')
      .sort({ order: 1, name: 1 });

    const withCounts = await Promise.all(categories.map(async c => {
      const obj = c.toObject();
      obj.listingCount = await countLinkedListings(c);
      return obj;
    }));

    res.json({ categories: withCounts });
  } catch (error) {
    res.status(500).json({ message: 'Could not load collections & categories.' });
  }
});

router.post('/categories', auth.requirePermission('manage_categories'), async (req, res) => {
  try {
    const {
      name, slug, matchKey, type, description, imageUrl, bannerUrl, thumbnailUrl,
      parentCategory, customUrl, isFeatured, showInNav, visibility, isActive,
      seoTitle, seoDescription, tags, order
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Collection / Category name is required.' });
    }

    const cleanSlug = makeSlug(slug || name);
    const cleanCustomUrl = (customUrl || '').trim();
    if (cleanCustomUrl && !isSafeSiteLink(cleanCustomUrl)) {
      return res.status(400).json({ message: 'Collection link must be a site-relative URL or use http:// or https://.' });
    }
    const vis = ['published', 'draft', 'hidden'].includes(visibility)
      ? visibility
      : (isActive === false ? 'hidden' : 'published');

    const cat = await Category.create({
      name: String(name).trim(),
      slug: cleanSlug,
      matchKey: matchKey ? String(matchKey).trim() : '',
      type: ['collection', 'product', 'service', 'media'].includes(type) ? type : 'collection',
      description: (description || '').trim(),
      imageUrl: (imageUrl || thumbnailUrl || bannerUrl || '').trim(),
      bannerUrl: (bannerUrl || '').trim(),
      thumbnailUrl: (thumbnailUrl || imageUrl || '').trim(),
      parentCategory: parentCategory || null,
      customUrl: cleanCustomUrl,
      isFeatured: Boolean(isFeatured),
      showInNav: showInNav !== false,
      visibility: vis,
      isActive: vis === 'published',
      seoTitle: (seoTitle || '').trim(),
      seoDescription: (seoDescription || '').trim(),
      tags: Array.isArray(tags) ? tags : [],
      order: Number(order) || 0
    });

    await logActivity({
      req,
      action: 'COLLECTION_CREATED',
      entityType: 'category',
      entityId: cat._id,
      details: `Created ${cat.type} "${cat.name}" (${cat.visibility}).`
    });

    res.status(201).json({ message: 'Collection / Category created.', category: cat });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Could not create collection.' });
  }
});

router.patch('/categories/reorder', auth.requirePermission('manage_categories'), async (req, res) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    await Promise.all(items.map(entry =>
      Category.findByIdAndUpdate(entry.id, { $set: { order: Number(entry.order) || 0, updatedAt: new Date() } })
    ));

    await logActivity({
      req,
      action: 'COLLECTIONS_REORDERED',
      entityType: 'category',
      details: `Reordered ${items.length} collections/categories.`
    });

    res.json({ message: 'Display order updated.' });
  } catch (error) {
    res.status(400).json({ message: 'Could not update display order.' });
  }
});

router.post('/categories/:id/duplicate', auth.requirePermission('manage_categories'), async (req, res) => {
  try {
    const source = await Category.findById(req.params.id).lean();
    if (!source) return res.status(404).json({ message: 'Collection not found.' });

    delete source._id;
    delete source.createdAt;
    delete source.updatedAt;
    source.name = `${source.name} (Copy)`;
    source.slug = `${source.slug}-copy-${Date.now().toString().slice(-4)}`;
    source.matchKey = '';
    source.visibility = 'draft';
    source.isActive = false;

    const copy = await Category.create(source);

    await logActivity({
      req,
      action: 'COLLECTION_DUPLICATED',
      entityType: 'category',
      entityId: copy._id,
      details: `Duplicated collection "${copy.name}".`
    });

    res.status(201).json({ message: 'Collection duplicated as draft.', category: copy });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/categories/:id', auth.requirePermission('manage_categories'), async (req, res) => {
  try {
    const existing = await Category.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Collection not found.' });

    const updates = { updatedAt: new Date() };
    if (req.body.name !== undefined && String(req.body.name).trim()) {
      updates.name = String(req.body.name).trim();
    }
    if (req.body.slug !== undefined && String(req.body.slug).trim()) {
      updates.slug = makeSlug(req.body.slug);
    } else if (updates.name && !existing.matchKey) {
      updates.slug = makeSlug(updates.name);
    }

    ['matchKey', 'description', 'imageUrl', 'bannerUrl', 'thumbnailUrl', 'customUrl', 'seoTitle', 'seoDescription'].forEach(k => {
      if (req.body[k] !== undefined) updates[k] = String(req.body[k]).trim();
    });
    if (updates.customUrl && !isSafeSiteLink(updates.customUrl)) {
      return res.status(400).json({ message: 'Collection link must be a site-relative URL or use http:// or https://.' });
    }

    if (req.body.type && ['collection', 'product', 'service', 'media'].includes(req.body.type)) {
      updates.type = req.body.type;
    }
    if (req.body.parentCategory !== undefined) {
      updates.parentCategory = req.body.parentCategory && req.body.parentCategory !== req.params.id
        ? req.body.parentCategory
        : null;
    }
    if (Array.isArray(req.body.tags)) updates.tags = req.body.tags;
    if (req.body.isFeatured !== undefined) updates.isFeatured = Boolean(req.body.isFeatured);
    if (req.body.showInNav !== undefined) updates.showInNav = Boolean(req.body.showInNav);
    if (req.body.order !== undefined) updates.order = Number(req.body.order) || 0;

    if (req.body.visibility && ['published', 'draft', 'hidden'].includes(req.body.visibility)) {
      updates.visibility = req.body.visibility;
      updates.isActive = req.body.visibility === 'published';
    } else if (req.body.isActive !== undefined) {
      updates.isActive = Boolean(req.body.isActive);
      updates.visibility = updates.isActive ? 'published' : 'hidden';
    }

    const cat = await Category.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });

    // Keep products linked by categoryId synced if category name changed and no legacy matchKey exists
    if (updates.name && !cat.matchKey) {
      await Promise.all([
        Product.updateMany({ categoryId: cat._id }, { $set: { category: cat.name } }),
        Service.updateMany({ categoryId: cat._id }, { $set: { category: cat.name } })
      ]);
    }

    await logActivity({
      req,
      action: 'COLLECTION_UPDATED',
      entityType: 'category',
      entityId: cat._id,
      details: `Updated collection "${cat.name}" (${cat.visibility}).`
    });

    res.json({ message: 'Collection updated.', category: cat });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/categories/:id', auth.requirePermission('manage_categories'), async (req, res) => {
  try {
    const cat = await Category.findById(req.params.id);
    if (!cat) return res.status(404).json({ message: 'Collection not found.' });

    const childCount = await Category.countDocuments({ parentCategory: cat._id });
    if (childCount > 0) {
      return res.status(409).json({
        message: `Cannot delete "${cat.name}" because it has ${childCount} nested subcategor${childCount === 1 ? 'y' : 'ies'}. Remove or move them first.`,
        childCount
      });
    }

    const listingCount = await countLinkedListings(cat);
    const reassignTo = req.query.reassignTo || req.body?.reassignTo;

    if (listingCount > 0) {
      if (!reassignTo) {
        return res.status(409).json({
          message: `Cannot delete "${cat.name}" because ${listingCount} listing(s) are assigned to it. Please reassign them first.`,
          listingCount,
          requiresReassignment: true
        });
      }
      if (reassignTo === String(cat._id)) {
        return res.status(400).json({ message: 'Cannot reassign listings to the category being deleted.' });
      }
      const targetCat = await Category.findById(reassignTo);
      if (!targetCat) {
        return res.status(404).json({ message: 'Target reassignment category not found.' });
      }

      const oldNames = [cat.name, cat.matchKey, cat.slug].filter(Boolean);
      const targetName = targetCat.matchKey || targetCat.name;
      await Promise.all([
        Product.updateMany(
          { $or: [{ categoryId: cat._id }, { category: { $in: oldNames } }] },
          { $set: { categoryId: targetCat._id, category: targetName } }
        ),
        Service.updateMany(
          { $or: [{ categoryId: cat._id }, { category: { $in: oldNames } }] },
          { $set: { categoryId: targetCat._id, category: targetName } }
        ),
        Product.updateMany(
          { $or: [{ subcategoryId: cat._id }, { subcategory: { $in: oldNames } }] },
          { $set: { subcategoryId: null, subcategory: '' } }
        ),
        Service.updateMany(
          { $or: [{ subcategoryId: cat._id }, { subcategory: { $in: oldNames } }] },
          { $set: { subcategoryId: null, subcategory: '' } }
        )
      ]);
    }

    await Category.findByIdAndDelete(req.params.id);

    await logActivity({
      req,
      action: 'COLLECTION_DELETED',
      entityType: 'category',
      entityId: req.params.id,
      details: `Deleted collection "${cat.name}"${listingCount > 0 ? ` (reassigned ${listingCount} listings)` : ''}.`
    });

    res.json({ message: 'Collection deleted safely.' });
  } catch (error) {
    res.status(500).json({ message: 'Could not delete collection.' });
  }
});

// ============================================================
// 7. WEBSITE CONTENT & SETTINGS EDITOR
// ============================================================
router.get('/content', auth.requireDashboardAccess, async (req, res) => {
  try {
    const content = await ensureDefaultContent();
    res.json({ content });
  } catch (error) {
    res.status(500).json({ message: 'Could not load site content.' });
  }
});

router.put('/content', auth.requireDashboardAccess, async (req, res) => {
  try {
    const allowedContentKeys = [
      'announcement', 'heroSlides', 'aboutUs', 'companyInfo',
      'testimonials', 'announcements', 'galleries', 'footer', 'socialLinks'
    ];
    const allowedSettingsKeys = ['branding', 'settings'];

    const updates = { updatedAt: new Date(), updatedBy: req.userId };
    let touchesContent = false;
    let touchesSettings = false;

    allowedContentKeys.forEach(k => {
      if (req.body[k] !== undefined) {
        updates[k] = req.body[k];
        touchesContent = true;
      }
    });

    allowedSettingsKeys.forEach(k => {
      if (req.body[k] !== undefined) {
        updates[k] = req.body[k];
        touchesSettings = true;
      }
    });

    if (touchesContent && !hasPermission(req.user, 'manage_content')) {
      return res.status(403).json({ message: 'Permission denied: manage_content required.' });
    }
    if (touchesSettings && !hasPermission(req.user, 'manage_settings')) {
      return res.status(403).json({ message: 'Permission denied: manage_settings required.' });
    }

    await ensureDefaultContent();
    const content = await SiteContent.findOneAndUpdate(
      { key: 'main' },
      { $set: updates },
      { new: true }
    );

    const changedSections = Object.keys(updates).filter(k => !['updatedAt', 'updatedBy'].includes(k));
    await logActivity({
      req,
      action: touchesSettings ? 'SETTINGS_UPDATED' : 'CONTENT_UPDATED',
      entityType: touchesSettings ? 'settings' : 'content',
      entityId: content._id,
      details: `Updated website sections: ${changedSections.join(', ')}.`
    });

    res.json({ message: 'Website content saved and synced live!', content });
  } catch (error) {
    console.error('Content update error:', error.message);
    res.status(400).json({ message: error.message || 'Could not update content.' });
  }
});

// ============================================================
// 8. ACTIVITY LOGS
// ============================================================
router.get('/logs', auth.requirePermission('view_logs'), async (req, res) => {
  try {
    const { entityType, search, limit = 100 } = req.query;
    const filter = {};
    if (entityType && entityType !== 'all') filter.entityType = entityType;
    if (search) {
      filter.$or = [
        { userName: { $regex: search, $options: 'i' } },
        { userEmail: { $regex: search, $options: 'i' } },
        { action: { $regex: search, $options: 'i' } },
        { details: { $regex: search, $options: 'i' } }
      ];
    }

    const logs = await ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(limit) || 100, 300));
    res.json({ logs });
  } catch (error) {
    res.status(500).json({ message: 'Could not load activity logs.' });
  }
});

module.exports = router;
