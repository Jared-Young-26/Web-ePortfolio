(() => {
  const evidencePanel = document.getElementById('evidencePanel');
  const lensButtons = [...document.querySelectorAll('[data-evidence-lens]')];

  if (!evidencePanel || lensButtons.length === 0) {
    return;
  }

  const lenses = {
    operations: {
      icon: 'bi-diagram-3',
      title: 'Operations systems',
      summary: 'Ownership from intake through resolution, with repeatable tooling and clear handoffs.',
      accent: 'var(--signal-cyan)',
      items: [
        {
          title: 'Cross-system reconciliation workflow',
          detail: 'Python · finance data · DocuWare · exceptions',
          href: 'projects/project-financial-reconciliation.html',
        },
        {
          title: 'Evidence-linked troubleshooting system',
          detail: 'Local capture · replay · source traceability',
          href: 'projects/project-vision-ui.html',
        },
        {
          title: 'Senior operations ownership',
          detail: 'Client support · remediation · documentation',
          href: '#experience',
        },
      ],
    },
    security: {
      icon: 'bi-shield-lock',
      title: 'Security controls',
      summary: 'Security work designed as an operational system: policy, rollout, evidence, training, and ongoing support.',
      accent: 'var(--signal-violet)',
      items: [
        {
          title: 'ThreatLocker application control rollout',
          detail: 'Allowlisting · RMM deployment · ringed controls',
          href: 'projects/project-threatlocker.html',
        },
        {
          title: 'Credential rotation workflow',
          detail: 'PowerShell · Microsoft Graph · Hudu',
          href: 'projects/project-password-rotator.html',
        },
        {
          title: 'Defensive security foundation',
          detail: 'Security+ · CySA+ · CSAP · CyberDefense Pro',
          href: '#credentials',
        },
      ],
    },
    ai: {
      icon: 'bi-stars',
      title: 'Applied AI engineering',
      summary: 'AI used as part of an inspectable system, with evidence boundaries, reproducible experiments, and honest limitations.',
      accent: 'var(--signal-magenta)',
      items: [
        {
          title: 'Vision UI evidence grounding',
          detail: 'Capture · analysis · replay · source separation',
          href: 'projects/project-vision-ui.html',
        },
        {
          title: 'CityScapes semantic segmentation',
          detail: 'OSC training · model comparison · live demo',
          href: 'projects/project-cityscape-segmentation.html',
        },
        {
          title: 'Reproducible deep learning workflows',
          detail: 'GPU · Slurm · detection · segmentation',
          href: 'projects/project-deep-learning-on-osc.html',
        },
      ],
    },
    training: {
      icon: 'bi-easel',
      title: 'Technical communication',
      summary: 'Documentation and instruction that make complex systems understandable to operators, clients, and learners.',
      accent: 'var(--signal-amber)',
      items: [
        {
          title: 'ThreatLocker implementation training',
          detail: 'Rollout guidance · user education · support material',
          href: 'projects/project-threatlocker.html',
        },
        {
          title: 'Technical documentation and handoffs',
          detail: 'SOPs · operational evidence · reusable procedures',
          href: '#experience',
        },
        {
          title: 'Classroom and safety instruction',
          detail: 'K-12 teaching · CPR · adaptable communication',
          href: 'resume/Jared_Young_Teaching_Resume.pdf',
        },
      ],
    },
  };

  const escapeHtml = value => String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

  const renderLens = key => {
    const lens = lenses[key];

    if (!lens) {
      return;
    }

    evidencePanel.style.setProperty('--evidence-accent', lens.accent);
    evidencePanel.innerHTML = `
      <div class="evidence-panel-header">
        <span class="evidence-panel-icon" style="border-color:${lens.accent};color:${lens.accent}"><i class="bi ${escapeHtml(lens.icon)}" aria-hidden="true"></i></span>
        <div><p style="color:${lens.accent}">Selected lens</p><h3>${escapeHtml(lens.title)}</h3></div>
      </div>
      <p class="evidence-panel-summary">${escapeHtml(lens.summary)}</p>
      <div class="evidence-panel-items">
        ${lens.items.map((item, index) => `
          <a href="${escapeHtml(item.href)}">
            <span style="color:${lens.accent}">${String(index + 1).padStart(2, '0')}</span>
            <strong>${escapeHtml(item.title)}</strong>
            <small>${escapeHtml(item.detail)}</small>
          </a>
        `).join('')}
      </div>
      <div class="evidence-panel-footer"><span>Proof over proficiency scores</span><i class="bi bi-check2-circle" aria-hidden="true"></i></div>
    `;
  };

  lensButtons.forEach(button => {
    button.addEventListener('click', () => {
      lensButtons.forEach(candidate => {
        const isActive = candidate === button;
        candidate.classList.toggle('is-active', isActive);
        candidate.setAttribute('aria-selected', String(isActive));
        candidate.tabIndex = isActive ? 0 : -1;
      });

      evidencePanel.setAttribute('aria-labelledby', button.id);
      renderLens(button.dataset.evidenceLens);
    });

    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        return;
      }

      event.preventDefault();
      const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1;
      const currentIndex = lensButtons.indexOf(button);
      const nextButton = lensButtons[(currentIndex + direction + lensButtons.length) % lensButtons.length];
      nextButton.focus();
      nextButton.click();
    });
  });
})();
