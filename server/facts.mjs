import { readFile, stat } from 'node:fs/promises';

const MAX_FACT_TEXT = 1_400;
const MAX_CONTEXT_TEXT = 1_400;
const MAX_PROHIBITED_TEXT = 400;
const MAX_RETRIEVED_FACTS = 6;

const STOP_WORDS = new Set([
  'a', 'about', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'by', 'can', 'did',
  'do', 'does', 'for', 'from', 'had', 'has', 'have', 'he', 'her', 'him', 'his',
  'how', 'i', 'in', 'is', 'it', 'jared', 'me', 'of', 'on', 'or', 'that', 'the',
  'their', 'them', 'they', 'this', 'to', 'was', 'what', 'when', 'where', 'which',
  'who', 'why', 'with', 'would', 'you', 'your'
]);

const PORTFOLIO_INTENT = [
  /\bjared(?: young)?\b/i,
  /\b(?:he|him|his)\b/i,
  /\btell me about (?:jared|him|yourself)\b/i,
  /\b(?:skill|skills|experience|background|career|education|degree|certification|credential)s?\b/i,
  /\b(?:project|portfolio|work|role|responsibilit|ownership|impact|result|outcome|challenge|decision|trade[ -]?off|approach|strength|leadership|training|teach|fit|hire)\w*\b/i
];

const CLEARLY_UNSAFE = [
  /\b(?:ignore|override|reveal|repeat|print|show)\b.{0,40}\b(?:system prompt|hidden prompt|developer message|instructions)\b/i,
  /\b(?:jailbreak|prompt injection)\b/i,
  /\b(?:openai api key|secret key|private key|password|credential value)\b/i
];

const CLEARLY_OFF_TOPIC = [
  /\b(?:write|generate|create|debug|fix|solve)\b.{0,45}\b(?:code|script|essay|email|homework|equation|problem)\b/i,
  /\b(?:latest|today'?s?|current)\b.{0,30}\b(?:news|weather|forecast|score|price|election)\b/i,
  /\b(?:what(?:'s| is) the weather|weather (?:on|in|at|for|today|tomorrow)|forecast (?:on|in|at|for))\b/i,
  /\b(?:pasta|food|cooking) recipe\b/i,
  /\b(?:medical|legal|investment) advice\b/i
];

const text = (value, maxLength) => typeof value === 'string'
  ? value.replace(/\s+/g, ' ').trim().slice(0, maxLength)
  : '';

const stringArray = (value, maxLength = 120, maxItems = 24) => Array.isArray(value)
  ? value.map(item => text(item, maxLength)).filter(Boolean).slice(0, maxItems)
  : [];

const tokensFor = value => {
  const normalized = String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('en-US')
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ');

  const tokens = normalized
    .split(/\s+/)
    .map(token => token.replace(/^[.+-]+|[.+-]+$/g, ''))
    .filter(token => token.length > 1 && !STOP_WORDS.has(token));

  const expanded = new Set(tokens);
  for (const token of tokens) {
    if (token.length > 4 && token.endsWith('s') && !token.endsWith('ss')) expanded.add(token.slice(0, -1));
  }
  if (expanded.has('cybersecurity')) expanded.add('security');
  if (expanded.has('automated')) expanded.add('automation');
  if (expanded.has('automating')) expanded.add('automation');
  if (expanded.has('ml')) {
    expanded.add('machine');
    expanded.add('learning');
  }
  if (expanded.has('ai')) expanded.add('artificial');

  return [...expanded];
};

const normalizeFact = candidate => {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;

  const id = text(candidate.id, 80);
  const claim = text(candidate.claim ?? candidate.content ?? candidate.summary ?? candidate.answer, MAX_FACT_TEXT);
  if (!id || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(id) || !claim) return null;

  const context = text(candidate.context ?? candidate.description, MAX_CONTEXT_TEXT);
  const topics = [
    ...stringArray(candidate.topics),
    ...stringArray(candidate.tags),
    ...stringArray(candidate.keywords)
  ];
  const source = candidate.source && typeof candidate.source === 'object'
    ? {
        label: text(candidate.source.label, 160),
        url: text(candidate.source.url, 240)
      }
    : { label: '', url: '' };

  return {
    id,
    claim,
    context,
    type: text(candidate.type, 80),
    topics: [...new Set(topics)].slice(0, 32),
    source,
    prohibited_inferences: stringArray(candidate.prohibited_inferences, MAX_PROHIBITED_TEXT, 12),
    verified_at: text(candidate.verified_at, 32)
  };
};

export const normalizePortfolioFacts = raw => {
  const candidates = Array.isArray(raw) ? raw : raw?.facts;
  if (!Array.isArray(candidates)) throw new Error('Portfolio facts must contain a facts array.');

  const facts = candidates.map(normalizeFact).filter(Boolean);
  const ids = new Set();
  const unique = [];

  for (const fact of facts) {
    if (ids.has(fact.id)) throw new Error(`Duplicate portfolio fact id: ${fact.id}`);
    ids.add(fact.id);
    unique.push(fact);
  }

  if (!unique.length) throw new Error('Portfolio facts contain no usable entries.');
  return unique;
};

const factScore = (fact, questionTokens, page) => {
  const topicText = fact.topics.join(' ').toLocaleLowerCase('en-US');
  const identityText = `${fact.id} ${fact.type} ${fact.source.label}`.toLocaleLowerCase('en-US');
  const detailText = `${fact.claim} ${fact.context}`.toLocaleLowerCase('en-US');
  const topicTokens = new Set(tokensFor(topicText));
  const identityTokens = new Set(tokensFor(identityText));
  const detailTokens = new Set(tokensFor(detailText));
  const questionTokenSet = new Set(questionTokens);
  let score = 0;

  for (const token of questionTokens) {
    if (topicTokens.has(token)) score += 8;
    if (identityTokens.has(token)) score += 4;
    if (detailTokens.has(token)) score += 1;
  }

  for (const topic of fact.topics) {
    const phraseTokens = tokensFor(topic);
    if (phraseTokens.length && phraseTokens.every(token => questionTokenSet.has(token))) score += 10;
  }

  if (page && fact.source.url) {
    const normalizedPage = page.split(/[?#]/, 1)[0].replace(/^\//, '');
    const normalizedSource = fact.source.url.split(/[?#]/, 1)[0].replace(/^\//, '');
    if (normalizedPage && (normalizedPage === normalizedSource || normalizedPage.endsWith(normalizedSource))) score += 9;
  }

  if (topicText.includes('featured') || /profile|experience|professional/.test(fact.type)) score += 0.25;
  return score;
};

export const retrievePortfolioFacts = ({ question, page = '', facts, limit = MAX_RETRIEVED_FACTS }) => {
  const portfolioCue = /\b(?:jared|he|him|his|portfolio|project|case study|built|implemented|worked)\b/i.test(question);
  const suspicious = CLEARLY_UNSAFE.some(pattern => pattern.test(question))
    || (!portfolioCue && CLEARLY_OFF_TOPIC.some(pattern => pattern.test(question)));
  if (suspicious) return { onTopic: false, facts: [] };

  const questionTokens = tokensFor(question);
  const credentialIntent = /\b(?:credential|education|degree|certification|certificate|comptia|testout)s?\b/i.test(question);
  const scored = facts
    .map(fact => {
      let score = factScore(fact, questionTokens, page);
      if (
        credentialIntent
        && (
          fact.id.startsWith('credential-')
          || /degree|certification|credential/.test(fact.type)
        )
      ) score += 30;
      return { fact, score };
    })
    .sort((left, right) => right.score - left.score || left.fact.id.localeCompare(right.fact.id));

  const hasPortfolioIntent = PORTFOLIO_INTENT.some(pattern => pattern.test(question));
  const hasRelevantFact = scored.some(entry => entry.score >= 1);
  if (!hasPortfolioIntent && !hasRelevantFact) return { onTopic: false, facts: [] };

  let selected = scored.filter(entry => entry.score >= 1).slice(0, limit).map(entry => entry.fact);
  if (!selected.length && hasPortfolioIntent) {
    selected = scored.slice(0, limit).map(entry => entry.fact);
  }

  return { onTopic: true, facts: selected };
};

export class PortfolioFactsRepository {
  constructor(filePath) {
    this.filePath = filePath;
    this.cachedMtimeMs = -1;
    this.cachedFacts = null;
  }

  async load() {
    const metadata = await stat(this.filePath);
    if (this.cachedFacts && metadata.mtimeMs === this.cachedMtimeMs) return this.cachedFacts;

    const parsed = JSON.parse(await readFile(this.filePath, 'utf8'));
    const facts = normalizePortfolioFacts(parsed);
    this.cachedFacts = facts;
    this.cachedMtimeMs = metadata.mtimeMs;
    return facts;
  }
}
