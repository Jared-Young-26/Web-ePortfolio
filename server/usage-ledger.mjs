import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const LEDGER_VERSION = 1;
const DEFAULT_COOLDOWN_MS = 5_000;
const DEFAULT_DAILY_LIMIT = 20;
const DEFAULT_SESSION_LIMIT = 6;
const LOCK_STALE_MS = 30_000;
const LOCK_RETRY_MS = 25;
const LOCK_RETRIES = 40;

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const finiteNonNegative = value => Number.isFinite(value) && value >= 0;
const utcDay = milliseconds => new Date(milliseconds).toISOString().slice(0, 10);
const utcMonth = milliseconds => new Date(milliseconds).toISOString().slice(0, 7);

const freshState = () => ({
  version: LEDGER_VERSION,
  months: {},
  sessions: {},
  ips: {},
  reservations: {}
});

const validateState = state => {
  if (
    !isRecord(state)
    || state.version !== LEDGER_VERSION
    || !isRecord(state.months)
    || !isRecord(state.sessions)
    || !isRecord(state.ips)
    || !isRecord(state.reservations)
  ) {
    throw new Error('Invalid assistant usage ledger.');
  }

  for (const month of Object.values(state.months)) {
    if (
      !isRecord(month)
      || !finiteNonNegative(month.spentUsd)
      || !finiteNonNegative(month.reservedUsd)
      || !Number.isInteger(month.calls)
      || month.calls < 0
    ) throw new Error('Invalid monthly usage entry.');
  }

  for (const session of Object.values(state.sessions)) {
    if (!isRecord(session) || !Number.isInteger(session.count) || session.count < 0 || !Number.isFinite(session.updatedAt)) {
      throw new Error('Invalid session usage entry.');
    }
  }

  for (const ip of Object.values(state.ips)) {
    if (!isRecord(ip) || typeof ip.day !== 'string' || !Number.isInteger(ip.count) || ip.count < 0 || !Number.isFinite(ip.lastAcceptedAt)) {
      throw new Error('Invalid IP usage entry.');
    }
  }

  for (const reservation of Object.values(state.reservations)) {
    if (
      !isRecord(reservation)
      || typeof reservation.month !== 'string'
      || !finiteNonNegative(reservation.usd)
      || !Number.isFinite(reservation.createdAt)
    ) throw new Error('Invalid usage reservation.');
  }

  return state;
};

export class UsageLedgerError extends Error {
  constructor(code, { status = 503, retryAfterSeconds } = {}) {
    super(code);
    this.name = 'UsageLedgerError';
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const unavailable = cause => {
  const error = new UsageLedgerError('ledger_unavailable');
  error.cause = cause;
  return error;
};

export class FileUsageLedger {
  constructor({
    filePath,
    budgetUsd = 5,
    now = () => Date.now(),
    cooldownMs = DEFAULT_COOLDOWN_MS,
    dailyLimit = DEFAULT_DAILY_LIMIT,
    sessionLimit = DEFAULT_SESSION_LIMIT
  }) {
    if (!filePath) throw new TypeError('filePath is required.');
    if (!Number.isFinite(budgetUsd) || budgetUsd <= 0) throw new TypeError('budgetUsd must be positive.');

    this.filePath = filePath;
    this.lockPath = `${filePath}.lock`;
    this.budgetUsd = budgetUsd;
    this.now = now;
    this.cooldownMs = cooldownMs;
    this.dailyLimit = dailyLimit;
    this.sessionLimit = sessionLimit;
  }

  async consumeLocalRequest({ ipKey, sessionKey }) {
    return this.#mutate(state => {
      const now = this.now();
      this.#enforceRequestLimits(state, ipKey, now);
      this.#recordAcceptedRequest(state, ipKey, now);
      this.#prune(state, now);
      return { remainingQuestions: this.#remainingQuestions(state, sessionKey) };
    });
  }

  async reserveApiCall({ ipKey, sessionKey, reserveUsd }) {
    if (!finiteNonNegative(reserveUsd) || reserveUsd === 0) throw new TypeError('reserveUsd must be positive.');

    return this.#mutate(state => {
      const now = this.now();
      const monthKey = utcMonth(now);
      this.#enforceRequestLimits(state, ipKey, now);

      const session = state.sessions[sessionKey] ?? { count: 0, updatedAt: now };
      if (session.count >= this.sessionLimit) {
        throw new UsageLedgerError('session_limit', { status: 429 });
      }

      const month = state.months[monthKey] ?? { spentUsd: 0, reservedUsd: 0, calls: 0 };
      if (month.spentUsd + month.reservedUsd + reserveUsd > this.budgetUsd + Number.EPSILON) {
        throw new UsageLedgerError('budget_exhausted', { status: 503 });
      }

      const reservationId = randomUUID();
      this.#recordAcceptedRequest(state, ipKey, now);
      state.sessions[sessionKey] = { count: session.count + 1, updatedAt: now };
      state.months[monthKey] = {
        spentUsd: month.spentUsd,
        reservedUsd: month.reservedUsd + reserveUsd,
        calls: month.calls
      };
      state.reservations[reservationId] = { month: monthKey, usd: reserveUsd, createdAt: now };
      this.#prune(state, now);

      return {
        reservationId,
        remainingQuestions: this.sessionLimit - state.sessions[sessionKey].count
      };
    });
  }

  async finalizeReservation({ reservationId, actualUsd }) {
    if (!finiteNonNegative(actualUsd)) throw new TypeError('actualUsd must be non-negative.');

    return this.#mutate(state => {
      const reservation = state.reservations[reservationId];
      if (!reservation) throw new Error('Unknown usage reservation.');

      const month = state.months[reservation.month];
      if (!month) throw new Error('Reservation month is missing.');

      state.months[reservation.month] = {
        spentUsd: month.spentUsd + actualUsd,
        reservedUsd: Math.max(0, month.reservedUsd - reservation.usd),
        calls: month.calls + 1
      };
      delete state.reservations[reservationId];
      return { recordedUsd: actualUsd };
    });
  }

  #remainingQuestions(state, sessionKey) {
    const used = state.sessions[sessionKey]?.count ?? 0;
    return Math.max(0, this.sessionLimit - used);
  }

  #enforceRequestLimits(state, ipKey, now) {
    const day = utcDay(now);
    const current = state.ips[ipKey];
    const ip = current?.day === day ? current : { day, count: 0, lastAcceptedAt: 0 };
    const elapsed = now - ip.lastAcceptedAt;

    if (ip.lastAcceptedAt > 0 && elapsed < this.cooldownMs) {
      const waitMs = Math.max(0, this.cooldownMs - elapsed);
      throw new UsageLedgerError('cooldown', {
        status: 429,
        retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1_000))
      });
    }

    if (ip.count >= this.dailyLimit) {
      const nextDay = Date.parse(`${day}T00:00:00.000Z`) + 86_400_000;
      throw new UsageLedgerError('daily_limit', {
        status: 429,
        retryAfterSeconds: Math.max(1, Math.ceil((nextDay - now) / 1_000))
      });
    }
  }

  #recordAcceptedRequest(state, ipKey, now) {
    const day = utcDay(now);
    const current = state.ips[ipKey];
    const ip = current?.day === day ? current : { day, count: 0, lastAcceptedAt: 0 };
    state.ips[ipKey] = { day, count: ip.count + 1, lastAcceptedAt: now };
  }

  #prune(state, now) {
    const today = utcDay(now);
    const sessionCutoff = now - (45 * 86_400_000);

    for (const [key, entry] of Object.entries(state.ips)) {
      if (entry.day !== today) delete state.ips[key];
    }
    for (const [key, entry] of Object.entries(state.sessions)) {
      if (entry.updatedAt < sessionCutoff) delete state.sessions[key];
    }
  }

  async #mutate(mutator) {
    let lockHandle;
    try {
      await mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
      lockHandle = await this.#acquireLock();
      const state = await this.#readState();
      const result = mutator(state);
      await this.#persistState(state);
      return result;
    } catch (error) {
      if (error instanceof UsageLedgerError) throw error;
      throw unavailable(error);
    } finally {
      if (lockHandle) {
        await lockHandle.close().catch(() => {});
        await unlink(this.lockPath).catch(() => {});
      }
    }
  }

  async #acquireLock() {
    for (let attempt = 0; attempt < LOCK_RETRIES; attempt += 1) {
      try {
        return await open(this.lockPath, 'wx', 0o600);
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error;

        try {
          const metadata = await stat(this.lockPath);
          if (Date.now() - metadata.mtimeMs > LOCK_STALE_MS) {
            await unlink(this.lockPath);
            continue;
          }
        } catch (statError) {
          if (statError?.code !== 'ENOENT') throw statError;
        }
        await wait(LOCK_RETRY_MS);
      }
    }

    throw new Error('Timed out acquiring usage ledger lock.');
  }

  async #readState() {
    try {
      const raw = await readFile(this.filePath, 'utf8');
      return validateState(JSON.parse(raw));
    } catch (error) {
      if (error?.code === 'ENOENT') return freshState();
      throw error;
    }
  }

  async #persistState(state) {
    validateState(state);
    const temporaryPath = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    const contents = `${JSON.stringify(state, null, 2)}\n`;

    try {
      await writeFile(temporaryPath, contents, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      await rename(temporaryPath, this.filePath);
    } catch (error) {
      await unlink(temporaryPath).catch(() => {});
      throw error;
    }
  }
}
