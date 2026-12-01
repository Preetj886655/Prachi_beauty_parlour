// assets/js/products.js
// Loads products from backend API, renders modern 4:5 retail cards, handles search & Add to Cart

// ---- TOAST NOTIFICATION ----
function showToast(message, type = 'default') {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2900);
}

// ---- RENDER STAR RATING ----
function renderStars(rating) {
  const full    = Math.floor(rating);
  const hasHalf = rating % 1 >= 0.5;
  let stars = '';
  for (let i = 0; i < full; i++)         stars += '<i class="fa-solid fa-star"></i>';
  if (hasHalf)                            stars += '<i class="fa-solid fa-star-half-stroke"></i>';
  for (let i = full + (hasHalf ? 1 : 0); i < 5; i++) stars += '<i class="fa-regular fa-star"></i>';
  return stars;
}

// ---- RENDER PRODUCTS (Modern 4:5 Capsule Card System) ----
function renderProducts(products, containerId = 'product_container') {
  const container = document.getElementById(containerId);
  const template  = document.getElementById('productTemplate');
  if (!container || !template) return;

  if (!products || products.length === 0) {
    container.innerHTML = `
      <div style="text-align:center;padding:70px 20px;grid-column:1/-1;background:var(--color-surface-subtle);border-radius:var(--radius-card);border:1px dashed var(--color-border);">
        <i class="fa-solid fa-box-open" style="font-size:44px;color:var(--color-text-tertiary);display:block;margin-bottom:14px"></i>
        <h3 style="font-size:18px;font-weight:700;color:var(--color-text-primary);margin-bottom:6px">No Ensembles Found</h3>
        <p style="color:var(--color-text-secondary);font-size:13.5px;margin-bottom:18px">Try adjusting your search query or category filters.</p>
        <button onclick="window.location.href='product.html'" style="background:var(--color-cta-dark);color:#fff;padding:10px 24px;border-radius:var(--radius-pill);font-size:12.5px;font-weight:700;letter-spacing:0.04em;">View All Collections</button>
      </div>`;
    return;
  }

  container.innerHTML = '';

  products.forEach((product, index) => {
    const clone = template.content.cloneNode(true);

    // Media & Image
    const imgEl = clone.querySelector('.productImage');
    if (imgEl) {
      const rawUrl = product.imageUrl || (product.images && product.images[0]) || 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?q=80&w=900&auto=format&fit=crop';
      imgEl.src = typeof resolveMediaUrl === 'function' ? resolveMediaUrl(rawUrl) : rawUrl;
      imgEl.alt = product.name;
    }

    // Category Tag
    const catEl = clone.querySelector('.category');
    if (catEl) catEl.textContent = product.category || 'Couture';

    // Dynamic Badges Overlay
    const badgeRow = clone.querySelector('.card-badge-row');
    if (badgeRow) {
      badgeRow.innerHTML = '';
      if (product.isFeatured) {
        const featuredBadge = document.createElement('span');
        featuredBadge.className = 'pill-badge badge-trending';
        featuredBadge.textContent = 'Featured';
        badgeRow.appendChild(featuredBadge);
      }
      if (product.stock > 0 && product.stock <= 5) {
        const badge = document.createElement('span');
        badge.className = 'pill-badge badge-sale';
        badge.textContent = `Only ${product.stock} Left`;
        badgeRow.appendChild(badge);
      } else if (product.rating && product.rating >= 4.5) {
        const badge = document.createElement('span');
        badge.className = 'pill-badge badge-trending';
        badge.textContent = 'Bestseller';
        badgeRow.appendChild(badge);
      }

      if (product.originalPrice && product.originalPrice > product.price) {
        const discount = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
        const saleBadge = document.createElement('span');
        saleBadge.className = 'pill-badge badge-sale';
        saleBadge.textContent = `${discount}% OFF`;
        badgeRow.appendChild(saleBadge);
      }
    }

    // Product Title & Description
    const nameEl = clone.querySelector('.productName');
    if (nameEl) nameEl.textContent = product.name;

    const descEl = clone.querySelector('.productDescription');
    if (descEl) descEl.textContent = product.description;

    // Rating
    const ratingEl = clone.querySelector('.productRating');
    if (ratingEl) {
      const score = Number(product.rating || 4.8);
      ratingEl.innerHTML = `${renderStars(score)} <span class="rating-num">${score.toFixed(1)}</span>`;
    }

    // Pricing
    const priceEl = clone.querySelector('.productPrice');
    if (priceEl) priceEl.textContent = '₹' + Number(product.price).toLocaleString('en-IN');

    const detailLink = clone.querySelector('.productDetailLink');
    if (detailLink) detailLink.href = `product-detail.html?id=${encodeURIComponent(product._id)}`;

    const actualPriceEl = clone.querySelector('.productActualPrice');
    if (actualPriceEl) {
      if (product.originalPrice && product.originalPrice > product.price) {
        actualPriceEl.textContent = '₹' + Number(product.originalPrice).toLocaleString('en-IN');
        actualPriceEl.style.display = 'inline';
      } else {
        actualPriceEl.style.display = 'none';
      }
    }

    // Stock
    const stockEl = clone.querySelector('.productStock');
    if (stockEl) stockEl.textContent = product.stock;

    // Quantity Stepper
    const qtyEl  = clone.querySelector('.productQuantity');
    const incBtn = clone.querySelector('.cartIncrement');
    const decBtn = clone.querySelector('.cartDecrement');
    let qty = 1;

    if (incBtn && decBtn && qtyEl) {
      incBtn.addEventListener('click', () => {
        if (qty < product.stock) {
          qty++;
          qtyEl.textContent = qty;
        }
      });
      decBtn.addEventListener('click', () => {
        if (qty > 1) {
          qty--;
          qtyEl.textContent = qty;
        }
      });
    }

    // Add to Cart Button
    const addBtn = clone.querySelector('.btn-add-cart');
    if (addBtn) {
      addBtn.dataset.productId = product._id;

      if (product.stock === 0) {
        addBtn.innerHTML = '<i class="fa-solid fa-ban"></i> Out of Stock';
        addBtn.disabled  = true;
      } else {
        addBtn.addEventListener('click', async () => {
          if (!isLoggedIn()) {
            showToast('Please sign in to add items to bag 🛍️', 'error');
            setTimeout(() => {
              window.location.href = `login.html?redirect=${encodeURIComponent(window.location.pathname.split('/').pop() || 'index.html')}`;
            }, 1200);
            return;
          }

          addBtn.disabled  = true;
          addBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Adding...';

          const res = await api.post('/cart/add', {
            productId: product._id,
            quantity:  qty
          });

          if (res.ok) {
            showToast(`${product.name} added to your bag! 🛍️`, 'success');
            updateCartCount();
            addBtn.innerHTML = '<i class="fa-solid fa-check"></i> Added to Bag';
            setTimeout(() => {
              addBtn.disabled  = false;
              addBtn.innerHTML = '<i class="fa-solid fa-bag-shopping"></i> Add to Cart';
              qty = 1;
              if (qtyEl) qtyEl.textContent = '1';
            }, 1600);
          } else {
            showToast(res.data.message || 'Could not add to bag', 'error');
            addBtn.disabled  = false;
            addBtn.innerHTML = '<i class="fa-solid fa-bag-shopping"></i> Add to Cart';
          }
        });
      }
    }

    // Staggered Entrance
    const card = clone.querySelector('.cards');
    if (card) card.style.animationDelay = (index * 0.06) + 's';

    container.appendChild(clone);
  });
}

// ---- LOAD PRODUCTS FROM API ----
async function loadProducts(params = {}) {
  const container = document.getElementById('product_container');
  if (!container) return;

  container.innerHTML = `
    <div style="text-align:center;padding:54px;color:var(--color-text-secondary);grid-column:1/-1">
      <i class="fa-solid fa-spinner fa-spin" style="font-size:32px;display:block;margin-bottom:14px;color:var(--color-gold)"></i>
      <span style="font-size:14px;font-weight:600;letter-spacing:0.04em;">Loading curated collection...</span>
    </div>`;

  const query = new URLSearchParams(params).toString();
  const res   = await api.get('/products' + (query ? '?' + query : ''));

  if (res.ok) {
    window._allLoadedProducts = res.data.products || [];
    renderProducts(window._allLoadedProducts);
  } else {
    const hint = isLocal
      ? 'Please ensure backend is running at http://localhost:5000'
      : (res.data?.message || 'Backend may be starting up — please wait 30 seconds and refresh.');
    container.innerHTML = `
      <div style="text-align:center;padding:54px;color:var(--color-badge-sale);grid-column:1/-1">
        <i class="fa-solid fa-triangle-exclamation" style="font-size:32px;display:block;margin-bottom:12px"></i>
        <p style="font-weight:700">Could not connect to boutique server</p>
        <p style="font-size:13px;color:var(--color-text-secondary);margin-top:4px">${hint}</p>
      </div>`;
  }
}

// ---- LOAD CATEGORIES (Dynamic from Admin Dashboard) ----
async function loadCategories() {
  const container = document.getElementById('categoriesContainer');
  if (!container) return;

  const res = await api.get('/content/categories?type=collection,product');
  if (!res.ok) return;

  const categories = (res.data.categories || []).filter(c => !c.parentCategory);
  container.innerHTML = '';

  if (categories.length === 0) {
    container.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--color-text-secondary)">No collections published yet.</p>';
    return;
  }

  const fallbackImg = 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=800&auto=format&fit=crop';
  categories.forEach(cat => {
    const div = document.createElement('div');
    div.className = 'Lehengas-set';
    const rawImg = cat.thumbnailUrl || cat.imageUrl || cat.bannerUrl || fallbackImg;
    const imgUrl = typeof resolveMediaUrl === 'function' ? resolveMediaUrl(rawImg) : rawImg;

    const imgWrap = document.createElement('div');
    imgWrap.className = 'extra-img';
    const img = document.createElement('img');
    img.src = imgUrl;
    img.alt = cat.name;
    img.loading = 'lazy';
    imgWrap.appendChild(img);

    const textWrap = document.createElement('div');
    textWrap.className = 'extra-text';
    const p = document.createElement('p');
    p.textContent = cat.isFeatured ? 'Featured Collection' : 'Prachi Edit';
    const h2 = document.createElement('h2');
    h2.textContent = cat.name;
    textWrap.append(p, h2);

    div.append(imgWrap, textWrap);
    div.addEventListener('click', () => {
      if (cat.customUrl) {
        window.location.href = cat.customUrl;
      } else {
        const key = cat.matchKey || cat.name || cat.slug;
        window.location.href = `product.html?collection=${encodeURIComponent(cat.slug || key)}`;
      }
    });
    container.appendChild(div);
  });
}

// ---- POPULATE PRODUCT CATEGORY FILTER DROPDOWN ----
async function populateCategoryFilter(selectedValue) {
  const select = document.getElementById('categoryFilter');
  if (!select) return;

  const res = await api.get('/content/categories?type=collection,product');
  if (!res.ok) return;

  const categories = res.data.categories || [];
  select.innerHTML = '<option value="">All Categories</option>';
  categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat.matchKey || cat.name;
    opt.textContent = cat.parentCategory ? `${cat.parentCategory.name} — ${cat.name}` : cat.name;
    select.appendChild(opt);
  });

  if (selectedValue) {
    const lower = selectedValue.toLowerCase();
    const matched = Array.from(select.options).find(o => {
      const cat = categories.find(c => (c.matchKey || c.name) === o.value);
      return o.value.toLowerCase() === lower || (cat && [cat.name, cat.slug, cat.matchKey].filter(Boolean).some(v => v.toLowerCase() === lower));
    });
    if (matched) select.value = matched.value;
  }
}

// ---- HEADER SEARCH & INTERACTION ----
function setupHeaderSearch() {
  const searchInput = document.getElementById('headerSearchInput');
  if (!searchInput) return;

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const q = searchInput.value.trim();
      const currentPage = window.location.pathname.split('/').pop();
      if (currentPage === 'product.html') {
        const pageSearch = document.getElementById('searchInput');
        if (pageSearch) pageSearch.value = q;
        if (typeof applyFilters === 'function') {
          applyFilters();
        } else {
          loadProducts({ search: q });
        }
      } else {
        window.location.href = `product.html?search=${encodeURIComponent(q)}`;
      }
    }
  });
}

// ---- INIT ----
document.addEventListener('DOMContentLoaded', () => {
  setupHeaderSearch();

  if (document.getElementById('categoriesContainer')) {
    loadCategories();
  }

  if (document.getElementById('product_container') && document.getElementById('productTemplate')) {
    const params = new URLSearchParams(window.location.search);
    const category = params.get('category') || params.get('collection');
    const search   = params.get('search');
    const query = {};
    if (category) query.category = category;
    if (search)   query.search   = search;

    const searchInput = document.getElementById('searchInput');
    if (search && searchInput) searchInput.value = search;

    populateCategoryFilter(category);
    loadProducts(query);
  }
});
