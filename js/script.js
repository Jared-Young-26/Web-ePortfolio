const initPortfolio = () => {
  const backToTopButton = document.getElementById('backToTop');
  const contactForm = document.getElementById('contactForm');
  const navLinks = document.querySelectorAll('.portfolio-nav .nav-link');
  const hasBootstrapNav = Boolean(window.bootstrap?.Collapse && window.bootstrap?.Dropdown);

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
    contactForm.addEventListener('submit', event => {
      if (!contactForm.checkValidity()) {
        event.preventDefault();
        event.stopPropagation();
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
