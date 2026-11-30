// routes/content.js
// Public routes for dynamic website content, collections & navigation tree
const express = require('express');
const router = express.Router();
const SiteContent = require('../models/SiteContent');
const Category = require('../models/Category');

const DEFAULT_CONTENT = {
  key: 'main',
  announcement: {
    text: 'Free Insured Express Delivery · Bridal & Festive Edit 2026',
    enabled: true
  },
  branding: {
    siteName: 'PRACHI',
    tagline: 'Haute Couture',
    logoUrl: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTe1R3Qo7BKO021XDz0IxJQV6WC5vmh_4PW2g&s'
  },
  heroSlides: [
    {
      badge: 'Haute Couture · Season 2026',
      title: 'Timeless Elegance, Handcrafted For You',
      subtitle: 'Immerse yourself in artisanal luxury. Hand-embroidered bridal lehengas, pure mulberry silk sarees, and regal ceremonial ensembles curated for your most cherished milestones.',
      imageUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=1600&auto=format&fit=crop',
      ctaText: 'Explore Collection',
      ctaLink: 'product.html',
      secondaryText: 'View Categories',
      secondaryLink: 'Category.html'
    },
    {
      badge: 'Royal Banarasi Silk',
      title: 'Heritage Weaves & Festive Couture',
      subtitle: 'Pure zari Banarasi sarees and handloom drapes crafted by master weavers for timeless celebrations.',
      imageUrl: 'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?q=80&w=1600&auto=format&fit=crop',
      ctaText: 'Shop Sarees',
      ctaLink: 'product.html?category=Sarees',
      secondaryText: 'Book Consultation',
      secondaryLink: 'services.html'
    },
    {
      badge: 'Bridal Salon & Atelier',
      title: 'Bespoke Bridal Styling & Makeup',
      subtitle: 'Complete bridal makeover packages, pre-bridal rituals, and custom couture fittings tailored to you.',
      imageUrl: 'https://images.unsplash.com/photo-1594552072238-b8a33785b261?q=80&w=1600&auto=format&fit=crop',
      ctaText: 'Explore Services',
      ctaLink: 'services.html',
      secondaryText: 'Contact Atelier',
      secondaryLink: 'contact.html'
    }
  ],
  aboutUs: {
    eyebrow: 'Atelier Experience',
    heading: 'Visit Our Bridal Salon',
    description: 'Looking for a bespoke wedding lehenga or specialized bridal consultation? Our master artisans and stylists are at your service for personal appointments and custom styling.',
    imageUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?q=80&w=900&auto=format&fit=crop',
    ctaText: 'Connect with Stylists',
    ctaLink: 'contact.html',
    highlights: [
      'Certified pure zari & mulberry silk handloom',
      'Bespoke custom bridal fitting & tailoring',
      'Signature bridal & party makeup artistry'
    ]
  },
  companyInfo: {
    name: 'Prachi Beauty Parlour & Haute Couture',
    address: '1st Floor, Sulempur Bazar, Badlapur, Jaunpur, Uttar Pradesh, 222125, India',
    phone: '+91 9839903560',
    email: 'concierge@prachibeautyparlour.com',
    hours: 'Mon – Sat: 10:00 AM – 8:00 PM',
    mapEmbedUrl: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d18412.30383084544!2d82.41558736012172!3d25.867554756626443!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39906ded400a773b%3A0xc06262cfebcd9206!2sSulempur%20Bazar!5e0!3m2!1sen!2sin!4v1748743612031!5m2!1sen!2sin'
  },
  testimonials: [
    {
      name: 'Ananya Verma',
      role: 'Bridal Client',
      quote: 'My rose gold bridal lehenga and reception makeup were beyond dreamy. Every detail felt bespoke and royal.',
      rating: 5,
      avatarUrl: ''
    },
    {
      name: 'Sneha Tiwari',
      role: 'Festive Patron',
      quote: 'Authentic Banarasi silk sarees with impeccable finishing. Their stylists helped me pick the perfect trousseau.',
      rating: 5,
      avatarUrl: ''
    }
  ],
  announcements: [
    {
      title: 'Bridal & Festive Edit 2026 Now Open',
      content: 'Book private bridal consultations and explore our newly arrived zari lehengas and silk drapes.',
      date: '2026-11-01',
      isActive: true
    }
  ],
  galleries: [],
  footer: {
    description: 'Luxury bridal couture, royal silk saris, and handcrafted ceremonial jewelry celebrating Indian heritage with contemporary high-converting design.',
    copyright: '© 2026 Prachi Beauty Parlour & Haute Couture. All rights reserved.',
    quickLinks: []
  },
  socialLinks: [
    { platform: 'YouTube', label: 'YouTube', url: 'https://www.youtube.com/@Prachibeautiparlour', iconClass: 'fa-brands fa-youtube' },
    { platform: 'Instagram', label: 'Instagram', url: 'https://themonshas.com/', iconClass: 'fa-brands fa-instagram' },
    { platform: 'Store', label: 'Store', url: 'https://bellezasalon.co.in/', iconClass: 'fa-solid fa-crown' },
    { platform: 'Jewels', label: 'Jewels', url: 'https://www.bodycraft.co.in/', iconClass: 'fa-solid fa-gem' }
  ],
  settings: {
    currencySymbol: '₹',
    maintenanceMode: false,
    allowSignup: true,
    contactEmail: 'concierge@prachibeautyparlour.com'
  }
};

async function ensureDefaultContent() {
  let content = await SiteContent.findOne({ key: 'main' });
  if (!content) {
    content = await SiteContent.create(DEFAULT_CONTENT);
  }
  return content;
}

function buildNavTree(categories) {
  const navEligible = categories.filter(
    c => c.showInNav !== false && ['collection', 'product'].includes(c.type)
  );
  const byParent = new Map();
  navEligible.forEach(c => {
    const pid = c.parentCategory ? String(c.parentCategory._id || c.parentCategory) : 'root';
    if (!byParent.has(pid)) byParent.set(pid, []);
    byParent.get(pid).push(c);
  });

  const roots = byParent.get('root') || [];
  return roots.map(root => ({
    ...root.toObject(),
    children: byParent.get(String(root._id)) || []
  }));
}

// GET /api/content
router.get('/', async (req, res) => {
  try {
    const content = await ensureDefaultContent();
    const categories = await Category.find({
      $and: [
        { $or: [{ visibility: 'published' }, { visibility: { $exists: false }, isActive: true }] },
        { isActive: true }
      ]
    })
      .populate('parentCategory', 'name slug matchKey')
      .sort({ order: 1, name: 1 });

    const navCategories = buildNavTree(categories);
    res.json({ content, categories, navCategories });
  } catch (error) {
    console.error('Public content error:', error.message);
    res.status(500).json({ message: 'Could not load website content.' });
  }
});

// GET /api/content/categories
router.get('/categories', async (req, res) => {
  try {
    const filter = {
      isActive: true,
      $or: [{ visibility: 'published' }, { visibility: { $exists: false } }]
    };

    if (req.query.type) {
      const types = String(req.query.type).split(',').map(s => s.trim()).filter(Boolean);
      if (types.length > 0) filter.type = { $in: types };
    }
    if (req.query.featured === 'true') {
      filter.isFeatured = true;
    }
    if (req.query.showInNav === 'true') {
      filter.showInNav = true;
    }

    const categories = await Category.find(filter)
      .populate('parentCategory', 'name slug matchKey')
      .sort({ order: 1, name: 1 });

    res.json({ categories });
  } catch (error) {
    res.status(500).json({ message: 'Could not load categories.' });
  }
});

module.exports = router;
module.exports.ensureDefaultContent = ensureDefaultContent;
