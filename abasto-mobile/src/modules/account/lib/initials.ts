const connectors = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y']);

/** Up to two initials of a business name, skipping connectors ("Abarrotes de la Luz" is "AL"). */
export function initials(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  const main = words.filter(word => !connectors.has(word.toLowerCase()));
  return (main.length > 0 ? main : words).slice(0, 2).map(word => [...word][0]!.toUpperCase()).join('');
}
