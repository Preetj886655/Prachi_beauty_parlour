// frontend/assets/js/site-content.js
// Synchronizes public website pages & navigation bar dynamically with /api/content

(function () {
  function escapeText(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function buildCategoryUrl(cat) {
    if (cat.customUrl && /^(https?:\/\/|\/(?!\/)|[a-z0-9_-]+\.html(?:[?#]|$))/i.test(cat.customUrl)) {
      return cat.customUrl;
    }
    return `product.html?collection=${encodeURIComponent(cat.slug || cat.matchKey || cat.name)}`;
  }

  function renderDynamicNav(navCategories) {
    const navList = document.querySelector('.category-nav-list');
    if (!navList) return;

    const currentPath = window.location.pathname.split('/').pop() || 'index.html';
    const urlParams = new URLSearchParams(window.location.search);
    const activeCatParam = (urlParams.get('category') || urlParams.get('collection') || '').toLowerCase();

    const makeLinkItem = (label, href, isActive) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = href;
      a.className = `cat-nav-link${isActive ? ' active' : ''}`;
      if (isActive) a.setAttribute('aria-current', 'page');
      a.textContent = label;
      li.appendChild(a);
      return li;
    };

    navList.replaceChildren();

    // Fixed structural start links
    navList.appendChild(makeLinkItem('Home', 'index.html', currentPath === 'index.html'));
    navList.appendChild(
      makeLinkItem('All Collections', 'product.html', currentPath === 'product.html' && !activeCatParam)
    );
    navList.appendChild(makeLinkItem('Services', 'services.html', currentPath === 'services.html'));

    // Dynamic Collections & Categories from Admin Dashboard
    (navCategories || []).forEach(cat => {
      const li = document.createElement('li');
      const children = Array.isArray(cat.children) ? cat.children : [];
      li.className = `cat-nav-item${children.length > 0 ? ' has-dropdown' : ''}`;

      const matchValues = [cat.name, cat.matchKey, cat.slug].filter(Boolean).map(v => v.toLowerCase());
      const isCatActive = currentPath === 'product.html' && activeCatParam && matchValues.includes(activeCatParam);

      const a = document.createElement('a');
      a.href = buildCategoryUrl(cat);
      a.className = `cat-nav-link${isCatActive ? ' active' : ''}`;
      if (isCatActive) a.setAttribute('aria-current', 'page');
      a.textContent = cat.name;
      li.appendChild(a);

      if (children.length > 0) {
        const subId = `subnav-${cat.slug || cat._id}`;
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'cat-dropdown-toggle';
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.setAttribute('aria-controls', subId);
        toggleBtn.setAttribute('aria-label', `${cat.name} subcategories`);
        toggleBtn.innerHTML = '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>';

        const subMenu = document.createElement('ul');
        subMenu.id = subId;
        subMenu.className = 'cat-dropdown-menu';
        children.forEach(child => {
          const cli = document.createElement('li');
          const ca = document.createElement('a');
          ca.href = buildCategoryUrl(child);
          ca.textContent = child.name;
          cli.appendChild(ca);
          subMenu.appendChild(cli);
        });

        toggleBtn.addEventListener('click', (e) => {
          e.preventDefault();
          const open = li.classList.toggle('open');
          toggleBtn.setAttribute('aria-expanded', String(open));
        });

        li.append(toggleBtn, subMenu);
      }

      navList.appendChild(li);
    });

    // Fixed structural end link
    navList.appendChild(makeLinkItem('Atelier & Contact', 'contact.html', currentPath === 'contact.html'));
  }

  async function syncSiteContent() {
    if (typeof api === 'undefined') return;
    const res = await api.get('/content');
    if (!res.ok || !res.data?.content) return;

    const c = res.data.content;
    const navCategories = res.data.navCategories || [];

    // 0. Dynamic Navigation Bar (always synced from Admin Dashboard)
    renderDynamicNav(navCategories);

    // 1. Maintenance Banner
    if (c.settings?.maintenanceMode) {
      const banner = document.createElement('div');
      banner.style.cssText = 'background:#111;color:#f5eacb;text-align:center;padding:8px 16px;font-size:13px;font-weight:600;border-bottom:1px solid #d4af37;';
      banner.textContent = 'Scheduled Atelier Maintenance in progress — browsing remains available.';
      document.body.prepend(banner);
    }

    // 2. Top Announcement Bar
    const topBar = document.querySelector('.top_text');
    const headText = document.querySelector('.head_text p');
    if (topBar && c.announcement) {
      topBar.style.display = c.announcement.enabled === false ? 'none' : '';
      if (headText && c.announcement.text) {
        headText.innerHTML = `<i class="fa-solid fa-gem" style="color:var(--color-gold);font-size:11px"></i> ${escapeText(c.announcement.text)}`;
      }
    }

    // 3. Branding (Logo, Site Name, Tagline)
    if (c.branding) {
      const brandName = document.querySelector('.brand-name');
      const brandSub = document.querySelector('.brand-sub');
      const logos = document.querySelectorAll('.navbar-brand .logo, footer img[alt="Logo"]');
      if (brandName && c.branding.siteName) brandName.textContent = c.branding.siteName;
      if (brandSub && c.branding.tagline) brandSub.textContent = c.branding.tagline;
      if (c.branding.logoUrl) {
        logos.forEach(img => { img.src = resolveMediaUrl(c.branding.logoUrl); });
      }
    }

    // 4. Homepage Hero Slides
    const rotator = document.querySelector('.image-rotator');
    const heroTextWrap = document.querySelector('.image-text');
    if (rotator && Array.isArray(c.heroSlides) && c.heroSlides.length > 0) {
      rotator.replaceChildren();
      c.heroSlides.forEach((slide, idx) => {
        if (!slide.imageUrl) return;
        const img = document.createElement('img');
        img.src = resolveMediaUrl(slide.imageUrl);
        img.alt = slide.title || 'Featured Collection';
        img.className = `img img-${idx + 1}`;
        rotator.appendChild(img);
      });

      const first = c.heroSlides[0];
      if (heroTextWrap && first) {
        const badge = heroTextWrap.querySelector('.hero-badge');
        const h1 = heroTextWrap.querySelector('h1');
        const p = heroTextWrap.querySelector('p');
        const primaryBtn = heroTextWrap.querySelector('.btn-capsule-primary');
        if (badge && first.badge) badge.innerHTML = `<i class="fa-solid fa-crown" style="font-size:10px"></i> ${escapeText(first.badge)}`;
        if (h1 && first.title) h1.textContent = first.title;
        if (p && first.subtitle) p.textContent = first.subtitle;
        if (primaryBtn && first.ctaText) {
          primaryBtn.innerHTML = `<i class="fa-solid fa-sparkles"></i> ${escapeText(first.ctaText)}`;
          if (first.ctaLink) primaryBtn.setAttribute('href', first.ctaLink);
        }
      }
      window.dispatchEvent(new CustomEvent('heroSlidesUpdated', { detail: c.heroSlides }));
    }

    // 5. Homepage About Us / Atelier Section
    const aboutSec = document.querySelector('.section-contact--homepage');
    if (aboutSec && c.aboutUs) {
      const badge = aboutSec.querySelector('.hero-badge');
      const title = aboutSec.querySelector('.contact-title');
      const desc = aboutSec.querySelector('.contact-content p');
      const img = aboutSec.querySelector('.contact-image img');
      const cta = aboutSec.querySelector('.btn-capsule-primary');
      if (badge && c.aboutUs.eyebrow) badge.innerHTML = `<i class="fa-solid fa-star"></i> ${escapeText(c.aboutUs.eyebrow)}`;
      if (title && c.aboutUs.heading) title.textContent = c.aboutUs.heading;
      if (desc && c.aboutUs.description) desc.textContent = c.aboutUs.description;
      if (img && c.aboutUs.imageUrl) img.src = resolveMediaUrl(c.aboutUs.imageUrl);
      if (cta && c.aboutUs.ctaText) {
        cta.innerHTML = `${escapeText(c.aboutUs.ctaText)} <i class="fa-solid fa-arrow-right"></i>`;
        if (c.aboutUs.ctaLink) cta.setAttribute('href', c.aboutUs.ctaLink);
      }
    }

    // 6. Dynamic Testimonials, Announcements & Gallery on Homepage
    const footerEl = document.querySelector('footer');
    if (footerEl && aboutSec) {
      renderDynamicShowcase(footerEl, c);
    }

    // 7. Contact Page Info
    const mapFrame = document.querySelector('.section-contact iframe');
    if (mapFrame && c.companyInfo?.mapEmbedUrl) {
      mapFrame.src = c.companyInfo.mapEmbedUrl;
    }

    // 8. Footer Collections, Contact & Social Links
    if (footerEl) {
      const footerCollectionsList = footerEl.querySelector('.footer-2--div ul');
      if (footerCollectionsList) {
        footerCollectionsList.replaceChildren();
        navCategories.forEach(cat => {
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.href = buildCategoryUrl(cat);
          a.textContent = cat.name;
          li.appendChild(a);
          footerCollectionsList.appendChild(li);
        });
      }

      const footerDesc = footerEl.querySelector('.footer-1--div p');
      const footerCopy = footerEl.querySelectorAll('.footer-1--div p')[1];
      if (footerDesc && c.footer?.description) footerDesc.textContent = c.footer.description;
      if (footerCopy && c.footer?.copyright) footerCopy.textContent = c.footer.copyright;

      const socialWrap = footerEl.querySelector('.social-footer--icons');
      if (socialWrap && Array.isArray(c.socialLinks) && c.socialLinks.length > 0) {
        socialWrap.replaceChildren();
        c.socialLinks.forEach(s => {
          if (!s.url) return;
          const a = document.createElement('a');
          a.href = s.url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.setAttribute('aria-label', s.label || s.platform || 'Social');
          a.innerHTML = `<i class="${escapeText(s.iconClass || 'fa-solid fa-globe')}"></i>`;
          socialWrap.appendChild(a);
        });
      }

      const footerContact = footerEl.querySelector('.footer-3--div ul');
      if (footerContact && c.companyInfo) {
        footerContact.innerHTML = `
          <li><p><strong style="color:var(--color-gold)">Call / WhatsApp:</strong> ${escapeText(c.companyInfo.phone)}</p></li>
          <li><p><strong style="color:var(--color-gold)">Email:</strong> ${escapeText(c.companyInfo.email)}</p></li>
          <li><p><strong style="color:var(--color-gold)">Atelier Location:</strong> ${escapeText(c.companyInfo.address)}</p></li>
          <li><p style="margin-top:8px;font-size:12.5px;color:rgba(255,255,255,0.7)"><i class="fa-solid fa-clock"></i> ${escapeText(c.companyInfo.hours)}</p></li>
        `;
      }
    }
  }

  function renderDynamicShowcase(footerEl, c) {
    const hasTestimonials = Array.isArray(c.testimonials) && c.testimonials.length > 0;
    const hasGalleries = Array.isArray(c.galleries) && c.galleries.length > 0;
    const hasAnnouncements = Array.isArray(c.announcements) && c.announcements.some(a => a.isActive !== false && a.title);

    if (!hasTestimonials && !hasGalleries && !hasAnnouncements) return;

    const existing = document.getElementById('cmsDynamicShowcase');
    if (existing) existing.remove();

    const wrap = document.createElement('section');
    wrap.id = 'cmsDynamicShowcase';
    wrap.style.cssText = 'padding:52px 0;background:var(--color-surface-subtle);border-top:1px solid var(--color-border);';

    let html = '<div class="container" style="display:flex;flex-direction:column;gap:40px;">';

    if (hasAnnouncements) {
      const activeAnns = c.announcements.filter(a => a.isActive !== false && a.title);
      html += `<div>
        <div class="section-header-wrap"><span class="section-eyebrow">Latest Updates</span><h2 class="section-title">News &amp; Announcements</h2></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;">
          ${activeAnns.map(a => `
            <article style="background:#fff;padding:20px;border-radius:16px;border:1px solid var(--color-border);">
              <small style="color:var(--color-gold);font-weight:700;">${escapeText(a.date || '')}</small>
              <h3 style="margin:6px 0 8px;font-size:16px;">${escapeText(a.title)}</h3>
              <p style="color:var(--color-text-secondary);font-size:13.5px;">${escapeText(a.content)}</p>
            </article>
          `).join('')}
        </div>
      </div>`;
    }

    if (hasGalleries) {
      html += `<div>
        <div class="section-header-wrap"><span class="section-eyebrow">Lookbook</span><h2 class="section-title">Atelier Gallery</h2></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;">
          ${c.galleries.map(g => `
            <figure style="background:#fff;border-radius:16px;overflow:hidden;border:1px solid var(--color-border);">
              <img src="${escapeText(resolveMediaUrl(g.imageUrl))}" alt="${escapeText(g.title)}" style="width:100%;height:220px;object-fit:cover;">
              <figcaption style="padding:12px;"><strong>${escapeText(g.title)}</strong><div style="font-size:12.5px;color:var(--color-text-secondary);">${escapeText(g.caption || '')}</div></figcaption>
            </figure>
          `).join('')}
        </div>
      </div>`;
    }

    if (hasTestimonials) {
      html += `<div>
        <div class="section-header-wrap"><span class="section-eyebrow">Client Love</span><h2 class="section-title">Testimonials</h2></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;">
          ${c.testimonials.map(t => `
            <blockquote style="background:#fff;padding:22px;border-radius:16px;border:1px solid var(--color-border);">
              <p style="font-style:italic;margin-bottom:12px;color:var(--color-text-primary);">“${escapeText(t.quote)}”</p>
              <footer style="background:none;color:inherit;padding:0;font-size:13px;"><strong>${escapeText(t.name)}</strong> · <span style="color:var(--color-gold)">${escapeText(t.role || 'Client')}</span></footer>
            </blockquote>
          `).join('')}
        </div>
      </div>`;
    }

    html += '</div>';
    wrap.innerHTML = html;
    footerEl.parentNode.insertBefore(wrap, footerEl);
  }

  document.addEventListener('DOMContentLoaded', syncSiteContent);
})();
