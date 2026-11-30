// routes/products.js
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Product = require('../models/Product');
const Service = require('../models/Service');
const Category = require('../models/Category');

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/products
router.get('/', async (req, res) => {
  try {
    const { type, category, collection, subcategory, search, sort } = req.query;

    const query = {
      $and: [
        {
          $or: [
            { status: 'published', isAvailable: true },
            { status: { $exists: false }, isAvailable: true }
          ]
        }
      ]
    };

    if (type === 'service') {
      query.$and.push({ type: 'service' });
    } else {
      query.$and.push({ $or: [{ type: 'product' }, { type: { $exists: false } }] });
    }

    const requestedCat = String(collection || category || '').trim().slice(0, 120);
    if (requestedCat && requestedCat !== 'All') {
      const catOr = [
        { slug: requestedCat.toLowerCase() },
        { name: new RegExp(`^${escapeRegex(requestedCat)}$`, 'i') },
        { matchKey: new RegExp(`^${escapeRegex(requestedCat)}$`, 'i') }
      ];
      if (mongoose.Types.ObjectId.isValid(requestedCat)) {
        catOr.push({ _id: requestedCat });
      }

      const allowedCategoryTypes = type === 'service' ? ['service'] : ['collection', 'product'];
      const matchedCat = await Category.findOne({
        $and: [
          { $or: catOr },
          { $or: [{ type: { $in: allowedCategoryTypes } }, { type: { $exists: false } }] }
        ]
      });
      const prodOr = [{ category: new RegExp(`^${escapeRegex(requestedCat)}$`, 'i') }];

      if (matchedCat) {
        if (matchedCat.isActive === false || matchedCat.visibility === 'draft' || matchedCat.visibility === 'hidden') {
          return res.json({ count: 0, products: [] });
        }
        // Include child subcategories when browsing a parent collection
        const childCats = await Category.find({
          parentCategory: matchedCat._id,
          type: { $in: allowedCategoryTypes },
          isActive: true,
          $or: [{ visibility: 'published' }, { visibility: { $exists: false } }]
        });
        const allCatIds = [matchedCat._id, ...childCats.map(c => c._id)];
        const allNames = [matchedCat.name, matchedCat.matchKey, matchedCat.slug, ...childCats.flatMap(c => [c.name, c.matchKey, c.slug])]
          .filter(Boolean);

        prodOr.push({ categoryId: { $in: allCatIds } });
        prodOr.push({ subcategoryId: { $in: allCatIds } });
        allNames.forEach(n => {
          prodOr.push({ category: new RegExp(`^${escapeRegex(n)}$`, 'i') });
          prodOr.push({ subcategory: new RegExp(`^${escapeRegex(n)}$`, 'i') });
        });
      }

      query.$and.push({ $or: prodOr });
    }

    if (subcategory) {
      query.$and.push({
        $or: [
          { subcategory: new RegExp(`^${escapeRegex(subcategory)}$`, 'i') },
          { category: new RegExp(`^${escapeRegex(subcategory)}$`, 'i') }
        ]
      });
    }

    if (search) {
      const safeSearch = escapeRegex(String(search).slice(0, 100));
      query.$and.push({
        $or: [
          { name: { $regex: safeSearch, $options: 'i' } },
          { description: { $regex: safeSearch, $options: 'i' } },
          { category: { $regex: safeSearch, $options: 'i' } },
          { tags: { $regex: safeSearch, $options: 'i' } }
        ]
      });
    }

    let sortOption = type === 'service' ? { displayOrder: 1, createdAt: -1 } : { createdAt: -1 };
    if (sort === 'price_low') sortOption = { price: 1 };
    if (sort === 'price_high') sortOption = { price: -1 };
    if (sort === 'rating') sortOption = { rating: -1 };

    const Model = type === 'service' ? Service : Product;
    const products = await Model.find(query).sort(sortOption);

    res.json({
      count: products.length,
      products
    });
  } catch (error) {
    console.error('Products error:', error.message);
    res.status(500).json({ message: 'Could not fetch products' });
  }
});

// GET /api/products/categories
router.get('/categories', async (req, res) => {
  try {
    const published = await Category.find({
      type: { $in: ['collection', 'product'] },
      isActive: true,
      $or: [{ visibility: 'published' }, { visibility: { $exists: false } }]
    }).sort({ order: 1, name: 1 });

    if (published.length > 0) {
      return res.json({ categories: ['All', ...published.map(c => c.name)] });
    }

    const categories = await Product.distinct('category', {
      isAvailable: true,
      $or: [{ type: 'product' }, { type: { $exists: false } }]
    });
    res.json({ categories: ['All', ...categories] });
  } catch (error) {
    res.status(500).json({ message: 'Could not fetch categories' });
  }
});

// GET /api/products/:id
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: 'Product not found' });
    }
    const publicFilter = {
      _id: req.params.id,
      $or: [
        { status: 'published', isAvailable: true },
        { status: { $exists: false }, isAvailable: true }
      ]
    };
    const Model = req.query.type === 'service' ? Service : Product;
    let product = await Model.findOne(publicFilter);
    if (!product && !req.query.type) {
      product = await Service.findOne(publicFilter);
    }
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ product });
  } catch (error) {
    res.status(500).json({ message: 'Could not fetch product' });
  }
});

module.exports = router;
