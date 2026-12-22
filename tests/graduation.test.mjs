import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { normalizePortfolioFacts, retrievePortfolioFacts } from '../server/facts.mjs';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const facts = normalizePortfolioFacts(JSON.parse(await read('data/portfolio-facts.json')));
const { starters } = JSON.parse(await read('data/assistant-starters.json'));

test('the assistant can retrieve the current role, completed degree and capstone', () => {
  for (const [question, id, pattern] of [
    ['Where does Jared currently work?', 'profile-role', /Software Engineer at Moreland Connect/],
    ['Did Jared finish his AI degree?', 'credential-ms-ai', /completed.*December 2026/],
    ['Tell me about LifeOps', 'lifeops', /KitchenOps/],
    ['What was the taxi project?', 'taxi-lab', /group study/]
  ]) {
    const found = retrievePortfolioFacts({ question, facts }).facts.find(f => f.id === id);
    assert.match(found?.claim ?? '', pattern, question);
  }
});

test('starters cite known facts and agree with the published profile', async () => {
  const ids = new Set(facts.map(f => f.id));
  for (const starter of starters) {
    for (const id of starter.source_ids) assert.ok(ids.has(id), id);
  }
  assert.match(starters.find(s => s.id === 'starter-credentials').answer, /completed his M.S./);
  const summary = starters.find(s => s.id === 'starter-professional-summary').answer;
  assert.match(summary, /former Senior Operations Engineer/);
  assert.match(summary, /LifeOps/);
  assert.doesNotMatch(summary, /Moreland Connect/);
  assert.doesNotMatch((await read('index.html')).split('<main')[0], /Moreland Connect/);
  for (const path of ['index.html', 'index 2.html', 'js/interview-assistant.js', 'data/portfolio-facts.json', 'data/assistant-starters.json']) {
    assert.doesNotMatch(await read(path), /expected (completion in )?Dec|degree-in-progress|Jared is a Senior Operations Engineer/i);
  }
});
