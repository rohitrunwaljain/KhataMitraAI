import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportingPeriods } from '../lib/reporting-periods';

const now = new Date(2025, 0, 1, 13, 14, 15, 123);
test('local day compares the same clock time across New Year', () => {
  const d = reportingPeriods('today', now);
  assert.deepEqual(d.start, new Date(2025, 0, 1));
  assert.deepEqual(d.previousEnd, new Date(2024, 11, 31, 13, 14, 15, 123));
  assert.deepEqual(d.end, now);
});
test('yesterday and last week compare completed windows ending at the final millisecond', () => {
  for (const p of ['yesterday', 'lastWeek'] as const) {
    const d = reportingPeriods(p, now);
    assert.equal(+d.previousEnd + 1, +d.start);
    assert.deepEqual(
      d.end,
      p === 'yesterday' ? new Date(2024, 11, 31, 23, 59, 59, 999) : new Date(2024, 11, 29, 23, 59, 59, 999),
    );
  }
});
test('Monday to Wednesday compares the same elapsed weekdays', () => {
  const d = reportingPeriods('week', now);
  assert.deepEqual(d.start, new Date(2024, 11, 30));
  assert.deepEqual(d.previousStart, new Date(2024, 11, 23));
  assert.deepEqual(d.previousEnd, new Date(2024, 11, 25, 13, 14, 15, 123));
});
test('month uses the same day and clock time, clamping only after February ends', () => {
  for (const year of [2024, 2025]) {
    const d = reportingPeriods('month', new Date(year, 2, 31, 14));
    assert.ok(d.shortMonth);
    assert.deepEqual(d.previousEnd, new Date(year, 2, 0, 23, 59, 59, 999));
    assert.equal(d.previousEnd.getDate(), year === 2024 ? 29 : 28);
    assert.deepEqual(
      reportingPeriods('month', new Date(year, 2, 28, 14)).previousEnd,
      new Date(year, 1, 28, 14),
    );
  }
});
test('last month compares full calendar months across January', () => {
  const d = reportingPeriods('lastMonth', now);
  assert.deepEqual(d.start, new Date(2024, 11, 1));
  assert.deepEqual(d.previousStart, new Date(2024, 10, 1));
  assert.equal(+d.end + 1, +new Date(2025, 0, 1));
  assert.equal(+d.previousEnd + 1, +d.start);
});
