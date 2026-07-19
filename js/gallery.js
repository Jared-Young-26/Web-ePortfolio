document.addEventListener('DOMContentLoaded', () => {
  const gallery = document.querySelector('[data-gallery]');

  if (!gallery) {
    return;
  }

  const cards = [...gallery.querySelectorAll('[data-gallery-card]')];
  const searchInput = gallery.querySelector('[data-gallery-search]');
  const filterButtons = [...gallery.querySelectorAll('[data-gallery-filter]')];
  const tierHeadings = [...gallery.querySelectorAll('[data-gallery-tier-heading]')];
  const resultCount = gallery.querySelector('[data-gallery-count]');
  const clearButton = gallery.querySelector('[data-gallery-clear]');
  const emptyState = gallery.querySelector('[data-gallery-empty]');
  const filterValues = new Set(filterButtons.map(button => button.dataset.galleryFilter));
  const initialFilter = new URLSearchParams(window.location.search).get('filter');
  let activeFilter = filterValues.has(initialFilter) ? initialFilter : 'all';

  const normalize = value => value.trim().toLowerCase();
  const pluralize = count => `${count} ${count === 1 ? 'project' : 'projects'}`;

  const cardMatchesFilter = card => {
    if (activeFilter === 'all') {
      return true;
    }

    return normalize(card.dataset.category || '')
      .split(/\s+/)
      .includes(activeFilter);
  };

  const cardMatchesSearch = card => {
    const query = normalize(searchInput?.value || '');

    if (!query) {
      return true;
    }

    const searchableText = [
      card.dataset.title,
      card.dataset.category,
      card.dataset.tags,
      card.textContent,
    ].join(' ');

    return normalize(searchableText).includes(query);
  };

  const updateGallery = () => {
    let visibleCount = 0;
    const visibleTiers = new Set();

    cards.forEach(card => {
      const isVisible = cardMatchesFilter(card) && cardMatchesSearch(card);
      card.hidden = !isVisible;
      visibleCount += isVisible ? 1 : 0;
      if (isVisible && card.dataset.tier) visibleTiers.add(card.dataset.tier);
    });

    tierHeadings.forEach(heading => {
      heading.hidden = !visibleTiers.has(heading.dataset.galleryTierHeading);
    });

    filterButtons.forEach(button => {
      const isActive = button.dataset.galleryFilter === activeFilter;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    if (resultCount) {
      resultCount.textContent = pluralize(visibleCount);
    }

    if (emptyState) {
      emptyState.hidden = visibleCount > 0;
    }
  };

  filterButtons.forEach(button => {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.galleryFilter || 'all';
      const url = new URL(window.location.href);

      if (activeFilter === 'all') {
        url.searchParams.delete('filter');
      } else {
        url.searchParams.set('filter', activeFilter);
      }

      window.history.replaceState({}, '', url);
      updateGallery();
    });
  });

  searchInput?.addEventListener('input', updateGallery);

  clearButton?.addEventListener('click', () => {
    activeFilter = 'all';
    const url = new URL(window.location.href);
    url.searchParams.delete('filter');
    window.history.replaceState({}, '', url);

    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }

    updateGallery();
  });

  updateGallery();
});
