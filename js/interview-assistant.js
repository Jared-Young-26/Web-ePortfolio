(() => {
  if (window.__portfolioInterviewAssistantLoaded) {
    return;
  }

  window.__portfolioInterviewAssistantLoaded = true;

  const scriptSource = document.currentScript?.src || new URL('js/interview-assistant.js', window.location.href).href;
  const siteRootUrl = new URL('../', scriptSource);

  if (!document.querySelector('link[data-interview-assistant-styles]')) {
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = new URL('css/interview-assistant.css', siteRootUrl).href;
    styles.dataset.interviewAssistantStyles = 'true';
    document.head.append(styles);
  }

  if (!document.querySelector('link[href*="bootstrap-icons"]')) {
    const icons = document.createElement('link');
    icons.rel = 'stylesheet';
    icons.href = 'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css';
    document.head.append(icons);
  }

  if (!document.getElementById('interviewLauncher')) {
    document.body.insertAdjacentHTML('beforeend', `
      <button class="interview-launcher" id="interviewLauncher" type="button" aria-expanded="false" aria-controls="interviewPanel" aria-label="Open portfolio interview assistant">
        <i class="bi bi-stars" aria-hidden="true"></i>
        <span class="interview-launcher-pulse" aria-hidden="true"></span>
        <span class="interview-launcher-label">Ask about Jared's work</span>
      </button>
      <section class="interview-panel" id="interviewPanel" role="dialog" aria-modal="false" aria-labelledby="interviewTitle" hidden>
        <header class="interview-header">
          <div class="interview-identity">
            <span class="interview-mark"><i class="bi bi-stars" aria-hidden="true"></i></span>
            <div><p>Evidence-grounded AI</p><h2 id="interviewTitle">Portfolio Interview Assistant</h2></div>
          </div>
          <button type="button" id="interviewClose" aria-label="Close interview assistant"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        </header>
        <div class="interview-trust-strip"><i class="bi bi-shield-check" aria-hidden="true"></i> Answers from verified public portfolio sources</div>
        <div class="interview-messages" id="interviewMessages" aria-live="polite" aria-label="Assistant conversation">
          <div class="interview-message assistant-message">
            <p>I can answer questions about Jared's systems work, security background, automation, applied AI, and professional approach.</p>
            <small>I'm not Jared, and I won't guess beyond the published evidence.</small>
          </div>
        </div>
        <div class="interview-starters" id="interviewStarters" aria-label="Suggested questions">
          <p>Try a verified question</p>
          <div class="interview-starter-list" id="interviewStarterList"></div>
        </div>
        <form class="interview-form" id="interviewForm">
          <label for="interviewQuestion">Ask about skills, projects, decisions, or evidence</label>
          <div class="interview-input-row">
            <textarea id="interviewQuestion" name="question" rows="2" maxlength="350" placeholder="What did Jared own on the ThreatLocker rollout?" required></textarea>
            <button type="submit" id="interviewSubmit" aria-label="Send question"><i class="bi bi-arrow-up" aria-hidden="true"></i></button>
          </div>
          <div class="interview-form-meta"><span>Do not enter confidential or personal information.</span><span id="interviewCount">0/350</span></div>
        </form>
        <footer class="interview-footer">
          <button type="button" id="interviewReset"><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i> Reset</button>
          <span>Portfolio-only · 6 custom questions per session</span>
        </footer>
      </section>
    `);
  }

  const launcher = document.getElementById('interviewLauncher');
  const panel = document.getElementById('interviewPanel');
  const closeButton = document.getElementById('interviewClose');
  const resetButton = document.getElementById('interviewReset');
  const form = document.getElementById('interviewForm');
  const questionInput = document.getElementById('interviewQuestion');
  const submitButton = document.getElementById('interviewSubmit');
  const count = document.getElementById('interviewCount');
  const messages = document.getElementById('interviewMessages');
  const starterList = document.getElementById('interviewStarterList');

  if (!launcher || !panel || !form || !questionInput || !messages || !starterList) {
    return;
  }

  const isProjectPage = /\/projects\/project-[^/]+\.html$/.test(window.location.pathname);
  if (isProjectPage) {
    const launcherLabel = launcher.querySelector('.interview-launcher-label');
    const welcome = messages.querySelector('.assistant-message p');
    if (launcherLabel) launcherLabel.textContent = 'Ask about this project';
    if (welcome) welcome.textContent = 'I can explain this project’s scope, decisions, evidence, limitations, and how it connects to Jared’s broader systems work.';
  }

  const SESSION_LIMIT = 6;
  const COOLDOWN_MS = 5000;
  const sessionStorageKey = 'portfolioInterviewSession';
  const countStorageKey = 'portfolioInterviewCustomCount';
  const initialMessageMarkup = messages.innerHTML;
  const fallbackStarters = [
    {
      id: 'professional-summary',
      question: 'Give me the 60-second professional summary.',
      answer: 'Jared is a Software Engineer at Moreland Connect, where he modernizes Java applications. Previously, he was promoted to Senior Operations Engineer at ThreatSpike Labs. He completed his M.S. in Artificial Intelligence at Kent State in December 2026. His LifeOps capstone shows how an AI-assisted change can be checked against the original request.',
      sources: [
        { label: 'Employment history', url: 'index.html#experience' },
        { label: 'Flagship systems', url: 'index.html#systems' },
      ],
      followups: ['What best shows senior ownership?', 'How has Jared applied AI?'],
    },
    {
      id: 'senior-ownership',
      question: 'Which work best demonstrates senior operations ownership?',
      answer: 'Financial Reconciliation Automation is the strongest public example. Jared describes building a Python workflow across finance records, Microsoft email data, DocuWare, and SQLite-backed state, with twice-daily reporting and separate exception files for manual review. The case study ties the process to seven-figure operational exposure; it does not claim the automation saved or recovered seven figures.',
      sources: [
        { label: 'Financial Reconciliation', url: 'projects/project-financial-reconciliation.html' },
      ],
      followups: ['What systems did the workflow connect?', 'What guardrails were built in?'],
    },
    {
      id: 'security-automation',
      question: 'Show me Jared’s security automation experience.',
      answer: 'Two projects provide direct evidence. The ThreatLocker implementation combines application control, RMM deployment logic, documentation, and user training; the password-rotation workflow uses PowerShell, Microsoft Graph, and Hudu to reduce manual credential-administration steps. Both are presented as operational systems rather than isolated scripts.',
      sources: [
        { label: 'ThreatLocker', url: 'projects/project-threatlocker.html' },
        { label: 'Password Rotation', url: 'projects/project-password-rotator.html' },
      ],
      followups: ['What did Jared own in the ThreatLocker rollout?', 'How was human review preserved?'],
    },
    {
      id: 'applied-ai',
      question: 'How has Jared applied AI to real tools?',
      answer: 'For his LifeOps capstone, Jared traced a KitchenOps grocery-list feature from a request to independently checked code. In a separate team project, he studied taxi forecasts across four cities and compared predictions with observed arrivals. His Vision UI work uses OCR to help engineers review desktop activity.',
      sources: [
        { label: 'Vision UI', url: 'projects/project-vision-ui.html' },
        { label: 'LifeOps', url: 'index.html#lifeops' },
        { label: 'Taxi Arrival Query Lab', url: 'index.html#taxi-lab' },
      ],
      followups: ['How does Jared approach trustworthy AI?', 'Which AI work is publicly deployed?'],
    },
  ];

  let starters = fallbackStarters;
  let factById = new Map();
  let lastRequestAt = 0;
  let loadingMessage = null;

  const getSessionId = () => {
    let sessionId = sessionStorage.getItem(sessionStorageKey);

    if (!sessionId) {
      sessionId = window.crypto?.randomUUID?.() || `portfolio-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem(sessionStorageKey, sessionId);
    }

    return sessionId;
  };

  const getCustomCount = () => Number.parseInt(sessionStorage.getItem(countStorageKey) || '0', 10) || 0;
  const setCustomCount = value => sessionStorage.setItem(countStorageKey, String(Math.max(0, value)));

  const normalizeFacts = payload => {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.facts)) return payload.facts;
    if (Array.isArray(payload?.items)) return payload.items;
    return [];
  };

  const normalizeStarters = payload => {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.starters)) return payload.starters;
    if (Array.isArray(payload?.questions)) return payload.questions;
    return [];
  };

  const sourceFromFact = sourceId => {
    const fact = factById.get(sourceId);

    if (!fact?.source) return null;

    return {
      label: fact.source.label || fact.claim || 'Portfolio evidence',
      url: fact.source.url,
    };
  };

  const normalizeSources = result => {
    const direct = Array.isArray(result?.sources) ? result.sources : [];
    const ids = Array.isArray(result?.source_ids) ? result.source_ids : [];
    const resolved = ids.map(sourceFromFact).filter(Boolean);

    return [...direct, ...resolved]
      .filter(source => source && typeof source.label === 'string' && typeof source.url === 'string')
      .filter((source, index, all) => all.findIndex(candidate => candidate.url === source.url) === index)
      .slice(0, 4);
  };

  const normalizeStarter = record => ({
    id: record.id || record.slug || record.key,
    question: record.question || record.prompt || record.label,
    answer: record.answer || record.response,
    sources: normalizeSources(record),
    source_ids: record.source_ids || [],
    followups: record.followups || record.follow_up_questions || [],
  });

  const safeSourceUrl = value => {
    try {
      const url = new URL(value, siteRootUrl);
      const allowed = url.origin === window.location.origin || ['https:'].includes(url.protocol);
      return allowed ? url.href : null;
    } catch {
      return null;
    }
  };

  const buildEvidence = sources => {
    const validSources = sources
      .map(source => ({ ...source, safeUrl: safeSourceUrl(source.url) }))
      .filter(source => source.safeUrl);

    if (validSources.length === 0) return null;

    const wrapper = document.createElement('div');
    wrapper.className = 'interview-evidence';

    validSources.forEach(source => {
      const link = document.createElement('a');
      link.href = source.safeUrl;
      link.textContent = source.label;

      if (new URL(source.safeUrl).origin !== window.location.origin) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }

      const icon = document.createElement('i');
      icon.className = 'bi bi-box-arrow-up-right';
      icon.setAttribute('aria-hidden', 'true');
      link.append(' ', icon);
      wrapper.append(link);
    });

    return wrapper;
  };

  const buildFollowups = followups => {
    const items = Array.isArray(followups) ? followups.filter(Boolean).slice(0, 2) : [];

    if (items.length === 0) return null;

    const wrapper = document.createElement('div');
    wrapper.className = 'interview-followups';

    items.forEach(followup => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `↳ ${followup}`;
      button.addEventListener('click', () => {
        questionInput.value = followup;
        updateCount();
        questionInput.focus();
      });
      wrapper.append(button);
    });

    return wrapper;
  };

  const appendMessage = ({ role, text, sources = [], followups = [], note = '' }) => {
    const message = document.createElement('div');
    message.className = `interview-message ${role === 'user' ? 'user-message' : 'assistant-message'}`;

    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    message.append(paragraph);

    const evidence = buildEvidence(sources);
    const followupList = buildFollowups(followups);

    if (evidence) message.append(evidence);
    if (followupList) message.append(followupList);

    if (note) {
      const small = document.createElement('small');
      small.textContent = note;
      message.append(small);
    }

    messages.append(message);
    messages.scrollTop = messages.scrollHeight;
    return message;
  };

  const setLoading = isLoading => {
    submitButton.disabled = isLoading;
    questionInput.disabled = isLoading;

    if (isLoading) {
      loadingMessage = document.createElement('div');
      loadingMessage.className = 'interview-message assistant-message is-loading';

      const icon = document.createElement('i');
      icon.className = 'bi bi-stars';
      icon.setAttribute('aria-hidden', 'true');
      loadingMessage.append(icon, document.createTextNode(' Reviewing portfolio evidence…'));
      messages.append(loadingMessage);
      messages.scrollTop = messages.scrollHeight;
    } else {
      loadingMessage?.remove();
      loadingMessage = null;
      questionInput.disabled = false;
      submitButton.disabled = false;
    }
  };

  const updateCount = () => {
    count.textContent = `${questionInput.value.length}/350`;
  };

  const openPanel = () => {
    panel.hidden = false;
    document.body.classList.add('interview-assistant-open');
    launcher.setAttribute('aria-expanded', 'true');
    window.setTimeout(() => questionInput.focus(), 30);
  };

  const closePanel = () => {
    panel.hidden = true;
    document.body.classList.remove('interview-assistant-open');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.focus();
  };

  const renderStarterButtons = () => {
    starterList.replaceChildren();

    starters.slice(0, 6).forEach(starter => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.starterId = starter.id;
      button.textContent = starter.question;
      button.addEventListener('click', () => answerStarter(starter));
      starterList.append(button);
    });
  };

  const answerStarter = starter => {
    appendMessage({ role: 'user', text: starter.question });
    appendMessage({
      role: 'assistant',
      text: starter.answer,
      sources: normalizeSources(starter),
      followups: starter.followups,
      note: 'Verified starter answer · no API call used',
    });
  };

  const loadEvidenceData = async () => {
    const [factsResult, startersResult] = await Promise.allSettled([
      fetch(new URL('data/portfolio-facts.json', siteRootUrl), { cache: 'no-store' }).then(response => response.ok ? response.json() : Promise.reject(new Error('Facts unavailable'))),
      fetch(new URL('data/assistant-starters.json', siteRootUrl), { cache: 'no-store' }).then(response => response.ok ? response.json() : Promise.reject(new Error('Starters unavailable'))),
    ]);

    if (factsResult.status === 'fulfilled') {
      factById = new Map(normalizeFacts(factsResult.value).filter(fact => fact?.id).map(fact => [fact.id, fact]));
    }

    if (startersResult.status === 'fulfilled') {
      const loaded = normalizeStarters(startersResult.value).map(normalizeStarter).filter(starter => starter.id && starter.question && starter.answer);
      if (loaded.length > 0) starters = loaded;
    }

    renderStarterButtons();
  };

  const requestAnswer = async question => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 25000);

    try {
      const response = await fetch(new URL('api/interview', siteRootUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          question,
          sessionId: getSessionId(),
          page: `${window.location.pathname}${window.location.hash}`,
        }),
        signal: controller.signal,
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        const error = new Error(payload.error || 'The assistant is temporarily unavailable.');
        error.status = response.status;
        error.retryAfter = payload.retryAfter;
        throw error;
      }

      return payload;
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const submitQuestion = async rawQuestion => {
    const question = rawQuestion.trim();

    if (!question || question.length > 350) {
      questionInput.focus();
      return;
    }

    if (getCustomCount() >= SESSION_LIMIT) {
      appendMessage({
        role: 'assistant',
        text: 'This session has reached its six-question limit. You can still use the verified starter questions or contact Jared directly.',
        sources: [{ label: 'Contact Jared', url: 'index.html#contact' }],
      });
      return;
    }

    const elapsed = Date.now() - lastRequestAt;
    if (lastRequestAt && elapsed < COOLDOWN_MS) {
      appendMessage({
        role: 'assistant',
        text: `Please wait ${Math.ceil((COOLDOWN_MS - elapsed) / 1000)} seconds before sending another custom question.`,
      });
      return;
    }

    lastRequestAt = Date.now();
    appendMessage({ role: 'user', text: question });
    questionInput.value = '';
    updateCount();
    setLoading(true);

    try {
      const result = await requestAnswer(question);
      setCustomCount(getCustomCount() + 1);
      appendMessage({
        role: 'assistant',
        text: result.answer || 'I could not find enough verified portfolio evidence to answer that responsibly.',
        sources: normalizeSources(result),
        followups: result.followups,
        note: result.support === 'unsupported' ? 'No supported claim found · ask Jared directly for context' : 'Generated from approved portfolio evidence',
      });
    } catch (error) {
      const message = error.name === 'AbortError'
        ? 'The evidence review timed out. Please try a shorter portfolio question.'
        : error.status === 429
          ? 'The assistant’s usage guardrail is active. Please try again later or contact Jared directly.'
          : 'The live assistant is temporarily unavailable. The verified starter answers still work without an API call.';

      appendMessage({
        role: 'assistant',
        text: message,
        sources: error.status === 429 ? [{ label: 'Contact Jared', url: 'index.html#contact' }] : [],
      });
    } finally {
      setLoading(false);
      questionInput.focus();
    }
  };

  launcher.addEventListener('click', () => panel.hidden ? openPanel() : closePanel());
  closeButton?.addEventListener('click', closePanel);

  resetButton?.addEventListener('click', () => {
    messages.innerHTML = initialMessageMarkup;
    questionInput.value = '';
    updateCount();
    questionInput.focus();
  });

  questionInput.addEventListener('input', updateCount);
  questionInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    submitQuestion(questionInput.value);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) closePanel();
  });

  loadEvidenceData();
  updateCount();
})();
