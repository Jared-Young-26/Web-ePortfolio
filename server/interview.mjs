import { createHash, createHmac } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PortfolioFactsRepository, retrievePortfolioFacts } from './facts.mjs';
import {
  actualResponseCost,
  callResponsesApi,
  estimateWorstCaseCost,
  localOffTopicAnswer,
  prepareResponsesRequest,
  validateStructuredAnswer
} from './openai.mjs';
import { FileUsageLedger, UsageLedgerError } from './usage-ledger.mjs';

const MODULE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_QUESTION_CHARACTERS = 350;
const MAX_PAGE_CHARACTERS = 240;
const MAX_BODY_BYTES = 4_096;
const SESSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._~-]{7,127}$/;

const publicHeaders = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff'
};

const setHeaders = (res, headers) => {
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
};

const sendJson = (res, status, payload, extraHeaders = {}) => {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  setHeaders(res, { ...publicHeaders, ...extraHeaders });
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.end(body);
};

const sendError = (res, status, code, message, extraHeaders = {}) => sendJson(res, status, {
  error: { code, message }
}, extraHeaders);

const firstHeader = (req, name) => {
  const value = req.headers?.[name];
  return Array.isArray(value) ? value[0] : value;
};

const requestOrigin = (req, trustProxy) => {
  const hostHeader = trustProxy
    ? firstHeader(req, 'x-forwarded-host') || firstHeader(req, 'host')
    : firstHeader(req, 'host');
  if (!hostHeader) return null;

  const protocolHeader = trustProxy ? firstHeader(req, 'x-forwarded-proto') : null;
  const protocol = protocolHeader?.split(',')[0].trim()
    || (req.socket?.encrypted ? 'https' : 'http');

  try {
    return new URL(`${protocol}://${hostHeader}`).origin;
  } catch {
    return null;
  }
};

const normalizeConfiguredOrigin = value => {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

const corsFor = (req, env) => {
  const originHeader = firstHeader(req, 'origin');
  const trustProxy = env.ASSISTANT_TRUST_PROXY === '1';
  const configured = normalizeConfiguredOrigin(env.ASSISTANT_ALLOWED_ORIGIN);
  if (env.ASSISTANT_ALLOWED_ORIGIN && !configured) {
    return { allowed: false, headers: { Vary: 'Origin' } };
  }
  const expected = configured || requestOrigin(req, trustProxy);

  if (!originHeader) return { allowed: true, headers: { Vary: 'Origin' } };

  let origin;
  try {
    origin = new URL(originHeader).origin;
  } catch {
    return { allowed: false, headers: { Vary: 'Origin' } };
  }

  if (!expected || origin !== expected) return { allowed: false, headers: { Vary: 'Origin' } };

  return {
    allowed: true,
    headers: {
      Vary: 'Origin',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600'
    }
  };
};

const readBody = async req => {
  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > MAX_BODY_BYTES) throw Object.assign(new Error('too_large'), { status: 413 });
      return req.body.toString('utf8');
    }
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body) > MAX_BODY_BYTES) throw Object.assign(new Error('too_large'), { status: 413 });
      return req.body;
    }
    const serialized = JSON.stringify(req.body);
    if (Buffer.byteLength(serialized) > MAX_BODY_BYTES) throw Object.assign(new Error('too_large'), { status: 413 });
    return serialized;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('too_large'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
};

const validateRequest = value => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (typeof value.question !== 'string' || typeof value.sessionId !== 'string') return null;

  const rawQuestion = value.question.trim();
  const question = rawQuestion.replace(/\s+/g, ' ');
  const sessionId = value.sessionId.trim();
  const page = value.page === undefined ? '' : value.page;

  if (!question || [...rawQuestion].length > MAX_QUESTION_CHARACTERS) return null;
  if (!SESSION_ID_PATTERN.test(sessionId)) return null;
  if (typeof page !== 'string' || [...page].length > MAX_PAGE_CHARACTERS || /[\u0000-\u001F\u007F]/.test(page)) return null;

  return { question, sessionId, page: page.trim() };
};

const resolveIp = (req, trustProxy) => {
  if (trustProxy) {
    const forwarded = firstHeader(req, 'x-forwarded-for');
    if (forwarded) return forwarded.split(',')[0].trim().slice(0, 128);
  }
  return String(req.socket?.remoteAddress || 'unknown').slice(0, 128);
};

const identifierHash = (kind, value, secret) => {
  const input = `${kind}:${value}`;
  return secret
    ? createHmac('sha256', secret).update(input).digest('hex')
    : createHash('sha256').update(`portfolio-assistant-v1:${input}`).digest('hex');
};

const parseBudget = value => {
  const budget = value === undefined || value === '' ? 5 : Number(value);
  return Number.isFinite(budget) && budget > 0 ? budget : null;
};

const normalizeBaseUrl = value => {
  if (!value) return 'https://api.openai.com/v1';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return null;
    return url.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
};

const rateLimitResponse = (res, error, corsHeaders) => {
  const headers = { ...corsHeaders };
  if (error.retryAfterSeconds) headers['Retry-After'] = String(error.retryAfterSeconds);

  if (error.code === 'cooldown') {
    return sendError(res, 429, 'slow_down', 'Please wait a few seconds before asking another question.', headers);
  }
  if (error.code === 'daily_limit') {
    return sendError(res, 429, 'daily_limit', 'The daily question limit has been reached. Please try again tomorrow.', headers);
  }
  if (error.code === 'session_limit') {
    return sendError(res, 429, 'session_limit', 'This interview session has reached its six-question limit.', headers);
  }
  return sendError(res, 503, 'assistant_unavailable', 'The interview assistant is temporarily unavailable.', headers);
};

export const createInterviewHandler = ({
  env = process.env,
  rootDir = MODULE_ROOT,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  factsRepository,
  ledger,
  ledgerPath
} = {}) => {
  const budgetUsd = parseBudget(env.ASSISTANT_MONTHLY_BUDGET_USD);
  const repository = factsRepository || new PortfolioFactsRepository(path.join(rootDir, 'data', 'portfolio-facts.json'));
  const usageLedger = ledger || (budgetUsd
    ? new FileUsageLedger({
        filePath: ledgerPath || path.join(rootDir, '.data', 'assistant-usage.json'),
        budgetUsd,
        now
      })
    : null);

  return async function interviewHandler(req, res) {
    const cors = corsFor(req, env);
    if (!cors.allowed) {
      return sendError(res, 403, 'origin_not_allowed', 'Cross-origin requests are not allowed.', cors.headers);
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      setHeaders(res, { ...publicHeaders, ...cors.headers });
      res.removeHeader('Content-Type');
      return res.end();
    }

    if (req.method !== 'POST') {
      return sendError(res, 405, 'method_not_allowed', 'Use POST for interview questions.', {
        ...cors.headers,
        Allow: 'POST, OPTIONS'
      });
    }

    const contentType = firstHeader(req, 'content-type') || '';
    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return sendError(res, 415, 'unsupported_media_type', 'Send a JSON request body.', cors.headers);
    }

    let parsed;
    try {
      const raw = await readBody(req);
      parsed = JSON.parse(raw);
    } catch (error) {
      const status = error?.status === 413 ? 413 : 400;
      const code = status === 413 ? 'payload_too_large' : 'invalid_json';
      return sendError(res, status, code, status === 413 ? 'The request body is too large.' : 'The request body must be valid JSON.', cors.headers);
    }

    const input = validateRequest(parsed);
    if (!input) {
      return sendError(res, 400, 'invalid_request', 'Provide a question up to 350 characters and a valid sessionId.', cors.headers);
    }

    if (!usageLedger || !budgetUsd) {
      return sendError(res, 503, 'assistant_unavailable', 'The interview assistant is temporarily unavailable.', cors.headers);
    }

    let facts;
    let retrieval;
    try {
      facts = await repository.load();
      retrieval = retrievePortfolioFacts({ question: input.question, page: input.page, facts });
    } catch {
      return sendError(res, 503, 'assistant_unavailable', 'The interview assistant is temporarily unavailable.', cors.headers);
    }

    const trustProxy = env.ASSISTANT_TRUST_PROXY === '1';
    const hashSecret = env.ASSISTANT_RATE_LIMIT_SECRET || '';
    const ipKey = identifierHash('ip', resolveIp(req, trustProxy), hashSecret);
    const sessionKey = identifierHash('session', input.sessionId, hashSecret);

    if (!retrieval.onTopic) {
      let allowance;
      try {
        allowance = await usageLedger.consumeLocalRequest({ ipKey, sessionKey });
      } catch (error) {
        return error instanceof UsageLedgerError
          ? rateLimitResponse(res, error, cors.headers)
          : sendError(res, 503, 'assistant_unavailable', 'The interview assistant is temporarily unavailable.', cors.headers);
      }

      return sendJson(res, 200, {
        ...localOffTopicAnswer(),
        meta: { local: true, remaining_questions: allowance.remainingQuestions }
      }, cors.headers);
    }

    const apiKey = env.OPENAI_API_KEY?.trim();
    const baseUrl = normalizeBaseUrl(env.OPENAI_BASE_URL);
    if (!apiKey || !baseUrl) {
      return sendError(res, 503, 'assistant_unavailable', 'The interview assistant is temporarily unavailable.', cors.headers);
    }

    const requestBody = prepareResponsesRequest({ question: input.question, facts: retrieval.facts });
    const reservation = estimateWorstCaseCost(requestBody);
    let admission;

    try {
      admission = await usageLedger.reserveApiCall({
        ipKey,
        sessionKey,
        reserveUsd: reservation.usd
      });
    } catch (error) {
      return error instanceof UsageLedgerError
        ? rateLimitResponse(res, error, cors.headers)
        : sendError(res, 503, 'assistant_unavailable', 'The interview assistant is temporarily unavailable.', cors.headers);
    }

    let upstream;
    let upstreamError;
    try {
      upstream = await callResponsesApi({ requestBody, apiKey, fetchImpl, baseUrl });
    } catch (error) {
      upstreamError = error;
    }

    const actualUsd = upstream
      ? actualResponseCost(upstream.usage, reservation.usd)
      : actualResponseCost(upstreamError?.usage, reservation.usd);

    try {
      await usageLedger.finalizeReservation({
        reservationId: admission.reservationId,
        actualUsd
      });
    } catch {
      return sendError(res, 503, 'assistant_unavailable', 'The interview assistant is temporarily unavailable.', cors.headers);
    }

    if (upstreamError) {
      return sendError(res, 502, 'upstream_unavailable', 'I could not produce a grounded answer right now. Please try again later.', cors.headers);
    }

    const answer = validateStructuredAnswer(upstream.structured, retrieval.facts);
    const fallback = answer._fallback;
    delete answer._fallback;

    return sendJson(res, 200, {
      ...answer,
      meta: {
        local: false,
        fallback,
        remaining_questions: admission.remainingQuestions
      }
    }, cors.headers);
  };
};

export { MAX_QUESTION_CHARACTERS };
