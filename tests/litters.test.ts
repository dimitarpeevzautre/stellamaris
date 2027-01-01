import { describe, expect, it } from 'vitest';
import { PLANNED_LITTERS } from '../constants';
import { confirmedLitterValues, fill, formatDate, formatMonth, getUpcomingLitter, isConfirmedLitter, weeksBetween } from '../utils/litters';

describe('date helpers', () => {
  it('formats dates in UTC for both languages', () => {
    expect(formatDate('2025-12-25', 'en')).toBe('25 December 2025');
    expect(formatMonth('2027-01', 'en')).toBe('January 2027');
    expect(formatMonth('2027-01', 'bg')).toMatch(/^януари 2027/);
  });

  it('counts whole weeks', () => {
    expect(weeksBetween('2025-01-01', '2025-01-08')).toBe(1);
    expect(weeksBetween('2025-01-01', '2025-03-01')).toBe(8);
  });
});

describe('fill', () => {
  it('replaces known placeholders and leaves unknown ones', () => {
    expect(fill('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });

  it('drops a full stop that would double one already in the value', () => {
    expect(fill('in {month}. Next', { month: 'януари 2027 г.' })).toBe('in януари 2027 г. Next');
    expect(fill('in {month}. Next', { month: 'January 2027' })).toBe('in January 2027. Next');
  });
});

describe('getUpcomingLitter', () => {
  const sorted = [...PLANNED_LITTERS].sort((a, b) => a.expectedMonth.localeCompare(b.expectedMonth));

  it.skipIf(sorted.length === 0)('keeps a litter announced until the end of its expected month', () => {
    const first = sorted[0];
    expect(getUpcomingLitter('2000-01-01')?.id).toBe(first.id);
    expect(getUpcomingLitter(`${first.expectedMonth}-28`)?.id).toBe(first.id);
  });

  it('returns nothing once every planned litter has passed', () => {
    expect(getUpcomingLitter('9999-12-31')).toBeUndefined();
  });
});

describe('confirmed litters', () => {
  const planned = { id: 'litter-x', expectedMonth: '2027-01' };
  const confirmed = {
    ...planned,
    confirmed: true,
    name: { en: 'C litter', bg: 'Кучило „C“' },
    sire: 'Sire',
    dam: 'Dam',
    expectedDate: '2027-01-26',
    goHomeDate: '2027-04-06',
  };

  it('needs the confirmation and every detail', () => {
    expect(isConfirmedLitter(undefined)).toBe(false);
    expect(isConfirmedLitter(planned)).toBe(false);
    expect(isConfirmedLitter({ ...confirmed, goHomeDate: undefined })).toBe(false);
    expect(isConfirmedLitter({ ...confirmed, confirmed: false })).toBe(false);
    expect(isConfirmedLitter(confirmed)).toBe(true);
  });

  it('gives the texts their dates and the age at which the puppies go home', () => {
    expect(isConfirmedLitter(confirmed) && confirmedLitterValues(confirmed, 'en')).toMatchObject({
      name: 'C litter',
      date: '26 January 2027',
      goHome: '6 April 2027',
      weeks: 10,
    });
  });

  it('keeps the dates in constants.ts consistent', () => {
    for (const litter of PLANNED_LITTERS.filter(isConfirmedLitter)) {
      expect(litter.expectedDate.slice(0, 7)).toBe(litter.expectedMonth);
      expect(litter.goHomeDate > litter.expectedDate).toBe(true);
    }
  });
});
