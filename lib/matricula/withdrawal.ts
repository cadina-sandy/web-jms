export const withdrawalDocuments = ['Copia de carnet de identidad', 'Notas del año', 'Certificado de nacimiento', 'Certificado de promoción'] as const;
export function validWithdrawalName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 150 && !/[\u0000-\u001f\u007f]/.test(value);
}
export function validWithdrawalDocuments(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= withdrawalDocuments.length && new Set(value).size === value.length &&
    value.every(doc => typeof doc === 'string' && (withdrawalDocuments as readonly string[]).includes(doc));
}
export function withdrawalDate(value?: string | null) {
  return value ? new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : '—';
}
