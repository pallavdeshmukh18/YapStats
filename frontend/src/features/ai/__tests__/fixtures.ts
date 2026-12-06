import { roastFact } from "../report-validation";
import type { Capabilities, Outputs } from "../contracts";
import type { AIFeature, AIRequest } from "../../analytics/ai-payload";
import { chat, record, report } from "../../analytics/__tests__/helpers";
export const sample = () =>
  report(
    chat(
      Array.from({ length: 12 }, (_, i) =>
        record(
          17 + Math.floor(i / 4),
          `1:${String(i).padStart(2, "0")}:00`,
          i < 7 ? "Aster" : "Birch",
          i === 0
            ? "SECRET_TOPIC https://private.invalid 👩🏽‍💻"
            : i === 1 || i === 2
              ? "image omitted"
              : "Secret excerpt",
        ),
      ),
    ),
  );
export const caps: Capabilities = {
  promptVersion: "2.1.6",
  version: "1.0",
  provider: "groq",
  model: "openai/gpt-oss-20b",
  status: "configured",
  externalProcessing: true,
  features: [
    "summary",
    "participants",
    "awards",
    "roast",
    "lore",
    "wrapped",
  ].map((id) => ({ id: id as AIFeature, enabled: true })),
  providers: ["mock", "openai", "gemini", "groq"].map((id) => ({
    id,
    selected: id === "groq",
    keyConfigured: id === "mock" ? null : id === "groq",
  })),
  limits: {
    bodyBytes: 65536,
    inputTokenBudget: 16000,
    outputTokens: 1800,
    excerpts: 20,
    excerptCharacters: 1000,
    participants: 100,
  },
  privacy: {
    consentRequired: true,
    excerptConsentRequired: true,
    serverPersistence: false,
    providerRetention: "Provider policies govern retention.",
  },
};
export const request: AIRequest = {
  version: "1.0",
  consent: { aiProcessing: true, shareExcerpts: false },
  conversation: {
    type: "personal",
    participants: [{ id: "p1" }, { id: "p2" }],
    statistics: {
      totalMessages: 12,
      participantCounts: [
        { participantId: "p1", messageCount: 7 },
        { participantId: "p2", messageCount: 5 },
      ],
      activeDays: 3,
      mediaMessages: 2,
      linkMessages: 1,
    },
    excerpts: [],
  },
  options: { length: "short" },
};
const evidence = ["stats.totalMessages"],
  limitations = ["Only supplied aggregate counts; not complete history."];
export const outputs: Outputs = {
  summary: {
    overview: "Twelve observed messages.",
    highlights: [{ text: "A supplied total of twelve.", evidence }],
    limitations,
  },
  participants: {
    participants: [
      {
        participantId: "p1",
        observations: [
          {
            text: "A supplied contribution.",
            evidence: ["stats.participantCounts.p1"],
          },
        ],
      },
      { participantId: "p2", observations: [] },
    ],
    limitations,
  },
  awards: {
    awards: [
      {
        participantId: "p1",
        title: "Tiny Desk Yapper",
        description: "Seven messages supplied.",
        evidence: ["stats.participantCounts.p1"],
      },
    ],
    limitations,
  },
  roast: {
    intro: "Gentle synthetic joke.",
    lines: [
      {
        participantId: "p1",
        text: "The keyboard got its seven-step workout.",
        evidence: ["stats.participantCounts.p1"],
      },
      {
        participantId: null,
        text: "Twelve messages, one very small novel.",
        evidence,
      },
    ],
    limitations,
  },
  lore: { themes: [], limitations },
  wrapped: {
    headline: "Your observed chapter",
    slides: [
      {
        title: "Tiny snapshot",
        body: "Twelve supplied messages.",
        participantId: null,
        evidence,
      },
    ],
    limitations,
  },
};
export const requestId = "00000000-0000-4000-8000-000000000001";
export const envelope = (feature: AIFeature) => ({
  success: true,
  requestId,
  data: outputs[feature],
  meta: {
    version: "1.0",
    feature,
    provider: caps.provider,
    model: caps.model,
    mock: false,
    promptVersion: "2.1.6",
  },
});
export const capabilityEnvelope = () => ({
  success: true,
  requestId,
  data: caps,
});
export const jsonResponse = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "X-Request-Id": requestId,
      ...headers,
    },
  });
export const optionsFor = (feature: AIFeature) =>
  (
    ({
      summary: { length: "short" },
      participants: { focus: "balanced" },
      awards: { count: 2 },
      roast: { intensity: "gentle" },
      lore: { maxThemes: 2 },
      wrapped: { maxSlides: 2, style: "warm" },
    }) as const
  )[feature];

export function reportOutput(req: AIRequest): Outputs['roast'] {
  if (req.conversation.statistics.totalMessages < 20) return { intro: 'The chat, given the full roast treatment.', lines: [], limitations: ['Not enough evidence for a developed report.'] };
  return {
    intro: 'The chat, given the full roast treatment.',
    lines: [null, ...req.conversation.participants.slice(0, 6).map(p => p.id), null].map((id, i) => {
      const fact = roastFact(req, id, i === req.conversation.participants.slice(0, 6).length + 1);
      const excerpt = req.conversation.excerpts.find(e => e.participantId === id);
      return { participantId: id, text: [fact.text, ...(excerpt ? [`Selected excerpt (${id}): “${excerpt.text}”`] : []),
        `Imagine ${id ?? 'the chat'} as a ${['velvet', 'paper', 'glittering', 'cardboard'][i]} theatre production, complete with a curtain that could receive its own imaginary acting credit. This theatrical scene is a joke about the supplied contribution.`,
        `In roast terms, ${['the scenery', 'the costume rail', 'the prop cupboard', 'the curtain call'][i]} could receive an honorary trophy for dramatic commitment. The ceremony is entirely imaginary, including the suspiciously elaborate acceptance speech.`,
      ].join('\n\n'), evidence: [...fact.references, ...(excerpt ? [`excerpts.${excerpt.id}`] : [])] };
    }), limitations: ['Synthetic report fixture; interpretation is entertainment.'],
  };
}

export const reportSample = () => report(chat(Array.from({ length: 40 }, (_, i) => record(17, `1:${String(i).padStart(2, "0")}:00`, i % 2 ? "Synthetic Birch" : "Synthetic Aster", "A synthetic plan about a synthetic plan."))));
