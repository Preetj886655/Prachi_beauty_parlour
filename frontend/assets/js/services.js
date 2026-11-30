document.addEventListener('DOMContentLoaded', loadServices);

async function loadServices() {
  const status = document.getElementById('servicesStatus');
  const grid = document.getElementById('servicesGrid');
  const result = await api.get('/products?type=service');

  if (!result.ok) {
    status.textContent = result.data.message || 'Could not load services. Please try again later.';
    return;
  }

  const services = result.data.products || [];
  if (services.length === 0) {
    status.textContent = 'Our services will be listed here soon. Please contact us for details.';
    return;
  }

  status.textContent = '';
  services.forEach(service => {
    const card = document.createElement('article');
    card.className = 'service-card';

    const image = document.createElement('img');
    const imageUrl = service.imageUrl || (service.images && service.images[0]) || '';
    image.src = typeof resolveMediaUrl === 'function' ? resolveMediaUrl(imageUrl) : imageUrl;
    image.alt = service.name;
    image.loading = 'lazy';

    const content = document.createElement('div');
    content.className = 'service-card-content';

    const category = document.createElement('span');
    category.className = 'service-category';
    category.textContent = service.category || 'Service';

    const title = document.createElement('h2');
    title.textContent = service.name;

    const description = document.createElement('p');
    description.textContent = service.description;

    content.append(category, title, description);

    if (Array.isArray(service.features) && service.features.length > 0) {
      const featList = document.createElement('ul');
      featList.style.cssText = 'margin:8px 0 10px 18px;font-size:13px;color:var(--color-text-secondary);';
      service.features.forEach(f => {
        const li = document.createElement('li');
        li.textContent = f;
        featList.appendChild(li);
      });
      content.appendChild(featList);
    }

    if (service.customFields && Object.keys(service.customFields).length > 0) {
      const details = document.createElement('p');
      details.className = 'service-details';
      details.textContent = Object.entries(service.customFields)
        .map(([key, value]) => `${key}: ${value}`)
        .join(' · ');
      content.appendChild(details);
    }

    const price = document.createElement('p');
    price.className = 'service-price';
    price.textContent = service.pricingLabel
      ? service.pricingLabel
      : service.price > 0
        ? `Starting at ₹${Number(service.price).toLocaleString('en-IN')}`
        : 'Contact us for pricing';

    const contact = document.createElement('a');
    contact.href = service.bookingLink || 'contact.html';
    if (service.bookingLink && /^https?:\/\//i.test(service.bookingLink)) {
      contact.target = '_blank';
      contact.rel = 'noopener';
    }
    contact.textContent = 'Enquire about this service';

    content.append(price, contact);
    card.append(image, content);
    grid.appendChild(card);
  });
}
