import test from 'node:test';
import assert from 'node:assert/strict';

import { compileSearchQuery } from '../src/shared/searchQueryParser.js';

const TOPICS = [
  'About MargoTint local-first YouTube caption customizer',
  'Privacy & Security zero-PII local Chrome storage',
  'Features and Usage guide outline colour and rounded background',
  'Legal & Licenses open-source trademark notice'
];

test('empty query matches all topics', () => {
  const match = compileSearchQuery('   ');
  assert.equal(TOPICS.filter(match).length, TOPICS.length);
});

test('core Boolean operators AND, OR, NOT and -exclusion work accurately', () => {
  const andMatch = compileSearchQuery('outline AND rounded');
  assert.equal(TOPICS.filter(andMatch).length, 1);

  const orMatch = compileSearchQuery('privacy OR trademark');
  assert.equal(TOPICS.filter(orMatch).length, 2);

  const notMatch = compileSearchQuery('local NOT privacy');
  assert.equal(TOPICS.filter(notMatch).length, 1);
  assert.match(TOPICS.filter(notMatch)[0], /^About MargoTint/);

  const dashMatch = compileSearchQuery('local -storage');
  assert.equal(TOPICS.filter(dashMatch).length, 1);
});

test('parentheses nesting, exact phrases, truncation *, and wildcard ? work accurately', () => {
  const nested = compileSearchQuery('(privacy OR legal) AND (zero-PII OR trademark)');
  assert.equal(TOPICS.filter(nested).length, 2);

  const phrase = compileSearchQuery('"rounded background"');
  assert.equal(TOPICS.filter(phrase).length, 1);

  const trunc = compileSearchQuery('customiz*');
  assert.equal(TOPICS.filter(trunc).length, 1);

  const wildcard = compileSearchQuery('colo?r');
  assert.equal(TOPICS.filter(wildcard).length, 1);
});

test('malformed queries never throw', () => {
  assert.doesNotThrow(() => compileSearchQuery('((( AND OR NOT "" )'));
});
