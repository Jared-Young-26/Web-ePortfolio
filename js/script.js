const portfolioScriptSource = document.currentScript?.src;

const initPortfolio = () => {
  const backToTopButton = document.getElementById('backToTop');
  const contactForm = document.getElementById('contactForm');
  const navLinks = document.querySelectorAll('.portfolio-nav .nav-link, .signal-nav .nav-link');
  const hasBootstrapNav = Boolean(window.bootstrap?.Collapse && window.bootstrap?.Dropdown);

  if (document.body.classList.contains('project-page')) {
    const projectSignals = [
      document.querySelector('.project-hero .eyebrow')?.textContent,
      document.querySelector('.project-hero h1')?.textContent,
    ].join(' ').toLowerCase();

    const accent = /threat|security|password|hudu|microsoft graph|ethical hacking/.test(projectSignals)
      ? 'security'
      : /ai|ml|learning|vision|segmentation|ocr|neural|optimization|dqn/.test(projectSignals)
        ? 'ai'
        : /research|literature|algorithm/.test(projectSignals)
          ? 'research'
          : /hardware|pc |tinkercad|pill box|electrical/.test(projectSignals)
            ? 'hardware'
            : 'operations';

    document.body.dataset.projectAccent = accent;

    const projectMain = document.querySelector('main');
    if (projectMain && !projectMain.id) projectMain.id = 'projectMain';

    if (projectMain && !document.querySelector('.skip-link')) {
      const skipLink = document.createElement('a');
      skipLink.className = 'skip-link';
      skipLink.href = `#${projectMain.id}`;
      skipLink.textContent = 'Skip to project content';
      document.body.prepend(skipLink);
    }

    const usedHeadingIds = new Set();
    document.querySelectorAll('.project-story h2').forEach((heading, index) => {
      if (heading.id) {
        usedHeadingIds.add(heading.id);
        return;
      }

      const baseId = heading.textContent
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `section-${index + 1}`;
      let headingId = baseId;
      let suffix = 2;
      while (usedHeadingIds.has(headingId)) headingId = `${baseId}-${suffix++}`;
      usedHeadingIds.add(headingId);
      heading.id = headingId;
    });

    if (!document.querySelector('link[data-signal-fonts]')) {
      const fonts = document.createElement('link');
      fonts.rel = 'stylesheet';
      fonts.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap';
      fonts.dataset.signalFonts = 'true';
      document.head.append(fonts);
    }
  }

  const closeDropdowns = () => {
    document.querySelectorAll('.portfolio-nav .portfolio-dropdown.show').forEach(menu => {
      menu.classList.remove('show');
      menu.closest('.nav-split-item')
        ?.querySelector('.nav-dropdown-toggle')
        ?.setAttribute('aria-expanded', 'false');
    });
  };

  if (!hasBootstrapNav) {
    document.querySelectorAll('[data-bs-toggle="collapse"][data-bs-target]').forEach(button => {
      const target = document.querySelector(button.dataset.bsTarget);

      if (!target) return;

      button.addEventListener('click', () => {
        const isOpen = target.classList.toggle('show');
        button.setAttribute('aria-expanded', String(isOpen));
      });
    });

  }

  if (!window.__portfolioDropdownControlsBound) {
    window.__portfolioDropdownControlsBound = true;

    document.addEventListener('click', event => {
      const dropdownButton = event.target.closest('.portfolio-nav .nav-dropdown-toggle');

      if (!dropdownButton) {
        if (!event.target.closest('.portfolio-nav .nav-split-item')) {
          closeDropdowns();
        }
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const menu = dropdownButton.closest('.nav-split-item')?.querySelector('.portfolio-dropdown');
      const shouldOpen = !menu?.classList.contains('show');

      closeDropdowns();

      if (menu && shouldOpen) {
        menu.classList.add('show');
        dropdownButton.setAttribute('aria-expanded', 'true');
      }
    }, true);

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        closeDropdowns();
      }
    });
  }

  if (backToTopButton) {
    window.addEventListener('scroll', () => {
      backToTopButton.classList.toggle('d-none', window.scrollY <= 500);
    });

    backToTopButton.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (contactForm) {
    const fields = [...contactForm.querySelectorAll('input, textarea, select')];
    const updateFieldValidity = field => {
      if (field.validity.valid) field.removeAttribute('aria-invalid');
      else field.setAttribute('aria-invalid', 'true');
    };

    fields.forEach(field => {
      field.addEventListener('input', () => updateFieldValidity(field));
      field.addEventListener('change', () => updateFieldValidity(field));
    });

    contactForm.addEventListener('submit', event => {
      if (!contactForm.checkValidity()) {
        event.preventDefault();
        event.stopPropagation();
        fields.forEach(updateFieldValidity);
        fields.find(field => !field.validity.valid)?.focus();
      }

      contactForm.classList.add('was-validated');
    });
  }

  const sections = [...navLinks]
    .map(link => link.getAttribute('href'))
    .filter(href => href && href.startsWith('#'))
    .map(href => document.querySelector(href))
    .filter(Boolean);

  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;

        navLinks.forEach(link => {
          const isActive = link.getAttribute('href') === `#${entry.target.id}`;
          link.classList.toggle('active', isActive);
        });
      });
    }, { rootMargin: '-35% 0px -55% 0px' });

    sections.forEach(section => observer.observe(section));
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPortfolio);
} else {
  initPortfolio();
}

if (portfolioScriptSource && !document.querySelector('script[data-portfolio-interview-loader]')) {
  const assistantScript = document.createElement('script');
  assistantScript.src = new URL('interview-assistant.js', portfolioScriptSource).href;
  assistantScript.dataset.portfolioInterviewLoader = 'true';
  assistantScript.async = false;
  document.body.append(assistantScript);
}
