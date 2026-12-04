import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateIncome } from '../src/services/income-calculator.js';

test('monthly scenarios use completed paid sessions and a 70/30 split', () => {
  assert.deepEqual(calculateIncome(100, 10, 4), {valid:true, errors:{}, sessionCount:40, total:400000, professional:280000, commission:120000});
  assert.equal(calculateIncome(150, 20, 2).professional, 420000);
  for (const sessions of [1, 2, 3, 4]) assert.equal(calculateIncome(100, 10, sessions).professional, 70000 * sessions);
  assert.equal(calculateIncome(100, 0, 4).professional, 0);
});
test('money is calculated in cents and complementary shares conserve the total', () => {
  for (const rate of [0.01, 0.05, 19.99, 100000]) {
    const result = calculateIncome(rate, 99, 3);
    assert.equal(result.professional + result.commission, result.total);
    assert.equal(result.total, Math.round(rate * 100) * 297);
    assert.ok(Number.isInteger(result.professional));
  }
});
test('invalid inputs suppress results and correction restores the scenario', () => {
  for (const rate of ['', -1, 0, 100000.01, 1.001, Infinity, 'abc']) assert.equal(calculateIncome(rate, 10, 4).valid, false);
  for (const patients of ['', -1, 101, 1.5, Infinity, 'abc']) assert.equal(calculateIncome(100, patients, 4).valid, false);
  for (const sessions of [0, 5, 1.5, 'abc']) assert.equal(calculateIncome(100, 10, sessions).valid, false);
  assert.equal(calculateIncome('100.01', '10', '4').valid, true);
});
