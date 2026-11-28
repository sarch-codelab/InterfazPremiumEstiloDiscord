/** Utilidades de fecha/hora en español, sin dependencias externas. */

const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('es', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "Hoy", "Ayer" o la fecha corta. */
export function formatDayLabel(timestamp: number): string {
  const today = startOfDay(new Date());
  const day = startOfDay(new Date(timestamp));
  const diffDays = Math.round((today - day) / 86_400_000);
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  return new Date(timestamp).toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
    year: day < startOfDay(new Date(today - 365 * 86_400_000)) ? 'numeric' : undefined,
  });
}

/** Hora completa para el atributo title: "28 nov 2026, 10:32". */
export function formatFullDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('es', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "hace 5 min" para las listas de conversaciones. */
export function formatRelative(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.round(diffMs / 60_000);
  if (diffMin < 1) return 'ahora';
  if (diffMin < 60) return rtf.format(-diffMin, 'minute');
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return rtf.format(-diffHours, 'hour');
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 7) return rtf.format(-diffDays, 'day');
  return new Date(timestamp).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

/** Agrupa mensajes consecutivos del mismo autor en menos de 5 minutos. */
export function shouldGroup(prevTimestamp: number, currentTimestamp: number): boolean {
  return currentTimestamp - prevTimestamp < 5 * 60_000;
}

export function isSameDay(a: number, b: number): boolean {
  return startOfDay(new Date(a)) === startOfDay(new Date(b));
}
