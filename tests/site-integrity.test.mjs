import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJECTS = path.join(ROOT, 'projects');

const exists = async filePath => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

const htmlEntities = value => value
  .replaceAll('&amp;', '&')
  .replaceAll('&#39;', "'")
  .replaceAll('&quot;', '"');

const localReference = value => {
  const normalized = htmlEntities(value.trim());
  if (!normalized || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(normalized)) return null;

  const [withoutHash, fragment = ''] = normalized.split('#', 2);
  const withoutQuery = withoutHash.split('?', 1)[0];
  return { path: decodeURIComponent(withoutQuery), fragment: decodeURIComponent(fragment) };
};

const resolveReference = (sourceFile, reference) => reference.startsWith('/')
  ? path.join(ROOT, reference.slice(1))
  : path.resolve(path.dirname(sourceFile), reference || path.basename(sourceFile));

const htmlPages = async () => {
  const projectPages = (await readdir(PROJECTS))
    .filter(name => name.endsWith('.html'))
    .map(name => path.join(PROJECTS, name));
  return [path.join(ROOT, 'index.html'), ...projectPages];
};

test('public HTML pages have valid local asset and navigation references', async () => {
  const failures = [];

  for (const file of await htmlPages()) {
    const markup = await readFile(file, 'utf8');
    const references = [...markup.matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)]
      .map(match => localReference(match[1]))
      .filter(Boolean);

    for (const reference of references) {
      const target = resolveReference(file, reference.path);
      if (!(await exists(target))) {
        failures.push(`${path.relative(ROOT, file)} -> ${path.relative(ROOT, target)}`);
        continue;
      }

      if (reference.fragment && target.endsWith('.html')) {
        const targetMarkup = await readFile(target, 'utf8');
        const escaped = reference.fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const anchorPattern = new RegExp(`\\b(?:id|name)\\s*=\\s*["']${escaped}["']`, 'i');
        if (!anchorPattern.test(targetMarkup)) {
          failures.push(`${path.relative(ROOT, file)} -> missing #${reference.fragment} in ${path.relative(ROOT, target)}`);
        }
      }
    }
  }

  assert.deepEqual(failures, []);
});

test('local CSS image references resolve to real assets', async () => {
  const failures = [];
  const cssFiles = (await readdir(path.join(ROOT, 'css')))
    .filter(name => name.endsWith('.css'))
    .map(name => path.join(ROOT, 'css', name));

  for (const file of cssFiles) {
    const css = await readFile(file, 'utf8');
    const references = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)]
      .map(match => localReference(match[1]))
      .filter(Boolean);

    for (const reference of references) {
      const target = resolveReference(file, reference.path);
      if (!(await exists(target))) {
        failures.push(`${path.relative(ROOT, file)} -> ${path.relative(ROOT, target)}`);
      }
    }
  }

  assert.deepEqual(failures, []);
});

test('assistant evidence links resolve to public portfolio sources', async () => {
  const payload = JSON.parse(await readFile(path.join(ROOT, 'data', 'portfolio-facts.json'), 'utf8'));
  const failures = [];

  for (const fact of payload.facts || []) {
    const reference = localReference(fact.source?.url || '');
    if (!reference) continue;

    const target = resolveReference(path.join(ROOT, 'index.html'), reference.path);
    if (!(await exists(target))) {
      failures.push(`${fact.id}: missing ${path.relative(ROOT, target)}`);
      continue;
    }

    if (reference.fragment && target.endsWith('.html')) {
      const targetMarkup = await readFile(target, 'utf8');
      const escaped = reference.fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!new RegExp(`\\bid\\s*=\\s*["']${escaped}["']`, 'i').test(targetMarkup)) {
        failures.push(`${fact.id}: missing #${reference.fragment} in ${path.relative(ROOT, target)}`);
      }
    }
  }

  assert.deepEqual(failures, []);
});

test('public pages expose baseline semantic and accessibility metadata', async () => {
  const failures = [];

  for (const file of await htmlPages()) {
    const markup = await readFile(file, 'utf8');
    const label = path.relative(ROOT, file);
    const ids = [...markup.matchAll(/\bid\s*=\s*["']([^"']+)["']/gi)].map(match => match[1]);
    const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    const images = [...markup.matchAll(/<img\b[^>]*>/gi)].map(match => match[0]);

    if (!/^<!doctype html>/i.test(markup.trimStart())) failures.push(`${label}: missing HTML5 doctype`);
    if (!/<html\b[^>]*\blang=["']en["']/i.test(markup)) failures.push(`${label}: missing English language declaration`);
    if (!/<meta\b[^>]*\bname=["']viewport["']/i.test(markup)) failures.push(`${label}: missing viewport metadata`);
    if (!/<title>[^<]+<\/title>/i.test(markup)) failures.push(`${label}: missing page title`);
    if (!/name=["']robots["'][^>]*noindex/i.test(markup) && !/<meta\b[^>]*\bname=["']description["']/i.test(markup)) {
      failures.push(`${label}: missing search description`);
    }
    if (!/<main\b/i.test(markup)) failures.push(`${label}: missing main landmark`);
    if (duplicateIds.length) failures.push(`${label}: duplicate ids ${duplicateIds.join(', ')}`);

    images.forEach((image, index) => {
      if (!/\balt\s*=\s*["'][^"']*["']/i.test(image)) failures.push(`${label}: image ${index + 1} has no alt attribute`);
    });
  }

  assert.deepEqual(failures, []);
});
