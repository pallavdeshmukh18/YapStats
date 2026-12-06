import { z } from 'zod';

export const CONTRACT_VERSION = '1.0';
export const FEATURES = Object.freeze(['summary', 'participants', 'awards', 'roast', 'lore', 'wrapped']);
const participantId = z.string().regex(/^p[1-9]\d{0,2}$/u);
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const options = {
  summary: z.strictObject({ length: z.enum(['short', 'standard']).default('standard') }),
  participants: z.strictObject({ focus: z.enum(['activity', 'sharing', 'balanced']).default('balanced') }),
  awards: z.strictObject({ count: z.number().int().min(1).max(10).default(3) }),
  roast: z.strictObject({ intensity: z.enum(['gentle', 'playful']).default('gentle'), format: z.enum(['brief', 'report']).default('brief') }),
  lore: z.strictObject({ maxThemes: z.number().int().min(1).max(8).default(3) }),
  wrapped: z.strictObject({ maxSlides: z.number().int().min(1).max(10).default(6), style: z.enum(['warm', 'playful']).default('warm') }),
};

export function requestSchema(feature) {
  return z.strictObject({
    version: z.literal(CONTRACT_VERSION),
    consent: z.strictObject({ aiProcessing: z.literal(true), shareExcerpts: z.boolean().default(false) }),
    conversation: z.strictObject({
      type: z.enum(['personal', 'group', 'unknown']),
      participants: z.array(z.strictObject({ id: participantId })).min(1).max(100),
      statistics: z.strictObject({
        totalMessages: count,
        participantCounts: z.array(z.strictObject({ participantId, messageCount: count })).min(1).max(100),
        activeDays: count.optional(), mediaMessages: count.optional(), linkMessages: count.optional(),
      }),
      excerpts: z.array(z.strictObject({ id: z.string().regex(/^e[1-9]\d{0,2}$/u), participantId, text: z.string().min(1).max(1000) })).max(20).default([]),
    }),
    options: options[feature].prefault({}),
  }).superRefine((value, context) => {
    const { participants, statistics, excerpts, type } = value.conversation;
    const ids = new Set(participants.map(item => item.id));
    const counts = new Set(statistics.participantCounts.map(item => item.participantId));
    const fail = () => context.addIssue({ code: 'custom', message: 'Inconsistent aggregate payload.' });
    if (ids.size !== participants.length || counts.size !== statistics.participantCounts.length
      || counts.size !== ids.size || [...counts].some(id => !ids.has(id)) || (type === 'personal' && ids.size > 2)) fail();
    if (Number.isSafeInteger(statistics.totalMessages) && statistics.participantCounts.every(item => Number.isSafeInteger(item.messageCount))) {
      const sum = statistics.participantCounts.reduce((total, item) => total + BigInt(item.messageCount), 0n);
      if (sum !== BigInt(statistics.totalMessages)) fail();
    }
    for (const key of ['activeDays', 'mediaMessages', 'linkMessages']) if (statistics[key] !== undefined && statistics[key] > statistics.totalMessages) fail();
    if (excerpts.some(item => !ids.has(item.participantId)) || new Set(excerpts.map(item => item.id)).size !== excerpts.length) fail();
  });
}

const text = z.string().min(1).max(800);
const evidence = z.array(z.string().min(1).max(100)).min(1).max(8);
const observation = z.strictObject({ text, evidence });
const limitations = z.array(z.string().min(1).max(300)).min(1).max(8);
export const OUTPUT_SCHEMAS = Object.freeze({
  summary: z.strictObject({ overview: text, highlights: z.array(observation).max(8), limitations }),
  participants: z.strictObject({ participants: z.array(z.strictObject({ participantId, observations: z.array(observation).max(6) })).max(100), limitations }),
  awards: z.strictObject({ awards: z.array(z.strictObject({ participantId, title: z.string().min(1).max(100), description: text, evidence })).max(10), limitations }),
  roast: z.strictObject({ intro: text, lines: z.array(z.strictObject({ participantId: participantId.nullable(), text: z.string().min(1).max(2400), evidence })).max(10), limitations }),
  lore: z.strictObject({ themes: z.array(z.strictObject({ title: z.string().min(1).max(100), description: text, evidence })).max(8), limitations }),
  wrapped: z.strictObject({ headline: z.string().min(1).max(120), slides: z.array(z.strictObject({ title: z.string().min(1).max(100), body: text, participantId: participantId.nullable(), evidence })).max(10), limitations }),
});

export function outputJsonSchema(feature) {
  const { $schema: ignored, ...schema } = z.toJSONSchema(OUTPUT_SCHEMAS[feature], { target: 'draft-7' });
  void ignored;
  return schema;
}

/** Project supplied values into stable evidence references; do not calculate chat analytics. */
export function evidenceCatalog(request) {
  const { statistics } = request.conversation;
  const catalog = [{ id: 'stats.totalMessages', value: statistics.totalMessages }];
  for (const item of statistics.participantCounts) catalog.push({ id: `stats.participantCounts.${item.participantId}`, value: item.messageCount, participantId: item.participantId });
  for (const key of ['activeDays', 'mediaMessages', 'linkMessages']) if (statistics[key] !== undefined) catalog.push({ id: `stats.${key}`, value: statistics[key] });
  return catalog;
}

export function validateGrounding(feature, data, request, catalog) {
  const ids = new Set(request.conversation.participants.map(item => item.id));
  const refs = new Set([...catalog.map(item => item.id), ...request.conversation.excerpts.map(item => `excerpts.${item.id}`)]);
  function valid(value) {
    if (Array.isArray(value)) return value.every(valid);
    if (!value || typeof value !== 'object') return true;
    if (value.participantId !== undefined && value.participantId !== null && !ids.has(value.participantId)) return false;
    if (value.evidence && !value.evidence.every(ref => refs.has(ref))) return false;
    return Object.values(value).every(valid);
  }
  if (!valid(data)) return false;
  if (feature === 'awards' && data.awards.length > request.options.count) return false;
  if (feature === 'lore' && data.themes.length > request.options.maxThemes) return false;
  if (feature === 'wrapped' && data.slides.length > request.options.maxSlides) return false;
  if (feature === 'participants' && new Set(data.participants.map(item => item.participantId)).size !== data.participants.length) return false;
  return true;
}
