// Conservative aggregate-only rejection guard, not a general semantic truth verifier.
// Excerpt requests retain their existing schema/evidence validation behavior.
export function validateAggregateClaims(data, request) {
  if (request.conversation.excerpts.length) return true;
  const forbidden = /\b(?:photos?|photographs?|pictures?|videos?|audio|voice notes?|photo albums?|midnight|mornings?|evenings?|weekends?|friends?|party[-\u2011 ]starter|quiet one)\b|\b\d+\s+(?:shared\s+)?links\b|%|\bpercent(?:age)?s?\b/iu;
  function valid(value) {
    if (Array.isArray(value)) return value.every(valid);
    if (!value || typeof value !== 'object') return typeof value !== 'string' || !forbidden.test(value);
    return Object.entries(value).every(([key, item]) => ['limitations', 'evidence', 'participantId'].includes(key) || valid(item));
  }
  return valid(data);
}
