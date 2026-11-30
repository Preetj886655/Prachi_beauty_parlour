document.addEventListener('DOMContentLoaded', loadProductDetail);

async function loadProductDetail() {
  const status = document.getElementById('detailStatus');
  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) {
    status.textContent = 'A product ID is required to show details.';
    return;
  }

  const response = await api.get(`/products/${encodeURIComponent(id)}`);
  if (!response.ok || !response.data.product) {
    status.textContent = response.data.message || 'Product not found or no longer available.';
    return;
  }

  const product = response.data.product;
  if (product.type === 'service') {
    window.location.replace('services.html');
    return;
  }

  status.hidden = true;
  const article = document.getElementById('productDetail');
  article.hidden = false;
  document.title = `${product.name} — Prachi Haute Couture`;
  document.getElementById('detailCategory').textContent = product.category || 'Couture';
  document.getElementById('detailName').textContent = product.name;
  document.getElementById('detailRating').textContent = product.rating ? `★ ${Number(product.rating).toFixed(1)} / 5` : '';
  document.getElementById('detailPrice').textContent = `₹${Number(product.price || 0).toLocaleString('en-IN')}`;
  const originalPrice = document.getElementById('detailOriginalPrice');
  if (Number(product.originalPrice) > Number(product.price)) {
    originalPrice.textContent = `₹${Number(product.originalPrice).toLocaleString('en-IN')}`;
    originalPrice.hidden = false;
  }
  document.getElementById('detailDescription').textContent = product.description || '';
  document.getElementById('detailStock').textContent = product.stock > 0 ? `${product.stock} in stock` : 'Currently out of stock';

  const images = [...new Set([product.imageUrl, ...(product.images || [])].filter(Boolean))];
  const mainImage = document.getElementById('detailMainImage');
  const thumbs = document.getElementById('detailThumbnails');
  if (images.length > 0) {
    mainImage.src = resolveMediaUrl(images[0]);
    mainImage.alt = product.name;
    images.forEach((url, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `detail-thumbnail${index === 0 ? ' active' : ''}`;
      button.setAttribute('aria-label', `Show product image ${index + 1}`);
      const image = document.createElement('img');
      image.src = resolveMediaUrl(url);
      image.alt = '';
      button.appendChild(image);
      button.addEventListener('click', () => {
        mainImage.src = resolveMediaUrl(url);
        thumbs.querySelectorAll('.detail-thumbnail').forEach(el => el.classList.remove('active'));
        button.classList.add('active');
      });
      thumbs.appendChild(button);
    });
  } else {
    mainImage.hidden = true;
  }

  renderDetailList('detailSizes', 'Available sizes', product.sizes || []);
  renderDetailList('detailColors', 'Available colours', product.colors || []);
  renderDetailList('detailFeatures', 'Details', product.features || []);
  renderSpecifications(product.specifications || {});

  const addButton = document.getElementById('detailAddToBag');
  if (!product.isAvailable || product.stock <= 0) {
    addButton.disabled = true;
    addButton.textContent = 'Out of Stock';
  } else {
    addButton.addEventListener('click', async () => {
      if (!isLoggedIn()) {
        window.location.href = `login.html?redirect=${encodeURIComponent(`product-detail.html?id=${product._id}`)}`;
        return;
      }
      addButton.disabled = true;
      addButton.textContent = 'Adding…';
      const result = await api.post('/cart/add', { productId: product._id, quantity: 1 });
      addButton.disabled = false;
      addButton.textContent = result.ok ? 'Added to Bag' : (result.data.message || 'Try again');
      if (result.ok) updateCartCount();
    });
  }
}

function renderDetailList(elementId, title, values) {
  if (!Array.isArray(values) || values.length === 0) return;
  const element = document.getElementById(elementId);
  const label = document.createElement('strong');
  label.textContent = `${title}: `;
  element.appendChild(label);
  element.appendChild(document.createTextNode(values.join(', ')));
}

function renderSpecifications(specifications) {
  const entries = specifications instanceof Map
    ? Array.from(specifications.entries())
    : Object.entries(specifications || {});
  if (entries.length === 0) return;

  const list = document.getElementById('detailSpecifications');
  const heading = document.createElement('h2');
  heading.textContent = 'Specifications';
  const dl = document.createElement('dl');
  entries.forEach(([key, value]) => {
    const term = document.createElement('dt');
    term.textContent = key;
    const description = document.createElement('dd');
    description.textContent = String(value);
    dl.append(term, description);
  });
  list.append(heading, dl);
}
