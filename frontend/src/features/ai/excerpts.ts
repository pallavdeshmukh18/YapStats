/** Best-effort local redaction, never a guarantee that free text is anonymous. */
const CONTACT_WORD = /[\p{L}\p{M}\p{N}_]/u;
export function redactExcerpt(text: string, names: Readonly<Record<string, string>>, mapping: Readonly<Record<string, string>>): string {
  const labels = Object.entries(mapping)
    .map(([local, anonymous]) => [names[local]?.trim() ?? '', anonymous] as const)
    .filter(([label]) => label.length > 0)
    .sort((a, b) => b[0].length - a[0].length);
  const lookup = new Map(labels.map(([label, id]) => [label.toLocaleLowerCase(), id]));
  const namePatterns = labels.map(([label]) => {
    const chars = Array.from(label);
    const pattern = label.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const start = CONTACT_WORD.test(chars[0]) ? '(?<![\\p{L}\\p{M}\\p{N}_])' : '';
    const end = CONTACT_WORD.test(chars[chars.length - 1]) ? '(?![\\p{L}\\p{M}\\p{N}_])' : '';
    return `${start}${pattern}${end}`;
  });
  // Match contacts before participant labels in one pass so aliases like "com",
  // "https", "www", or "link" cannot bypass URL/email redaction or rewrite placeholders.
  const parts = [
    '((?:https?:\\/\\/|www\\.)[^\\s]+)',
    '([\\w.+-]+@[\\w.-]+\\.[a-z]{2,})',
    '(\\+?\\d[\\d ()-]{6,}\\d)',
    ...(namePatterns.length ? [`(?:${namePatterns.join('|')})`] : []),
  ];
  return text.replace(new RegExp(parts.join('|'), 'giu'), (match, link, email, phone) => {
    if (link) return '[link]';
    if (email) return '[email]';
    if (phone) return '[phone]';
    return lookup.get(match.toLocaleLowerCase()) ?? '[name]';
  });
}
