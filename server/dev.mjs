import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadEnvLocal } from './env.mjs';
import { createInterviewHandler } from './interview.mjs';

const MODULE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIRECTORIES = new Set(['artifacts', 'css', 'images', 'js', 'projects', 'resume']);
const PUBLIC_ROOT_FILES = new Set(['favicon.ico', 'index.html', 'robots.txt', 'site.webmanifest', 'sitemap.xml']);
const PUBLIC_DATA_FILES = new Set(['assistant-starters.json', 'portfolio-facts.json']);

const MIME_TYPES = new Map([
  ['.avif', 'image/avif'],
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.mp4', 'video/mp4'],
  ['.pdf', 'application/pdf'],
  ['.png', 'image/png'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.xml', 'application/xml; charset=utf-8']
]);

const notFound = res => {
  res.writeHead(404, {
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end('Not found');
};

const allowedPublicPath = relativePath => {
  const parts = relativePath.split(path.sep).filter(Boolean);
  if (parts.some(part => part.startsWith('.'))) return false;
  if (parts.length === 1) return PUBLIC_ROOT_FILES.has(parts[0]);
  if (parts.length === 2 && parts[0] === 'data') return PUBLIC_DATA_FILES.has(parts[1]);
  return PUBLIC_DIRECTORIES.has(parts[0]);
};

const requestedFile = pathname => {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  if (decoded.includes('\0')) return null;
  if (decoded === '/') return 'index.html';
  if (decoded.endsWith('/')) return `${decoded.slice(1)}index.html`;
  return decoded.replace(/^\/+/, '');
};

export const serveStatic = async (req, res, rootDir) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return notFound(res);

  let pathname;
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch {
    return notFound(res);
  }

  const relativePath = requestedFile(pathname);
  if (!relativePath || !allowedPublicPath(relativePath)) return notFound(res);

  const candidate = path.resolve(rootDir, relativePath);
  if (!candidate.startsWith(`${path.resolve(rootDir)}${path.sep}`)) return notFound(res);

  let resolved;
  let metadata;
  try {
    resolved = await realpath(candidate);
    if (!resolved.startsWith(`${await realpath(rootDir)}${path.sep}`)) return notFound(res);
    metadata = await stat(resolved);
  } catch {
    return notFound(res);
  }

  if (!metadata.isFile()) return notFound(res);

  const contentType = MIME_TYPES.get(path.extname(resolved).toLowerCase()) || 'application/octet-stream';
  res.writeHead(200, {
    'Cache-Control': 'no-cache',
    'Content-Length': metadata.size,
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff'
  });

  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(resolved);
  stream.on('error', () => {
    if (!res.headersSent) notFound(res);
    else res.destroy();
  });
  stream.pipe(res);
};

export const createDevServer = ({ rootDir = MODULE_ROOT, interviewHandler } = {}) => {
  const apiHandler = interviewHandler || createInterviewHandler({ rootDir });

  return http.createServer(async (req, res) => {
    let pathname = '';
    try {
      pathname = new URL(req.url, 'http://localhost').pathname;
    } catch {
      return notFound(res);
    }

    if (pathname === '/api/interview') {
      try {
        return await apiHandler(req, res);
      } catch {
        if (!res.headersSent) {
          res.writeHead(500, {
            'Cache-Control': 'no-store',
            'Content-Type': 'application/json; charset=utf-8'
          });
          return res.end(JSON.stringify({
            error: { code: 'assistant_unavailable', message: 'The interview assistant is temporarily unavailable.' }
          }));
        }
        return res.destroy();
      }
    }

    return serveStatic(req, res, rootDir);
  });
};

export const startDevServer = async ({ rootDir = MODULE_ROOT } = {}) => {
  await loadEnvLocal({ cwd: rootDir });
  const port = Number.parseInt(process.env.PORT || '4173', 10);
  const host = process.env.HOST || '127.0.0.1';
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('PORT must be between 1 and 65535.');

  const server = createDevServer({ rootDir });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });

  // This startup message intentionally contains no configuration values beyond
  // the local URL and never logs request bodies or prompt text.
  process.stdout.write(`Portfolio dev server: http://${host}:${port}\n`);
  return server;
};

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  startDevServer().catch(() => {
    process.stderr.write('Unable to start the portfolio dev server.\n');
    process.exitCode = 1;
  });
}
