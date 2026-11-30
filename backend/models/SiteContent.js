// models/SiteContent.js
const mongoose = require('mongoose');

const siteContentSchema = new mongoose.Schema({
  key: {
    type: String,
    unique: true,
    default: 'main'
  },
  announcement: {
    text: { type: String, default: 'Free Insured Express Delivery · Bridal & Festive Edit 2026' },
    enabled: { type: Boolean, default: true }
  },
  branding: {
    siteName: { type: String, default: 'PRACHI' },
    tagline: { type: String, default: 'Haute Couture' },
    logoUrl: {
      type: String,
      default: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTe1R3Qo7BKO021XDz0IxJQV6WC5vmh_4PW2g&s'
    }
  },
  heroSlides: [
    {
      badge: { type: String, default: 'Haute Couture · Season 2026' },
      title: { type: String, default: 'Timeless Elegance, Handcrafted For You' },
      subtitle: {
        type: String,
        default: 'Immerse yourself in artisanal luxury. Hand-embroidered bridal lehengas, pure mulberry silk sarees, and regal ceremonial ensembles curated for your most cherished milestones.'
      },
      imageUrl: { type: String, default: '' },
      ctaText: { type: String, default: 'Explore Collection' },
      ctaLink: { type: String, default: 'product.html' },
      secondaryText: { type: String, default: 'View Categories' },
      secondaryLink: { type: String, default: 'Category.html' }
    }
  ],
  aboutUs: {
    eyebrow: { type: String, default: 'Atelier Experience' },
    heading: { type: String, default: 'Visit Our Bridal Salon' },
    description: {
      type: String,
      default: 'Looking for a bespoke wedding lehenga or specialized bridal consultation? Our master artisans and stylists are at your service for personal appointments and custom styling.'
    },
    imageUrl: {
      type: String,
      default: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?q=80&w=900&auto=format&fit=crop'
    },
    ctaText: { type: String, default: 'Connect with Stylists' },
    ctaLink: { type: String, default: 'contact.html' },
    highlights: { type: [String], default: [] }
  },
  companyInfo: {
    name: { type: String, default: 'Prachi Beauty Parlour & Haute Couture' },
    address: { type: String, default: '1st Floor, Sulempur Bazar, Badlapur, Jaunpur, Uttar Pradesh, 222125, India' },
    phone: { type: String, default: '+91 9839903560' },
    email: { type: String, default: 'concierge@prachibeautyparlour.com' },
    hours: { type: String, default: 'Mon – Sat: 10:00 AM – 8:00 PM' },
    mapEmbedUrl: {
      type: String,
      default: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d18412.30383084544!2d82.41558736012172!3d25.867554756626443!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39906ded400a773b%3A0xc06262cfebcd9206!2sSulempur%20Bazar!5e0!3m2!1sen!2sin!4v1748743612031!5m2!1sen!2sin'
    }
  },
  testimonials: [
    {
      name: { type: String },
      role: { type: String, default: 'Bridal Client' },
      quote: { type: String },
      rating: { type: Number, default: 5 },
      avatarUrl: { type: String, default: '' }
    }
  ],
  announcements: [
    {
      title: { type: String },
      content: { type: String },
      date: { type: String },
      isActive: { type: Boolean, default: true }
    }
  ],
  galleries: [
    {
      title: { type: String },
      imageUrl: { type: String },
      caption: { type: String, default: '' },
      category: { type: String, default: 'Atelier' }
    }
  ],
  footer: {
    description: {
      type: String,
      default: 'Luxury bridal couture, royal silk saris, and handcrafted ceremonial jewelry celebrating Indian heritage with contemporary high-converting design.'
    },
    copyright: {
      type: String,
      default: '© 2026 Prachi Beauty Parlour & Haute Couture. All rights reserved.'
    },
    quickLinks: [
      { label: { type: String }, url: { type: String } }
    ]
  },
  socialLinks: [
    {
      platform: { type: String },
      label: { type: String },
      url: { type: String },
      iconClass: { type: String, default: 'fa-solid fa-globe' }
    }
  ],
  settings: {
    currencySymbol: { type: String, default: '₹' },
    maintenanceMode: { type: Boolean, default: false },
    allowSignup: { type: Boolean, default: true },
    contactEmail: { type: String, default: 'concierge@prachibeautyparlour.com' }
  },
  showcaseSeedVersion: {
    type: String,
    default: ''
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
});

module.exports = mongoose.model('SiteContent', siteContentSchema);
