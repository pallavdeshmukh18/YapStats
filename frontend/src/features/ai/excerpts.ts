/** Best-effort local redaction, never a guarantee that free text is anonymous. */
export function redactExcerpt(text: string, names: Readonly<Record<string, string>>, mapping: Readonly<Record<string, string>>): string {
  const labels = Object.entries(mapping)
    .filter(([local]) => names[local]?.trim())
    .map(([local, anonymous]) => [names[local], anonymous] as const)
    .sort((a, b) => b[0].length - a[0].length);
  const escaped = labels.map(([label]) => label.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'));
  const lookup = new Map(labels.map(([label, id]) => [label.toLocaleLowerCase(), id]));
  let value = text;
  if (escaped.length) value = value.replace(new RegExp(escaped.join('|'), 'giu'), label => lookup.get(label.toLocaleLowerCase()) ?? '[name]');
  return value
    .replace(/(?:https?:\/\/|www\.)[^\s]+/giu, '[link]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu, '[email]')
    .replace(/\+?\d[\d ()-]{6,}\d/gu, '[phone]');
}
