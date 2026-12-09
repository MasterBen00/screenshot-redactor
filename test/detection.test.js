import assert from 'node:assert/strict';
import test from 'node:test';
import { findSuggestions } from '../site/detection.js';

const line = (y, ...words) => ({
  words: words.map((text, i) => ({ text, bbox: { x0: 10 + 40 * i, y0: y, x1: 40 + 40 * i, y1: y + 14 } })),
});

test('suggests email, formatted phone and case-insensitive literal terms', () => {
  const results = findSuggestions([
    line(10, 'alex', '@', 'example.test'),
    line(30, 'Call:', '+880', '1712-345678'),
    line(50, 'Order:', 'INV-123', '(Private)'),
    line(70, 'Date:', '2026-12-05'),
    line(90, 'Order ID:', 'RCT-2026-001842'),
  ], ['inv-123 (private)'], 300, 120);
  assert.deepEqual(results.map(row => row.kind), ['Email address', 'Phone number', 'Custom term']);
  assert.ok(results[0].box.x <= 10 && results[0].box.x + results[0].box.width >= 120);
  assert.ok(results[1].box.x <= 50 && results[1].box.x + results[1].box.width >= 120);
});

test('clips and deduplicates boxes and does not join matches across lines', () => {
  const results = findSuggestions([
    line(10, 'account'), line(10, 'number'), line(10, 'hello@example.test'),
  ], ['account number', 'HELLO@example.test'], 42, 25);
  assert.equal(results.length, 1);
  assert.equal(results[0].box.x + results[0].box.width, 42);
  assert.equal(results[0].box.y + results[0].box.height, 25);
});
