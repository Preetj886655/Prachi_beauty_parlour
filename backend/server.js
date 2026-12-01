// =============================================
// PRACHI BEAUTY SHOP - MAIN SERVER
// =============================================
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();

// ---- CORS — ALLOW FRONTEND TO CALL THIS BACKEND ----
const envFrontendUrls = (process.env.FRONTEND_URL || '')
  .split(',')
  .map(u => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(cors({
  origin: [
    'http://localhost:5500',
    'http://127.0.0.1:5500',
    'http://localhost:3000',
    'https://prachi-beauty-parlour.vercel.app',
    /^https:\/\/prachi-beauty-parlour(-[a-z0-9-]+)?\.vercel\.app$/,
    'https://ecom-websites-preet.onrender.com',
    ...envFrontendUrls,
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
  ],
  credentials: true
}));

// ---- BODY PARSERS ----
app.use(express.json({ limit: '22mb' }));
app.use(express.urlencoded({ extended: true, limit: '22mb' }));

// ---- STATIC UPLOADS (PERSISTENT LOCAL MEDIA STORAGE FALLBACK) ----
app.use('/uploads', (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(path.join(__dirname, 'uploads')));

// ---- DATABASE CONNECTION ----
mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('✅ MongoDB connected successfully!');
    await migrateLegacyServices();
    await seedProducts();
    await seedCategories();
    const { ensureDefaultContent } = require('./routes/content');
    await ensureDefaultContent();
    await seedHomepageShowcase();
  })
  .catch(err => {
    console.error('❌ MongoDB connection error:', err.message);
  });

async function migrateLegacyServices() {
  const Product = require('./models/Product');
  const Service = require('./models/Service');
  const legacyServices = await Product.find({ type: 'service' }).lean();
  if (legacyServices.length === 0) return;

  for (const legacy of legacyServices) {
    const { _id, __v, ...fields } = legacy;
    await Service.updateOne(
      { _id },
      { $set: { ...fields, type: 'service' } },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
  }

  await Product.deleteMany({ _id: { $in: legacyServices.map(item => item._id) }, type: 'service' });
  console.log(`✅ Migrated ${legacyServices.length} legacy service(s) to the services collection.`);
}

async function seedHomepageShowcase() {
  const SiteContent = require('./models/SiteContent');
  const Product = require('./models/Product');
  const Service = require('./models/Service');
  const Category = require('./models/Category');
  const version = 'bridal-showcase-2026-11';
  const content = await SiteContent.findOne({ key: 'main' });
  if (!content || content.showcaseSeedVersion === version) return;

  const newSlides = [
    {
      badge: 'The Bridal Edit',
      title: 'A Bridal Look Made Entirely Yours',
      subtitle: 'Celebrate your most cherished moments with handcrafted couture, signature makeup, and thoughtful styling.',
      imageUrl: 'assets/images/bridal-editorial-1.png',
      ctaText: 'Explore Collection',
      ctaLink: 'product.html',
      secondaryText: 'Discover Services',
      secondaryLink: 'services.html'
    },
    {
      badge: 'The Atelier Experience',
      title: 'Your Moment, Beautifully Remembered',
      subtitle: 'From the first brushstroke to the final detail, our artists make your wedding-day look feel like you.',
      imageUrl: 'assets/images/bridal-editorial-2.png',
      ctaText: 'Explore Services',
      ctaLink: 'services.html',
      secondaryText: 'Meet the Atelier',
      secondaryLink: 'contact.html'
    },
    {
      badge: 'Heirloom Craft',
      title: 'Tradition Woven Into Every Detail',
      subtitle: 'Discover rich colours, intricate embroidery, and timeless Indian craftsmanship for your celebration.',
      imageUrl: 'assets/images/bridal-editorial-3.png',
      ctaText: 'Shop the Collection',
      ctaLink: 'product.html?category=Sarees',
      secondaryText: 'View Categories',
      secondaryLink: 'Category.html'
    },
    {
      badge: 'Made for Your Milestones',
      title: 'A Little Extra Magic for Your Big Day',
      subtitle: 'Find your perfect finishing touches with personal advice from our bridal styling team.',
      imageUrl: 'assets/images/bridal-editorial-4.png',
      ctaText: 'Book a Consultation',
      ctaLink: 'services.html',
      secondaryText: 'Contact Us',
      secondaryLink: 'contact.html'
    }
  ];
  const existingSlideUrls = new Set((content.heroSlides || []).map(slide => slide.imageUrl));
  content.heroSlides.push(...newSlides.filter(slide => !existingSlideUrls.has(slide.imageUrl)));

  const sareeCategory = await Category.findOne({
    type: { $in: ['collection', 'product'] },
    $or: [{ slug: 'sarees' }, { matchKey: 'Sarees' }, { name: 'Banarasi Sarees' }]
  });
  const sareeName = sareeCategory ? (sareeCategory.matchKey || sareeCategory.name) : 'Sarees';
  const sareeProducts = [
    {
      sku: 'PRC-SAR-007',
      name: 'Ruby Zari Bridal Saree',
      description: 'A celebratory ruby-red drape with ornate gold-inspired detailing, selected for wedding ceremonies and receptions.',
      price: 8499,
      originalPrice: 10999,
      category: sareeName,
      categoryId: sareeCategory?._id,
      imageUrl: 'assets/images/bridal-editorial-1.png',
      stock: 12,
      rating: 4.8,
      sizes: ['Free Size'],
      colors: ['Ruby Red', 'Antique Gold'],
      isFeatured: true,
      status: 'published'
    },
    {
      sku: 'PRC-SAR-008',
      name: 'Emerald Heritage Weave Saree',
      description: 'A rich jewel-toned festive saree inspired by heirloom Indian weaving and traditional bridal styling.',
      price: 7299,
      originalPrice: 9499,
      category: sareeName,
      categoryId: sareeCategory?._id,
      imageUrl: 'assets/images/bridal-editorial-3.png',
      stock: 9,
      rating: 4.7,
      sizes: ['Free Size'],
      colors: ['Emerald', 'Red', 'Gold'],
      isFeatured: true,
      status: 'published'
    },
    {
      sku: 'PRC-SAR-009',
      name: 'Rose Gold Celebration Saree',
      description: 'An elegant rose and gold occasion drape with a soft, luminous finish for festive gatherings.',
      price: 6299,
      originalPrice: 7999,
      category: sareeName,
      categoryId: sareeCategory?._id,
      imageUrl: 'assets/images/bridal-editorial-4.png',
      stock: 14,
      rating: 4.6,
      sizes: ['Free Size'],
      colors: ['Rose', 'Gold'],
      isFeatured: true,
      status: 'published'
    }
  ];

  for (const product of sareeProducts) {
    if (!(await Product.exists({ sku: product.sku }))) await Product.create(product);
  }

  const serviceCategory = await Category.findOne({ type: 'service', slug: 'bridal-makeup' });
  const services = [
    {
      sku: 'PRC-SVC-101',
      name: 'Signature Bridal Makeup',
      description: 'A personalized bridal makeup session with a look consultation, long-wear application, and finishing touches.',
      category: serviceCategory?.name || 'Bridal Makeup',
      categoryId: serviceCategory?._id,
      price: 8500,
      pricingLabel: 'Packages from ₹8,500',
      imageUrl: 'assets/images/bridal-editorial-2.png',
      bookingLink: 'contact.html',
      features: ['Personal look consultation', 'Long-wear bridal finish', 'Lashes and final touch-up'],
      displayOrder: 1,
      status: 'published'
    },
    {
      sku: 'PRC-SVC-102',
      name: 'Bridal Hair & Dupatta Draping',
      description: 'Complete your wedding look with a tailored hairstyle and careful dupatta or saree draping.',
      category: serviceCategory?.name || 'Bridal Styling',
      categoryId: serviceCategory?._id,
      price: 4500,
      pricingLabel: 'Packages from ₹4,500',
      imageUrl: 'assets/images/bridal-editorial-4.png',
      bookingLink: 'contact.html',
      features: ['Hairstyle planning', 'Traditional or contemporary draping', 'Jewellery placement assistance'],
      displayOrder: 2,
      status: 'published'
    },
    {
      sku: 'PRC-SVC-103',
      name: 'Personal Bridal Styling Consultation',
      description: 'One-to-one guidance to coordinate your outfit, jewellery, colours, and ceremony looks.',
      category: serviceCategory?.name || 'Bridal Styling',
      categoryId: serviceCategory?._id,
      price: 2500,
      pricingLabel: 'Consultations from ₹2,500',
      imageUrl: 'assets/images/bridal-editorial-1.png',
      bookingLink: 'contact.html',
      features: ['Outfit and colour guidance', 'Jewellery pairing', 'Personalized ceremony look plan'],
      displayOrder: 3,
      status: 'published'
    }
  ];

  for (const service of services) {
    if (!(await Service.exists({ sku: service.sku }))) await Service.create(service);
  }

  content.showcaseSeedVersion = version;
  await content.save();
  console.log('✅ Added the bridal homepage showcase and starter saree/service listings.');
}

// ---- API ROUTES ----
app.use('/api/auth',     require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/content',  require('./routes/content'));
app.use('/api/admin',    require('./routes/admin'));
app.use('/api/cart',     require('./routes/cart'));
app.use('/api/orders',   require('./routes/orders'));

// ---- HEALTH CHECK ----
app.get('/', (req, res) => {
  res.json({
    message: '🌸 Prachi Beauty Shop API is running!',
    status: 'ok',
    frontend: 'https://prachi-beauty-parlour.vercel.app',
    endpoints: {
      auth:     '/api/auth',
      products: '/api/products',
      content:  '/api/content',
      admin:    '/api/admin',
      cart:     '/api/cart',
      orders:   '/api/orders'
    }
  });
});

// ---- 404 HANDLER ----
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.originalUrl} not found` });
});

// ---- ERROR HANDLER ----
app.use((err, req, res, next) => {
  console.error('Server error:', err.message);
  res.status(500).json({ message: 'Something went wrong on the server' });
});

// ---- START SERVER ----
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🚀 Server running at http://localhost:${PORT}`);
  console.log(`🌐 Frontend allowed: https://prachi-beauty-parlour.vercel.app\n`);
});

// ---- SEED SAMPLE PRODUCTS (only if DB empty) ----
async function seedProducts() {
  const Product = require('./models/Product');
  const count = await Product.countDocuments();
  if (count > 0) return;

  const sampleProducts = [
    {
      sku: 'PRC-LEH-001',
      name: 'Bridal Lehenga - Rose Gold',
      description: 'Stunning rose gold bridal lehenga with intricate zari work. Perfect for wedding ceremonies.',
      price: 15999, originalPrice: 22000,
      category: 'Lehengas',
      imageUrl: 'https://manyavar.scene7.com/is/image/manyavar/WLP_Curate_T1_D_27-03-2025-06-55?$WT_MLP%2FWLP_CurateLook_D$',
      stock: 10, rating: 4.8, status: 'published'
    },
    {
      sku: 'PRC-SAR-002',
      name: 'Designer Saree - Navy Blue',
      description: 'Elegant navy blue silk saree with golden border. Ideal for festive occasions.',
      price: 4599, originalPrice: 6500,
      category: 'Sarees',
      imageUrl: 'https://www.manyavar.com/on/demandware.static/-/Library-Sites-ManyavarSharedLibrary/default/dw1b049f60/styledbymanyavar/STYLED_BY_MOHEY_Landing_D.jpg',
      stock: 25, rating: 4.5, status: 'published'
    },
    {
      sku: 'PRC-SUI-003',
      name: 'Anarkali Suit - Mint Green',
      description: 'Flowy mint green anarkali suit with embroidered dupatta. Light and breathable fabric.',
      price: 3299, originalPrice: 4800,
      category: 'Suits',
      imageUrl: 'https://yashwinibeautyparlour.in/images/slider-bg.jpg',
      stock: 15, rating: 4.3, status: 'published'
    },
    {
      sku: 'PRC-ACC-004',
      name: 'Wedding Dupatta - Red & Gold',
      description: 'Traditional red and gold dupatta with heavy embroidery. Pairs well with any bridal outfit.',
      price: 1899, originalPrice: 2500,
      category: 'Accessories',
      imageUrl: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTe1R3Qo7BKO021XDz0IxJQV6WC5vmh_4PW2g&s',
      stock: 30, rating: 4.6, status: 'published'
    },
    {
      sku: 'PRC-LEH-005',
      name: 'Sharara Set - Peach',
      description: 'Gorgeous peach sharara set with mirror work. Trendy and comfortable for all functions.',
      price: 5499, originalPrice: 7800,
      category: 'Lehengas',
      imageUrl: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRgIbSXn06MFxQigzxOJDXHJeRhUXL9fYM15rZIA8dZNDlLeJCpmxfnjaiOsfjwvIk2zwA&usqp=CAU',
      stock: 8, rating: 4.7, status: 'published'
    },
    {
      sku: 'PRC-KUR-006',
      name: 'Silk Kurti - Magenta',
      description: 'Pure silk kurti in vibrant magenta with subtle golden print. Perfect for daily festive wear.',
      price: 1299, originalPrice: 1800,
      category: 'Kurtis',
      imageUrl: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTe1R3Qo7BKO021XDz0IxJQV6WC5vmh_4PW2g&s',
      stock: 40, rating: 4.2, status: 'published'
    }
  ];

  await Product.insertMany(sampleProducts);
  console.log('🌱 Sample products seeded to database!');
}

async function seedCategories() {
  const Category = require('./models/Category');
  const defaults = [
    {
      name: 'Bridal Lehengas',
      slug: 'lehengas',
      matchKey: 'Lehengas',
      type: 'collection',
      description: 'Hand-embroidered bridal & festive lehengas',
      imageUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=800&auto=format&fit=crop',
      thumbnailUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=800&auto=format&fit=crop',
      isFeatured: true,
      showInNav: true,
      visibility: 'published',
      isActive: true,
      order: 1
    },
    {
      name: 'Banarasi Sarees',
      slug: 'sarees',
      matchKey: 'Sarees',
      type: 'collection',
      description: 'Pure Banarasi & designer silk sarees',
      imageUrl: 'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?q=80&w=800&auto=format&fit=crop',
      thumbnailUrl: 'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?q=80&w=800&auto=format&fit=crop',
      isFeatured: true,
      showInNav: true,
      visibility: 'published',
      isActive: true,
      order: 2
    },
    {
      name: 'Anarkali Suits',
      slug: 'suits',
      matchKey: 'Suits',
      type: 'collection',
      description: 'Anarkali & sharara couture ensembles',
      imageUrl: 'https://images.unsplash.com/photo-1594552072238-b8a33785b261?q=80&w=800&auto=format&fit=crop',
      thumbnailUrl: 'https://images.unsplash.com/photo-1594552072238-b8a33785b261?q=80&w=800&auto=format&fit=crop',
      isFeatured: true,
      showInNav: true,
      visibility: 'published',
      isActive: true,
      order: 3
    },
    {
      name: 'Festive Kurtis',
      slug: 'kurtis',
      matchKey: 'Kurtis',
      type: 'collection',
      description: 'Festive & everyday silk kurtis',
      imageUrl: 'https://images.unsplash.com/photo-1567401893414-76b7b1e5a7a5?q=80&w=800&auto=format&fit=crop',
      thumbnailUrl: 'https://images.unsplash.com/photo-1567401893414-76b7b1e5a7a5?q=80&w=800&auto=format&fit=crop',
      isFeatured: true,
      showInNav: true,
      visibility: 'published',
      isActive: true,
      order: 4
    },
    {
      name: 'Kundan Jewels',
      slug: 'accessories',
      matchKey: 'Accessories',
      type: 'collection',
      description: 'Kundan jewels & bridal dupattas',
      imageUrl: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?q=80&w=800&auto=format&fit=crop',
      thumbnailUrl: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?q=80&w=800&auto=format&fit=crop',
      isFeatured: true,
      showInNav: true,
      visibility: 'published',
      isActive: true,
      order: 5
    },
    { name: 'Bridal Makeup', slug: 'bridal-makeup', type: 'service', description: 'Signature HD & airbrush bridal artistry', showInNav: false, visibility: 'published', isActive: true, order: 1 },
    { name: 'Hair & Styling', slug: 'hair-styling', type: 'service', description: 'Bridal hairstyling, draping & floral decor', showInNav: false, visibility: 'published', isActive: true, order: 2 },
    { name: 'Pre-Bridal Rituals', slug: 'pre-bridal-rituals', type: 'service', description: 'Luxury facials, skincare & spa packages', showInNav: false, visibility: 'published', isActive: true, order: 3 }
  ];

  const count = await Category.countDocuments();
  if (count === 0) {
    await Category.insertMany(defaults);
    console.log('🏷️ Default collections & categories seeded!');
    return;
  }

  // Ensure legacy seeded categories (without images or matchKey) stay compatible without overwriting user edits
  for (const def of defaults) {
    if (def.type !== 'collection') continue;
    const legacy = await Category.findOne({ slug: def.slug, type: 'product' });
    if (legacy && !legacy.imageUrl) {
      legacy.name = def.name;
      legacy.matchKey = def.matchKey;
      legacy.type = 'collection';
      legacy.imageUrl = def.imageUrl;
      legacy.thumbnailUrl = def.thumbnailUrl;
      legacy.isFeatured = true;
      legacy.showInNav = true;
      legacy.visibility = 'published';
      await legacy.save();
    }
  }
}
