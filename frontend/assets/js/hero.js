// Homepage image carousel; the slides can be refreshed from the CMS response.
document.addEventListener('DOMContentLoaded', () => {
  const rotator = document.querySelector('.image-rotator');
  const heroText = document.querySelector('.image-text');
  const dots = document.querySelector('.hero-slide-dots');
  if (!rotator || !heroText || !dots) return;

  const previous = document.querySelector('.hero-slide-previous');
  const next = document.querySelector('.hero-slide-next');
  const badge = heroText.querySelector('.hero-badge');
  const heading = heroText.querySelector('h1');
  const subtitle = heroText.querySelector('p');
  const primary = heroText.querySelector('.hero-primary-link');
  const secondary = heroText.querySelector('.hero-secondary-link');
  const slides = [];
  let activeIndex = 0;
  let timer;

  function readSlidesFromDom() {
    return Array.from(rotator.querySelectorAll('img')).map(img => ({
      imageUrl: img.getAttribute('src'),
      image: img,
      badge: img.dataset.badge,
      title: img.dataset.title || img.alt,
      subtitle: img.dataset.subtitle,
      ctaText: img.dataset.ctaText,
      ctaLink: img.dataset.ctaLink,
      secondaryText: img.dataset.secondaryText,
      secondaryLink: img.dataset.secondaryLink
    }));
  }

  function updateCopy(slide) {
    if (badge && slide.badge) {
      badge.innerHTML = '<i class="fa-solid fa-crown" aria-hidden="true"></i> ';
      badge.append(document.createTextNode(slide.badge));
    }
    if (heading) heading.textContent = slide.title || '';
    if (subtitle) subtitle.textContent = slide.subtitle || '';
    if (primary) {
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-sparkles';
      icon.setAttribute('aria-hidden', 'true');
      primary.replaceChildren(icon, document.createTextNode(` ${slide.ctaText || 'Explore Collection'}`));
      primary.href = slide.ctaLink || 'product.html';
    }
    if (secondary) {
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-arrow-right';
      icon.setAttribute('aria-hidden', 'true');
      secondary.replaceChildren(document.createTextNode(`${slide.secondaryText || 'View Categories'} `), icon);
      secondary.href = slide.secondaryLink || 'Category.html';
    }
  }

  function showSlide(index) {
    if (!slides.length) return;
    activeIndex = (index + slides.length) % slides.length;
    slides.forEach((slide, slideIndex) => {
      slide.image.classList.toggle('is-active', slideIndex === activeIndex);
      slide.image.setAttribute('aria-hidden', String(slideIndex !== activeIndex));
      const dot = dots.children[slideIndex];
      if (dot) {
        if (slideIndex === activeIndex) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      }
    });
    updateCopy(slides[activeIndex]);
  }

  function stopTimer() {
    window.clearInterval(timer);
  }

  function startTimer() {
    stopTimer();
    if (slides.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      timer = window.setInterval(() => showSlide(activeIndex + 1), 5500);
    }
  }

  function setupCarousel() {
    const previousUrl = slides[activeIndex]?.imageUrl;
    slides.splice(0, slides.length, ...readSlidesFromDom());
    dots.replaceChildren();

    slides.forEach((slide, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'hero-slide-dot';
      dot.setAttribute('aria-label', `Show slide ${index + 1}: ${slide.title || 'Featured collection'}`);
      dot.addEventListener('click', () => {
        showSlide(index);
        startTimer();
      });
      dots.appendChild(dot);
    });

    const retainedIndex = slides.findIndex(slide => slide.imageUrl === previousUrl);
    showSlide(retainedIndex >= 0 ? retainedIndex : 0);
    startTimer();
  }

  previous?.addEventListener('click', () => {
    showSlide(activeIndex - 1);
    startTimer();
  });
  next?.addEventListener('click', () => {
    showSlide(activeIndex + 1);
    startTimer();
  });

  const wrapper = rotator.closest('.hero-banner-wrapper');
  wrapper?.addEventListener('mouseenter', stopTimer);
  wrapper?.addEventListener('mouseleave', startTimer);
  wrapper?.addEventListener('focusin', stopTimer);
  wrapper?.addEventListener('focusout', event => {
    if (!wrapper.contains(event.relatedTarget)) startTimer();
  });

  window.addEventListener('heroSlidesUpdated', event => {
    const cmsSlides = Array.isArray(event.detail) ? event.detail : [];
    if (cmsSlides.length) {
      rotator.replaceChildren(...cmsSlides.filter(slide => slide.imageUrl).map(slide => {
        const image = document.createElement('img');
        image.src = typeof resolveMediaUrl === 'function' ? resolveMediaUrl(slide.imageUrl) : slide.imageUrl;
        image.alt = slide.title || 'Featured collection';
        image.dataset.badge = slide.badge || '';
        image.dataset.title = slide.title || '';
        image.dataset.subtitle = slide.subtitle || '';
        image.dataset.ctaText = slide.ctaText || '';
        image.dataset.ctaLink = slide.ctaLink || '';
        image.dataset.secondaryText = slide.secondaryText || '';
        image.dataset.secondaryLink = slide.secondaryLink || '';
        return image;
      }));
    }
    setupCarousel();
  });

  setupCarousel();
});
