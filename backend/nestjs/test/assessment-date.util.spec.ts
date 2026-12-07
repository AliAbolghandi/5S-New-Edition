import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { toTehranJalaliDate } from '../src/common/tehran-date.util';

test('uses Tehran midnight rather than UTC midnight', () => {
  assert.equal(toTehranJalaliDate(new Date('2026-12-07T20:29:59.000Z')), '1405/09/16');
  assert.equal(toTehranJalaliDate(new Date('2026-12-07T20:30:00.000Z')), '1405/09/17');
});

test('handles Jalali year transition in Tehran timezone', () => {
  assert.equal(toTehranJalaliDate(new Date('2026-03-20T20:29:59.000Z')), '1404/12/29');
  assert.equal(toTehranJalaliDate(new Date('2026-03-20T20:30:00.000Z')), '1405/01/01');
});
