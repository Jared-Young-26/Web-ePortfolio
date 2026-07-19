import { readFile } from 'node:fs/promises';
import path from 'node:path';

const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

const parseValue = rawValue => {
  const value = rawValue.trim();

  if (value.length >= 2) {
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.at(-1) === quote) {
      const inner = value.slice(1, -1);
      return quote === '"'
        ? inner.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\\\/g, '\\')
        : inner;
    }
  }

  const commentAt = value.search(/\s#/);
  return (commentAt === -1 ? value : value.slice(0, commentAt)).trim();
};

export const parseEnv = source => {
  const parsed = {};

  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const normalized = line.startsWith('export ') ? line.slice(7).trimStart() : line;
    const separator = normalized.indexOf('=');
    if (separator < 1) continue;

    const key = normalized.slice(0, separator).trim();
    if (!ENV_KEY.test(key)) continue;

    parsed[key] = parseValue(normalized.slice(separator + 1));
  }

  return parsed;
};

export const loadEnvLocal = async ({ cwd = process.cwd(), env = process.env } = {}) => {
  const envPath = path.join(cwd, '.env.local');
  let source;

  try {
    source = await readFile(envPath, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }

  for (const [key, value] of Object.entries(parseEnv(source))) {
    if (env[key] === undefined) env[key] = value;
  }

  return true;
};
