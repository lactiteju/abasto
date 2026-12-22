import { branchPhotoMaxBytes } from '@abasto/store-contracts';
import { photoProblem, validateBranch } from './branch-form';

const values = { name: 'Tienda Centro', address: 'Av. Juárez 10, Centro', hours: '', point: null };

describe('validateBranch', () => {
  it('returns the trimmed fields, with or without a pin', () => {
    expect(validateBranch({ ...values, name: '  Tienda Centro  ', hours: ' 7 a 21 ' })).toEqual({ fields: { ...values, hours: '7 a 21' }, problem: null });
    expect(validateBranch({ ...values, point: { lat: 19.2, lng: -103.7 } }).fields?.point).toEqual({ lat: 19.2, lng: -103.7 });
  });

  it.each([
    [{ name: ' a ' }, 'Escribe un nombre de al menos 2 letras.'],
    [{ name: 'a'.repeat(121) }, 'El nombre no puede pasar de 120 caracteres.'],
    [{ address: 'abc ' }, 'Escribe la dirección (al menos 5 caracteres).'],
    [{ address: 'a'.repeat(301) }, 'La dirección no puede pasar de 300 caracteres.'],
    [{ hours: 'a'.repeat(121) }, 'El horario no puede pasar de 120 caracteres.'],
  ])('explains %j', (change, problem) => {
    expect(validateBranch({ ...values, ...change })).toEqual({ fields: null, problem });
  });
});

describe('photoProblem', () => {
  it('rejects only photos over the limit', () => {
    expect(photoProblem(undefined)).toBeNull();
    expect(photoProblem(branchPhotoMaxBytes)).toBeNull();
    expect(photoProblem(branchPhotoMaxBytes + 1)).toBe('La foto pesa más de 5 MB. Elige otra.');
  });
});
