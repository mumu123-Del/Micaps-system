import assert from 'node:assert/strict';
import { grid, selection } from '../../src/lib/ucarProducts';
const covered = new Uint8Array(1440 * 721);
for (let i = 0; i < 24; i++) {
  for (let j = 0; j < 12; j++) {
    const tile = `${i}-${j}`;
    assert.equal(selection(new URLSearchParams({ tile, mode: 'pressure' }))?.native, true);
    const { x, y, width, height } = grid(tile);
    assert.ok(x >= 0 && y >= 0 && x + width <= 1440 && y + height <= 721);
    for (let k = y; k < y + height; k++) covered.fill(1, k * 1440 + x, k * 1440 + x + width);
  }
}
assert.ok(covered.every(Boolean));
for (const q of ['tile=24-0', 'tile=0-12', 'tile=-1-1', 'mode=unknown', 'tile=east&tile=0-0']) {
  assert.equal(selection(new URLSearchParams(q)), null);
}
console.log('PASS 288 tiles cover all 1440 × 721 horizontal points; invalid tile/mode rejected');
