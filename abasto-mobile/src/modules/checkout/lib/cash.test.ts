/// <reference types="jest" />
import { cashNote, parseCash } from './cash';

describe('typed cash', () => {
  it.each([['', 0], ['0', 0], ['500', 50000], ['$1,000', 100000], ['1,000.50', 100050], ['197.50', 19750], ['197,50', 19750], ['197,5', 19750], ['197,', 19700], ['12,345,678', 1234567800]])('reads %s', (text, cents) => {
    expect(parseCash(text)).toBe(cents);
  });
  it.each(['1.000.50', '1.000', '1,00,000', 'abc', '1.2.3'])('does not guess %s', text => {
    expect(parseCash(text)).toBeNull();
    expect(cashNote(text, 20000)).toMatchObject({ problem: true });
  });
});

describe('cash note', () => {
  it('says nothing until there is an amount and a total', () => {
    expect(cashNote('', 20000)).toBeNull();
    expect(cashNote('200', null)).toBeNull();
  });
  it('tells what is missing, exact payment and change', () => {
    expect(cashNote('150', 20000)).toMatchObject({ problem: true, text: expect.stringContaining('50.00') });
    expect(cashNote('200', 20000)).toEqual({ problem: false, text: 'Pagas exacto, sin cambio' });
    expect(cashNote('500', 20000)).toMatchObject({ problem: false, text: expect.stringContaining('300.00') });
  });
});
