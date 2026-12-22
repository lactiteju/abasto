/// <reference types="jest" />
import { cashNote, cleanAmount } from './cash';

describe('cash the customer pays with', () => {
  it('says nothing until there is an amount', () => {
    for (const empty of ['', '0', '.', '1.2.3']) expect(cashNote(empty, 20000)).toBeNull();
    expect(cashNote('200', null)).toBeNull();
  });
  it('tells what is missing, exact payment and change', () => {
    expect(cashNote('150', 20000)).toMatchObject({ short: true, text: expect.stringContaining('50.00') });
    expect(cashNote('200', 20000)).toEqual({ short: false, text: 'Pagas exacto, sin cambio' });
    expect(cashNote('500', 20000)).toMatchObject({ short: false, text: expect.stringContaining('300.00') });
  });
  it('ignores separators and symbols', () => {
    expect(cleanAmount('$1,000.50')).toBe('1000.50');
  });
});
