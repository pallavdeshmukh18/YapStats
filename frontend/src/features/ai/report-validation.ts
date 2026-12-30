import type { AIRequest } from '../analytics/ai-payload';
// Mirror the report-only prose boundary. This does not claim general semantic verification.
export const narrativeUnsafe = /[\p{N}]|%|\b(?:percent(?:age)?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|dozens?|hundreds?|thousands?|millions?|half|quarter|doubl\w*|twice|most|least|always|never|usually|often|every|daily|nightly|yesterday|tomorrow|midnight|morning|evening|weekend|diagnos\w*|narciss\w*|toxic|depress\w*|anxiety|bipolar|autis\w*|adhd|manipulat\w*|romantic|dating|boyfriend|girlfriend|married|cheating|hates?|loves?|feels?|thinks?|wants?|needs?)\b|https?:|www\.|@|["“”«»{}<>]/iu;
export const narrativePrefix = /^(?:Imagine |In roast terms, )/u;
export function reportParts(text: string, participantId: string | null, request: AIRequest) {
  const candidates = [roastFact(request, participantId), ...(participantId === null ? [roastFact(request, null, true)] : [])];
  const selectedFact = candidates.find(candidate => text.startsWith(candidate.text + '\n\n'));
  if (!selectedFact) return null;
  const fact = selectedFact.text;
  if (!text.startsWith(fact + '\n\n')) return null;
  let rest = text.slice(fact.length + 2);
  let quote: { id: string; text: string } | undefined;
  if (rest.startsWith('Selected excerpt')) {
    const selected = request.conversation.excerpts.find(e => e.participantId === participantId && rest.startsWith(`Selected excerpt (${e.participantId}): “${e.text}”\n\n`));
    if (!selected) return null;
    quote = { id: selected.id, text: `Selected excerpt (${selected.participantId}): “${selected.text}”` };
    rest = rest.slice(quote.text.length + 2);
  }
  const paragraphs = rest.split('\n\n');
  return { fact, references: selectedFact.references, quote, paragraphs };
}

export function roastFact(request: AIRequest, participantId: string | null, closing = false) {
  const counts = request.conversation.statistics.participantCounts;
  const messages = (n: number) => n === 1 ? "message" : "messages";
  if (closing && participantId === null && counts.length >= 2 && counts.length <= 6) {
    const high = Math.max(...counts.map(p => p.messageCount));
    const leaders = counts.filter(p => p.messageCount === high);
    const title = leaders.length === counts.length ? "All supplied participant counts are equal." : leaders.length > 1 ? `${leaders.map(p => p.participantId).join(" and ")} share the highest supplied authored count.` : `${leaders[0].participantId} has the highest supplied authored count.`;
    return { text: `${title} ${counts.map(p => `${p.participantId}: ${p.messageCount} ${messages(p.messageCount)}`).join("; ")}.`, references: counts.map(p => `stats.participantCounts.${p.participantId}`) };
  }
  const count = participantId === null ? request.conversation.statistics.totalMessages : counts.find(p => p.participantId === participantId)?.messageCount;
  return { text: participantId === null ? `The observed export contains ${count} authored ${messages(count!)}.` : `${participantId} authored ${count} ${messages(count!)}.`, references: [participantId === null ? "stats.totalMessages" : `stats.participantCounts.${participantId}`] };
}

// Match the server's narrow exemption for non-literal quantifiers in pure fiction.
const literalContext = /\b(?:p\d+|you|your|yours|participants?|authors?|authored|chat|exports?|conversations?|messages?|texts?|replies|reply|responses?|counts?|statistics?|percentages?|ratios?|activity|shares?|contributions?|send|sent|posted)\b/iu;
export function narrativeIsUnsafe(text: string): boolean {
  // Participant references remain conservative across the whole paragraph.
  // For imaginary objects, check the local phrase instead of unrelated words
  // elsewhere in the scene (e.g. conversation ... every misplaced rhyme).
  const candidate = /\b(?:p\d+|you|your|yours|they|them|their|theirs|he|him|his|she|her|hers|someone|somebody|anyone|anybody|everyone|everybody|nobody)\b/iu.test(text) ? text : text.replace(
    /\b(?:every|doubling|always|never|usually|often)\b/giu,
    (word, offset) => {
      const before = text.slice(Math.max(0, offset - 32), offset).split(/[.!?;\n]/u).at(-1) ?? '';
      const after = text.slice(offset + word.length, offset + word.length + 48).split(/[.!?;\n]/u)[0];
      return literalContext.test(before + ' ' + after) ? word : 'figurative';
    },
  );
  return narrativeUnsafe.test(candidate.replace(/\bp\d+\b/gu, 'participant'));
}
