import type { HomeIcon } from '../components/home-chrome';

const rules: [RegExp, HomeIcon][] = [
  [/cerveza/, 'beer'],
  [/bebida|refresco|jugo|agua/, 'beverages'],
  [/botana|snack|frit/, 'snacks'],
  [/limpieza|hogar|detergente/, 'cleaning'],
  [/lacteo|leche|queso|cremer/, 'dairy'],
  [/dulce|chocolate|galleta|pan/, 'sweets'],
  [/higiene|cuidado|personal|papel/, 'hygiene'],
];

/** Icon for a catalog category by name; plain groceries when nothing matches. */
export function categoryIcon(name: string): HomeIcon {
  const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return rules.find(([pattern]) => pattern.test(key))?.[1] ?? 'groceries';
}
