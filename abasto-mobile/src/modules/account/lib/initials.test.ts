import { initials } from './initials';

describe('initials', () => {
  it('takes the first two main words', () => expect(initials('Abarrotes Don Pepe')).toBe('AD'));
  it('skips connectors', () => expect(initials('Abarrotes de la Luz')).toBe('AL'));
  it('keeps a name made only of connectors', () => expect(initials('La')).toBe('L'));
  it('is empty without a name', () => expect(initials('  ')).toBe(''));
});
