import { narrativeIsUnsafe, narrativePrefix, reportParts, roastFact } from "./report-validation";
import type { AIFeature, AIRequest } from "../analytics/ai-payload";
export const FEATURES: readonly AIFeature[] = [
  "summary",
  "participants",
  "awards",
  "roast",
  "lore",
  "wrapped",
];
export type Provider = "mock" | "openai" | "gemini" | "groq" | "disabled";
export interface Capabilities {
  version: "1.0";
  promptVersion: string;
  provider: Provider;
  model: string | null;
  status: "configured" | "unconfigured" | "disabled" | "draining";
  externalProcessing: boolean;
  features: { id: AIFeature; enabled: boolean }[];
  providers: { id: string; selected: boolean; keyConfigured: boolean | null }[];
  limits: {
    bodyBytes: number;
    inputTokenBudget: number;
    outputTokens: number;
    excerpts: number;
    excerptCharacters: number;
    participants: number;
  };
  privacy: {
    consentRequired: true;
    excerptConsentRequired: true;
    serverPersistence: false;
    providerRetention: string;
  };
}
export interface Observation {
  text: string;
  evidence: string[];
}
export interface Outputs {
  summary: {
    overview: string;
    highlights: Observation[];
    limitations: string[];
  };
  participants: {
    participants: { participantId: string; observations: Observation[] }[];
    limitations: string[];
  };
  awards: {
    awards: {
      participantId: string;
      title: string;
      description: string;
      evidence: string[];
    }[];
    limitations: string[];
  };
  roast: {
    intro: string;
    lines: { participantId: string | null; text: string; evidence: string[] }[];
    limitations: string[];
  };
  lore: {
    themes: { title: string; description: string; evidence: string[] }[];
    limitations: string[];
  };
  wrapped: {
    headline: string;
    slides: {
      title: string;
      body: string;
      participantId: string | null;
      evidence: string[];
    }[];
    limitations: string[];
  };
}
export interface Meta {
  version: "1.0";
  feature: AIFeature;
  provider: Provider;
  model: string;
  mock: boolean;
  promptVersion: string;
}
export type AIResponse = {
  [F in AIFeature]: {
    feature: F;
    data: Outputs[F];
    meta: Meta;
    requestId: string;
    latencyMs: number;
    rateLimit: string | null;
  };
}[AIFeature];
export const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const exact = (v: unknown, keys: string[]): v is Record<string, unknown> =>
  isObject(v) &&
  Object.keys(v).length === keys.length &&
  keys.every((k) => Object.hasOwn(v, k));
const str = (v: unknown, max = 800, min = 1): v is string =>
  typeof v === "string" && v.length >= min && v.length <= max;
const list = (
  v: unknown,
  max: number,
  p: (v: unknown) => boolean,
  min = 0,
): v is unknown[] =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(p);
const count = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
export const validRequestId = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/iu.test(v);
export function validCapabilities(v: unknown): v is Capabilities {
  if (
    !exact(v, [
      "version",
      "promptVersion",
      "provider",
      "model",
      "status",
      "externalProcessing",
      "features",
      "providers",
      "limits",
      "privacy",
    ])
  )
    return false;
  if (
    v.version !== "1.0" ||
    v.promptVersion !== "2.1.6" ||
    !["disabled", "mock", "openai", "gemini", "groq"].includes(
      String(v.provider),
    ) ||
    !(v.model === null || str(v.model, 200)) ||
    !["configured", "unconfigured", "disabled", "draining"].includes(
      String(v.status),
    ) ||
    typeof v.externalProcessing !== "boolean"
  )
    return false;
  if (
    !list(
      v.features,
      6,
      (f) =>
        exact(f, ["id", "enabled"]) &&
        FEATURES.includes(f.id as AIFeature) &&
        typeof f.enabled === "boolean",
      6,
    ) ||
    new Set(v.features.map((f) => (f as { id: string }).id)).size !== 6
  )
    return false;
  if (
    !list(
      v.providers,
      4,
      (p) =>
        exact(p, ["id", "selected", "keyConfigured"]) &&
        ["mock", "openai", "gemini", "groq"].includes(String(p.id)) &&
        typeof p.selected === "boolean" &&
        (typeof p.keyConfigured === "boolean" || p.keyConfigured === null),
      4,
    )
  )
    return false;
  if (
    !exact(v.limits, [
      "bodyBytes",
      "inputTokenBudget",
      "outputTokens",
      "excerpts",
      "excerptCharacters",
      "participants",
    ]) ||
    !Object.values(v.limits).every(count)
  )
    return false;
  return (
    exact(v.privacy, [
      "consentRequired",
      "excerptConsentRequired",
      "serverPersistence",
      "providerRetention",
    ]) &&
    v.privacy.consentRequired === true &&
    v.privacy.excerptConsentRequired === true &&
    v.privacy.serverPersistence === false &&
    str(v.privacy.providerRetention, 500)
  );
}
/** Strict contract mirror plus request-bound evidence/participant validation. */
export function validOutput(
  feature: AIFeature,
  v: unknown,
  request: AIRequest,
): v is Outputs[AIFeature] {
  const report = feature === "roast" && (request.options as { format?: string }).format === "report";
  if (
    (!report && !validAggregateClaims(v)) ||
    !isObject(v) ||
    !list(v.limitations, 8, (s) => str(s, 300), 1)
  )
    return false;
  const ids = new Set(request.conversation.participants.map((p) => p.id)),
    refs = new Set([
      ...request.conversation.excerpts.map(e => `excerpts.${e.id}`),
      "stats.totalMessages",
      ...request.conversation.statistics.participantCounts.map(
        (p) => `stats.participantCounts.${p.participantId}`,
      ),
      ...["activeDays", "mediaMessages", "linkMessages"]
        .filter((k) => Object.hasOwn(request.conversation.statistics, k))
        .map((k) => `stats.${k}`),
    ]);
  const id = (v: unknown, nullable = false) =>
    (nullable && v === null) || (typeof v === "string" && ids.has(v));
  const evidence = (v: unknown) =>
    list(
      v,
      8,
      (r) => typeof r === "string" && r.length <= 100 && refs.has(r),
      1,
    );
  const obs = (v: unknown) =>
    exact(v, ["text", "evidence"]) && str(v.text) && evidence(v.evidence);
  switch (feature) {
    case "summary":
      return (
        exact(v, ["overview", "highlights", "limitations"]) &&
        str(v.overview) &&
        list(v.highlights, 8, obs)
      );
    case "participants":
      return (
        exact(v, ["participants", "limitations"]) &&
        list(
          v.participants,
          100,
          (p) =>
            exact(p, ["participantId", "observations"]) &&
            id(p.participantId) &&
            list(p.observations, 6, obs),
        ) &&
        new Set(
          (v.participants as { participantId: string }[]).map(
            (p) => p.participantId,
          ),
        ).size === (v.participants as unknown[]).length
      );
    case "awards":
      return (
        exact(v, ["awards", "limitations"]) &&
        list(
          v.awards,
          Math.min(10, Number((request.options as { count: number }).count)),
          (a) =>
            exact(a, ["participantId", "title", "description", "evidence"]) &&
            id(a.participantId) &&
            str(a.title, 100) &&
            str(a.description) &&
            evidence(a.evidence),
        )
      );
    case "roast":
      if (report) return validRoastReport(v, request);
      return (
        exact(v, ["intro", "lines", "limitations"]) &&
        str(v.intro) &&
        list(
          v.lines,
          10,
          (l) =>
            exact(l, ["participantId", "text", "evidence"]) &&
            id(l.participantId, true) &&
            str(l.text, (request.options as { format?: string }).format === "report" ? 2400 : 800) &&
            evidence(l.evidence),
        )
      );
    case "lore":
      return (
        exact(v, ["themes", "limitations"]) &&
        list(
          v.themes,
          Math.min(
            8,
            Number((request.options as { maxThemes: number }).maxThemes),
          ),
          (t) =>
            exact(t, ["title", "description", "evidence"]) &&
            str(t.title, 100) &&
            str(t.description) &&
            evidence(t.evidence),
        )
      );
    case "wrapped":
      return (
        exact(v, ["headline", "slides", "limitations"]) &&
        str(v.headline, 120) &&
        list(
          v.slides,
          Math.min(
            10,
            Number((request.options as { maxSlides: number }).maxSlides),
          ),
          (s) =>
            exact(s, ["title", "body", "participantId", "evidence"]) &&
            str(s.title, 100) &&
            str(s.body) &&
            id(s.participantId, true) &&
            evidence(s.evidence),
        )
      );
  }
}
export function validEnvelope(
  v: unknown,
  feature: AIFeature,
  request: AIRequest,
  caps: Capabilities,
): boolean {
  return (
    exact(v, ["success", "requestId", "data", "meta"]) &&
    v.success === true &&
    validRequestId(v.requestId) &&
    exact(v.meta, [
      "version",
      "feature",
      "provider",
      "model",
      "mock",
      "promptVersion",
    ]) &&
    v.meta.version === "1.0" &&
    v.meta.feature === feature &&
    v.meta.provider === caps.provider &&
    v.meta.model === caps.model &&
    v.meta.mock === (caps.provider === "mock") &&
    v.meta.promptVersion === caps.promptVersion &&
    validOutput(feature, v.data, request)
  );
}

export function validAggregateClaims(value: unknown): boolean {
  const forbidden =
    /\b(?:photos?|photographs?|pictures?|videos?|audio|voice notes?|photo albums?|midnight|mornings?|evenings?|weekends?|friends?|party[-\u2011 ]starter|quiet one)\b|\b\d+\s+(?:shared\s+)?links\b|%|\bpercent(?:age)?s?\b/iu;
  if (Array.isArray(value)) return value.every(validAggregateClaims);
  if (!isObject(value))
    return typeof value !== "string" || !forbidden.test(value);
  return Object.entries(value).every(
    ([key, item]) =>
      ["limitations", "evidence", "participantId"].includes(key) ||
      validAggregateClaims(item),
  );
}

function validRoastReport(v: Record<string, unknown>, request: AIRequest): boolean {
  if (!exact(v, ["intro", "lines", "limitations"]) || v.intro !== "The chat, given the full roast treatment." || !Array.isArray(v.lines)) return false;
  if (request.conversation.statistics.totalMessages < 20) return v.lines.length === 0;
  const subjects = request.conversation.participants.slice(0, 6).map(p => p.id);
  const expected = [null, ...subjects, null];
  if (v.lines.length !== expected.length) return false;
  const used = new Set<string>(), excerpts = new Set<string>();
  return v.lines.every((line, i) => {
    if (!exact(line, ["participantId", "text", "evidence"]) || line.participantId !== expected[i] || !str(line.text, 2400)) return false;
    const parts = reportParts(line.text, expected[i], request);
    if (!parts || parts.paragraphs.length !== 2 || (expected[i] !== null && request.conversation.excerpts.some(e => e.participantId === expected[i]) && !parts.quote)) return false;
    const expectedFact = roastFact(request, expected[i], i === expected.length - 1);
    if (parts.fact !== expectedFact.text) return false;
    const refs = [...expectedFact.references, ...(parts.quote ? [`excerpts.${parts.quote.id}`] : [])];
    if (JSON.stringify(line.evidence) !== JSON.stringify(refs)) return false;
    if (parts.quote) {
      if (excerpts.has(parts.quote.id)) return false;
      excerpts.add(parts.quote.id);
    }
    return parts.paragraphs.every(p => {
      const mentioned = [...p.matchAll(/\bp\d+\b/gu)].map(m => m[0]);
      const allowed = expected[i] === null ? subjects : [expected[i]];
      const normalized = p.toLowerCase().replace(/\s+/gu, " ").trim();
      if (!str(p, 550, 100) || !narrativePrefix.test(p) || mentioned.some(id => !allowed.includes(id)) || narrativeIsUnsafe(p) || !validAggregateClaims(p) || used.has(normalized)) return false;
      used.add(normalized); return true;
    });
  });
}
