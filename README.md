# 🌸 Prachi Beauty Shop — Full Stack eCommerce

A complete full-stack eCommerce website for an ethnic wear & beauty parlour shop.
Built with **Node.js + Express + MongoDB** (backend) and **HTML + CSS + JavaScript** (frontend).

---

## 📁 Project Structure

```
prachi-beauty-shop/
│
├── backend/                    ← Node.js + Express server
│   ├── server.js               ← Main entry point
│   ├── .env.example            ← Copy this → .env and fill your values
│   ├── package.json
│   │
│   ├── models/
│   │   ├── User.js             ← User schema (name, email, password)
│   │   ├── Product.js          ← Product catalog details
│   │   ├── Service.js          ← Separate service listings
│   │   ├── Category.js         ← Dynamic collections, categories and navigation
│   │   ├── Media.js            ← Uploaded media library
│   │   ├── Cart.js             ← Cart schema (per-user items)
│   │   └── Order.js            ← Order schema (placed orders)
│   │
│   ├── routes/
│   │   ├── auth.js             ← /api/auth/signup, login, logout, me
│   │   ├── products.js         ← /api/products (get all, filter, search)
│   │   ├── admin.js            ← Admin-only CMS, catalog, orders and media APIs
│   │   ├── content.js          ← Public dynamic website content and navigation
│   │   ├── cart.js             ← /api/cart (add, update, remove, clear)
│   │   └── orders.js           ← /api/orders (place, history)
│   │
│   └── middleware/
│       └── authMiddleware.js   ← JWT token checker
│
└── frontend/                   ← Plain HTML + CSS + JS
    ├── index.html              ← Home page
    ├── product.html            ← Products with search & filter
    ├── product-detail.html     ← Dynamic product details and image gallery
    ├── services.html           ← Dynamic service listings
    ├── admin.html              ← Protected content management dashboard
    ├── addTocard.html          ← Cart + Checkout
    ├── orders.html             ← Order history
    ├── Category.html           ← Category browser
    ├── contact.html            ← Contact form
    ├── login.html              ← Sign in page
    ├── signup.html             ← Sign up page
    │
    └── assets/
        ├── css/
        │   └── style.css       ← All styles (rose gold luxury theme)
        └── js/
            ├── api.js          ← API helper + auth utilities
            ├── products.js     ← Product rendering + Add to Cart logic
            └── hero.js         ← Image slider
```

---

## 🚀 Getting Started (Step by Step)

### Step 1 — Install Node.js
Download from https://nodejs.org (choose LTS version).

Verify installation:
```bash
node --version   # should show v18 or higher
npm --version
```

### Step 2 — Set up MongoDB Atlas (free cloud database)
1. Go to https://cloud.mongodb.com
2. Create a free account
3. Click **"Build a Database"** → choose **Free (M0)**
4. Create a username & password (remember these!)
5. Click **"Connect"** → **"Connect your application"**
6. Copy the connection string — it looks like:
   `mongodb+srv://yourUser:yourPassword@cluster0.mongodb.net/myDB`

### Step 3 — Configure backend
```bash
cd backend
cp .env.example .env
```

Open `.env` and fill in your values:
```
PORT=5000
MONGO_URI=mongodb+srv://yourUser:yourPassword@cluster0.mongodb.net/prachiBeautyShop
JWT_SECRET=any_long_random_string_here
ADMIN_EMAIL=the-email-used-to-sign-up
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
FRONTEND_URL=http://127.0.0.1:5500
```

For Atlas, copy the URI from **Connect → Drivers**. Do not add a port to an
`mongodb+srv://` URI, and URL-encode special characters in the username or password.
Keep `.env` private; never commit database or Cloudinary credentials.

### Step 4 — Install backend packages
```bash
cd backend
npm install
```

### Step 5 — Start the backend
```bash
npm run dev
```

You should see:
```
🚀 Server running at http://localhost:5000
✅ MongoDB connected successfully!
🌱 Sample products seeded to database!
```

### Step 6 — Open the frontend
Open `frontend/index.html` with **Live Server** (VS Code extension) or any local server.

> ⚠️ Do NOT open HTML files by double-clicking — use a local server so that
> the CORS settings work correctly. In VS Code, right-click `index.html` → "Open with Live Server".

### Step 7 — Enable the store administrator
1. Sign up in the website with the email you put in `ADMIN_EMAIL`.
2. In the backend terminal, run:
   ```bash
   npm run admin:grant
   ```
3. Sign out and sign back in. Open `frontend/admin.html` or use the **Manage** link.
4. In the admin page, manage collections, products, services, navigation, media,
   website content, orders, and your profile. Admin access is granted only through
   the backend command; public signup always creates customer accounts.

If a different Super Admin already exists, the normal command stops without
changing accounts. Only when you intentionally want to transfer access, run
`npm run admin:grant -- --transfer`. This grants Super Admin to `ADMIN_EMAIL`
and demotes all other Super Admin accounts to regular customer accounts.

Image uploads require a Cloudinary account and the three Cloudinary settings above.
The API secret stays on the backend; the browser receives only a signed upload
request. Local disk uploads are development-only because Render's filesystem is
ephemeral unless a persistent disk is configured. For deployment, set the same
Cloudinary values in the backend environment settings.

---

## 🔌 API Endpoints

### Authentication
| Method | Endpoint              | Description            | Auth required |
|--------|-----------------------|------------------------|---------------|
| POST   | /api/auth/signup      | Create new account     | No            |
| POST   | /api/auth/login       | Login, get JWT token   | No            |
| POST   | /api/auth/logout      | Logout                 | Yes           |
| GET    | /api/auth/me          | Get current user       | Yes           |
| PUT    | /api/auth/profile     | Update profile         | Yes           |

### Products
| Method | Endpoint                  | Description                          |
|--------|---------------------------|--------------------------------------|
| GET    | /api/products             | Get all products                     |
| GET    | /api/products?category=X  | Filter by category                   |
| GET    | /api/products?search=X    | Search by name/description           |
| GET    | /api/products?sort=price_low | Sort results                      |
| GET    | /api/products/categories  | Get list of all categories           |
| GET    | /api/products/:id         | Get single product                   |
| GET    | /api/products?type=service | Get public services |

### Store management (configured Super Admin only)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | /api/admin/items | List or add products and services |
| PUT/DELETE | /api/admin/items/:id | Update or archive a listing |
| POST | /api/admin/items/:id/duplicate | Duplicate a product or service |
| GET/POST/PUT/DELETE | /api/admin/categories | Manage collections and categories |
| PATCH | /api/admin/categories/reorder | Change navigation order |
| GET/POST/PUT/DELETE | /api/admin/media | Manage media library |
| GET | /api/admin/upload-signature | Get a signed Cloudinary upload |
| GET/PATCH | /api/admin/orders | List orders / update order status |
| GET/PUT | /api/admin/content | Manage public website content |
| GET | /api/admin/users | User administration |

Admin create/update/delete endpoints require a valid Bearer token and the
configured `super_admin` role. Public signup always creates customer accounts.

## Database & data preservation

The CMS uses MongoDB collections: `categories` stores collections/categories
and navigation settings, `products` stores products, `services` stores services,
`media` stores media metadata, `sitecontents` stores editable site content, and
`users` stores account roles. Existing service documents in `products` are
migrated to `services` on backend startup while retaining their IDs and fields.
The first backend startup after the homepage showcase update adds four supplied
bridal-photo slides, three sample sarees, and three sample services only once;
these listings can then be edited or removed in the admin dashboard.
Product documents include category references, SKU, multiple image URLs,
specifications, sizes, colours, availability, and featured status. Existing
orders and customer accounts are retained; no destructive database reset is
required.

### Cart (requires login)
| Method | Endpoint              | Description            |
|--------|-----------------------|------------------------|
| GET    | /api/cart             | Get user's cart        |
| POST   | /api/cart/add         | Add item to cart       |
| PUT    | /api/cart/update      | Update item quantity   |
| DELETE | /api/cart/:productId  | Remove one item        |
| DELETE | /api/cart/clear       | Empty entire cart      |

### Orders (requires login)
| Method | Endpoint          | Description              |
|--------|-------------------|--------------------------|
| POST   | /api/orders       | Place order from cart    |
| GET    | /api/orders       | Get user's order history |
| GET    | /api/orders/:id   | Get single order detail  |

---

## 🧪 Testing with Postman

1. Download Postman from https://postman.com
2. Test signup:
   - Method: POST
   - URL: `http://localhost:5000/api/auth/signup`
   - Body (JSON): `{ "name": "Test User", "email": "test@test.com", "password": "123456" }`
3. Copy the `token` from the response
4. For protected routes, add header: `Authorization: Bearer <your_token>`

---

## 🌍 Deployment (FREE)

### Backend → Render
1. Push your project to GitHub
2. Go to https://render.com → New Web Service
3. Connect your GitHub repo
4. Set **Root Directory** to `backend`
5. Set **Start Command** to `node server.js`
6. Add all your `.env` variables in the Environment tab
7. Deploy! You get a URL like `https://prachi-backend.onrender.com`

### Frontend → Netlify
1. Go to https://netlify.com → "Add new site" → "Deploy manually"
2. Drag & drop your `frontend/` folder
3. Done! You get a URL like `https://prachi-beauty.netlify.app`

### After deployment — update API URL
In `frontend/assets/js/api.js`, change:
```js
// FROM:
const API_BASE = 'http://localhost:5000/api';

// TO:
const API_BASE = 'https://prachi-backend.onrender.com/api';
```

Also update CORS in `backend/server.js`:
```js
app.use(cors({
  origin: ['https://prachi-beauty.netlify.app']
}));
```

---

## 🎯 Features Implemented

- ✅ User signup with password hashing (bcrypt)
- ✅ User login with JWT authentication
- ✅ Protected routes (cart, orders require login)
- ✅ Products loaded from MongoDB database
- ✅ Admin dashboard to manage product and service listings
- ✅ Signed Cloudinary image uploads and server-enforced Super Admin access
- ✅ Search and filter products by category, price, rating
- ✅ Cart stored in database (persists across sessions)
- ✅ Add to cart, update quantity, remove items
- ✅ Place orders with delivery address
- ✅ Order history page
- ✅ Auto-update cart count in navbar
- ✅ Toast notifications
- ✅ Responsive design (mobile friendly)
- ✅ Sample products seeded automatically on first run

---

## 🛠️ Tech Stack

| Layer    | Technology          |
|----------|---------------------|
| Backend  | Node.js + Express   |
| Database | MongoDB + Mongoose  |
| Auth     | JWT + bcryptjs      |
| Frontend | HTML + CSS + Vanilla JS |
| Fonts    | Google Fonts (Cormorant Garamond + DM Sans) |
| Icons    | Font Awesome 6      |

---

## 📞 Contact

Prachi Beauty Parlour  
📍 1st Floor, Sulempur, Badlapur, Jaunpur, Uttar Pradesh, India  
📞 +91 9839903560  
📧 contact@prachibeautyparlour.com  
▶️ YouTube: @Prachibeautiparlour
