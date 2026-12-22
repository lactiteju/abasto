type Input = {
  /** No network, or the last refresh failed. */
  offline: boolean;
  /** Marks and sales waiting to be sent. */
  unsent: number;
  /** When the data on screen was fetched (ms); 0 when there is none. */
  updatedAt: number;
};

/** "2:14 p.m.", without depending on the device's Intl data. */
export function clockTime(ms: number) {
  const date = new Date(ms);
  const hours = date.getHours();
  return `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${hours < 12 ? 'a.m.' : 'p.m.'}`;
}

export function connectionLine({ offline, unsent, updatedAt }: Input): string {
  if (offline) {
    if (unsent) return `Sin señal · ${unsent} por enviar`;
    return updatedAt ? `Sin señal · datos de ${clockTime(updatedAt)}` : 'Sin señal';
  }
  if (unsent) return `Enviando ${unsent}…`;
  return updatedAt ? `Actualizado ${clockTime(updatedAt)}` : 'Actualizando…';
}
