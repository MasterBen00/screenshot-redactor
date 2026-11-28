import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { imagePoint, redactionBox } from '../site/geometry.js';

test('maps a scaled preview back to original image pixels', () => {
  const bounds = { left: 30, top: 20, width: 400, height: 100 };
  deepEqual(imagePoint(130, 70, bounds, 1600, 400), { x: 400, y: 200 });
  deepEqual(imagePoint(600, 0, bounds, 1600, 400), { x: 1600, y: 0 });
});

test('rounds outward so edge pixels are fully covered in either drag direction', () => {
  const first = { x: 18.25, y: 30.5 };
  const second = { x: 5.75, y: 6.125 };
  const expected = { x: 5, y: 6, width: 14, height: 25 };
  deepEqual(redactionBox(first, second), expected);
  deepEqual(redactionBox(second, first), expected);
});

test('ignores gestures without area even when they fall between pixels', () => {
  equal(redactionBox({ x: 1.5, y: 2 }, { x: 1.5, y: 30 }), null);
});
