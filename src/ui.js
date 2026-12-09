const icons = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/>',
  bars: '<path d="M4 19h16M6 15v-4m6 4V5m6 10V8"/>',
  compare: '<path d="M5 5h14M5 19h14M8 5v14m8-14v14m-11-7h14"/>',
  search: '<circle cx="10.8" cy="10.8" r="5.8"/><path d="m15.2 15.2 4.5 4.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>', minus: '<path d="M5 12h14"/>',
  target: '<circle cx="12" cy="12" r="6"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3m-7 0h.01"/>',
  layers: '<path d="m12 4 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 15l9 5 9-5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  plane: '<path d="M12 3c-1 0-1.6 1-1.6 2.4v4L4 13v2l6.4-1.6v3.8L8 19v1.5l4-1 4 1V19l-2.4-1.8v-3.8L20 15v-2l-6.4-3.6v-4C13.6 4 13 3 12 3Z"/>',
  check: '<path d="m5 12 4.3 4.3L19 7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  link: '<path d="M14 4h6v6m0-6-9 9m7-1v8H4V6h8"/>',
  ruler: '<path d="m3 16 13-13 5 5L8 21l-5-5Zm6-6 2 2m1-5 2 2m1-5 2 2"/>',
  runway: '<path d="m4 19 14-14m-9 15 11-11M9 15l2-2m2-2 2-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};

export const byId = (id) => document.getElementById(id);
export const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ''}</svg>`;
export const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g,
  (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const integer = new Intl.NumberFormat('cs-CZ');
export const decimal = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
export const millionNumber = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 });
export const inMillions = (value) => `${millionNumber.format(value / 1e6)} mil.`;
export const searchKey = (value) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
export const typeNames = { large: 'Velké letiště', medium: 'Střední letiště', small: 'Malé letiště', other: 'Historické letiště' };
export const regions = { NA: 'Severní Amerika', SA: 'Jižní Amerika', EU: 'Evropa', AF: 'Afrika', AS: 'Asie', OC: 'Oceánie', AN: 'Antarktida' };
export const radius = (passengers) => 21 * Math.sqrt(passengers / 110e6);
export const years = [2025, 2012];

export function yearSwitch(year) {
  return `<div class="segmented" role="group" aria-label="Rok statistiky">${years.map((value) => `<button type="button" data-year="${value}" aria-pressed="${value === year}">${value}</button>`).join('')}</div>`;
}
