document.addEventListener('DOMContentLoaded', () => {
  const viewers = document.querySelectorAll('[data-deck-viewer]');

  viewers.forEach(viewer => {
    const slideBase = viewer.dataset.slideBase;
    const slideCount = Number.parseInt(viewer.dataset.slideCount || '0', 10);
    const deckTitle = viewer.dataset.deckTitle || 'Slide deck';
    const slideImage = viewer.querySelector('[data-deck-slide]');
    const previousButton = viewer.querySelector('[data-deck-prev]');
    const nextButton = viewer.querySelector('[data-deck-next]');
    const counter = viewer.querySelector('[data-deck-counter]');
    const thumbnails = viewer.querySelector('[data-deck-thumbnails]');

    if (!slideBase || !slideCount || !slideImage || !previousButton || !nextButton || !counter || !thumbnails) {
      return;
    }

    let currentSlide = 1;
    const thumbnailButtons = [];
    const slidePath = index => `${slideBase}/slide-${String(index).padStart(2, '0')}.png`;

    for (let index = 1; index <= slideCount; index += 1) {
      const button = document.createElement('button');
      const image = document.createElement('img');

      button.type = 'button';
      button.className = 'deck-thumbnail';
      button.setAttribute('aria-label', `Show slide ${index} of ${slideCount}`);
      button.dataset.slideIndex = String(index);

      image.src = slidePath(index);
      image.alt = '';
      image.loading = index <= 3 ? 'eager' : 'lazy';
      image.decoding = 'async';

      button.append(image);
      button.addEventListener('click', () => showSlide(index));
      thumbnails.append(button);
      thumbnailButtons.push(button);
    }

    const updateControls = () => {
      slideImage.src = slidePath(currentSlide);
      slideImage.alt = `${deckTitle} slide ${currentSlide} of ${slideCount}`;
      counter.textContent = `Slide ${currentSlide} of ${slideCount}`;
      previousButton.disabled = currentSlide === 1;
      nextButton.disabled = currentSlide === slideCount;

      thumbnailButtons.forEach(button => {
        const isActive = Number.parseInt(button.dataset.slideIndex, 10) === currentSlide;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-current', isActive ? 'true' : 'false');
      });

      const activeThumbnail = thumbnailButtons[currentSlide - 1];
      if (activeThumbnail) {
        activeThumbnail.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    };

    function showSlide(index) {
      currentSlide = Math.min(Math.max(index, 1), slideCount);
      updateControls();
    }

    previousButton.addEventListener('click', () => showSlide(currentSlide - 1));
    nextButton.addEventListener('click', () => showSlide(currentSlide + 1));

    viewer.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        showSlide(currentSlide - 1);
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        showSlide(currentSlide + 1);
      }
    });

    updateControls();
  });
});
