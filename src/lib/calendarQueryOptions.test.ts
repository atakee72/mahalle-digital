// Run directly: npx tsx --test src/lib/calendarQueryOptions.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calendarGridRange,
  eventTouchesMonth,
  eventInAgendaRange,
  getDefaultCalendarQueryOptions,
} from './calendarQueryOptions';

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

test('December 2026: the grid runs from Mon 30 Nov to Sun 3 Jan', () => {
  const { start, end } = calendarGridRange(new Date(2026, 11, 30, 21, 0));
  assert.equal(ymd(start), '2026-11-30');
  assert.equal(ymd(end), '2027-01-03');
  assert.equal(start.getDay(), 1);
  assert.equal(end.getDay(), 0);
});

test('a month that starts on Monday and ends on Sunday has no extra days', () => {
  // February 2027: Mon 1 Feb – Sun 28 Feb
  const { start, end } = calendarGridRange(new Date(2027, 1, 10));
  assert.equal(ymd(start), '2027-02-01');
  assert.equal(ymd(end), '2027-02-28');
});

test('a month that starts on Sunday pulls in six days before', () => {
  // November 2026 starts on a Sunday
  const { start } = calendarGridRange(new Date(2026, 10, 15));
  assert.equal(ymd(start), '2026-10-26');
});

test('the first of the month at local midnight stays in its own month', () => {
  const { start, end } = calendarGridRange(new Date(2027, 0, 1, 0, 0, 0, 0));
  assert.equal(ymd(start), '2026-12-28');
  assert.equal(ymd(end), '2027-01-31');
});

test('the query asks for the grid plus one day on each side', () => {
  const o = getDefaultCalendarQueryOptions(new Date(2026, 11, 30));
  assert.equal(ymd(o.dateFrom), '2026-11-29');
  assert.equal(ymd(o.dateTo), '2027-01-04');
});

test('eventTouchesMonth: inside, outside, and running across the edge', () => {
  const dec = new Date(2026, 11, 15);
  const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h);
  assert.equal(eventTouchesMonth({ startDate: at(2026, 11, 31), endDate: at(2026, 11, 31, 14) }, dec), true);
  assert.equal(eventTouchesMonth({ startDate: at(2027, 0, 1), endDate: at(2027, 0, 1, 14) }, dec), false);
  assert.equal(eventTouchesMonth({ startDate: at(2026, 10, 30), endDate: at(2026, 10, 30, 14) }, dec), false);
  assert.equal(eventTouchesMonth({ startDate: at(2026, 10, 28), endDate: at(2026, 11, 2) }, dec), true);
  assert.equal(eventTouchesMonth({ startDate: at(2026, 11, 30), endDate: at(2027, 0, 2) }, dec), true);
  // ISO strings (the API's shape) and a missing end
  assert.equal(eventTouchesMonth({ startDate: at(2026, 11, 5).toISOString() }, dec), true);
  assert.equal(eventTouchesMonth({ startDate: at(2027, 0, 5).toISOString(), endDate: null }, dec), false);
});

test('eventInAgendaRange: the month plus the grey days after it, not the ones before', () => {
  const dec = new Date(2026, 11, 1);
  const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h);
  // December 2026 grid: 30 Nov … 3 Jan
  assert.equal(eventInAgendaRange({ startDate: at(2026, 11, 31), endDate: at(2026, 11, 31, 14) }, dec), true);
  assert.equal(eventInAgendaRange({ startDate: at(2027, 0, 1), endDate: at(2027, 0, 1, 14) }, dec), true);
  assert.equal(eventInAgendaRange({ startDate: at(2027, 0, 3, 23), endDate: at(2027, 0, 4, 1) }, dec), true);
  assert.equal(eventInAgendaRange({ startDate: at(2027, 0, 4, 0), endDate: at(2027, 0, 4, 2) }, dec), false);
  assert.equal(eventInAgendaRange({ startDate: at(2026, 10, 30), endDate: at(2026, 10, 30, 14) }, dec), false);
  assert.equal(eventInAgendaRange({ startDate: at(2026, 10, 28), endDate: at(2026, 11, 2) }, dec), true);
  // A month that ends on a Sunday has no grey days after it (January 2027 ends on a Sunday).
  const jan = new Date(2027, 0, 1);
  assert.equal(eventInAgendaRange({ startDate: at(2027, 1, 1), endDate: at(2027, 1, 1, 14) }, jan), false);
});
