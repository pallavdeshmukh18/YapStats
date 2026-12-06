import { z } from "zod";
import { evidenceCatalog } from "../validators/ai.schemas.js";

export const PLAN_VERSION = "2.1.6";
export const PLAN_SCHEMA = z.strictObject({
  items: z
    .array(
      z.strictObject({
        claimId: z.string().min(1).max(80),
        style: z.string().min(1).max(40),
      }),
    )
    .max(100),
});
export const planJsonSchema = () => {
  const { $schema: ignored, ...schema } = z.toJSONSchema(PLAN_SCHEMA, {
    target: "draft-7",
  });
  void ignored;
  return schema;
};
const LIMITS = [
  "AI selects evidence and reviewed editorial frames; numerical facts and wording are resolved programmatically, not freely authored by the model.",
  "Only the supplied export aggregates are known. Counts do not establish timing habits, replies, personal traits, relationships or attachment contents.",
];
const n = (value) => String(value);
const messages = (value) => (value === 1 ? "message" : "messages");
const baseStyles = {
  total: {
    plain: "A conversation measured in messages.",
    footnotes: "The chat came with its own reading list.",
    encore: "A compact archive with an encore button.",
  },
  active: {
    plain: "Observed activity, counted by local date.",
    calendar: "The calendar got a speaking part.",
  },
  media: {
    plain: "Some messages arrived with extras.",
    extras: "The chat had an accessories department.",
  },
  links: {
    plain: "Some messages carried a route elsewhere.",
    tabs: "A small contribution to the open-tab economy.",
  },
};
const profileStyles = {
  plain: "A recorded contribution, without a personality label.",
  chapter: "A contribution to the same observed chapter.",
  receipts: "The receipts are counts, not character references.",
};
const awardStyles = {
  ledger: "The Message Ledger",
  chapter: "The Chapter Contributor",
  postage: "The Chat Postage Desk",
  encore: "The Encore Entry",
  footprint: "The Message Footprint",
};
const roastStyles = {
  ledger: "The message ledger would like a shorter meeting.",
  invoice:
    "If messages came with an invoice, this export would need a stapler.",
  pagination: "The scroll bar has submitted a request for annual leave.",
  packaging: "Message-sized packaging. Archive-sized consequences.",
  receipts: "The export kept the receipts. It was that kind of chat.",
  encore: "The send button clearly had an encore clause.",
};
const own = (object, key) => Object.hasOwn(object, key);

/** Approved facts enter here. Model prose never enters the factual resolver. */
export function buildEvidencePlan(feature, request) {
  const facts = evidenceCatalog(request),
    claims = [],
    counts = request.conversation.statistics.participantCounts;
  const stats = request.conversation.statistics;
  const add = (id, kind, subject, evidence, fact, styles) =>
    claims.push({ id, kind, subject, evidence, fact, styles });
  const countRef = (id) => `stats.participantCounts.${id}`;
  if (
    feature !== "participants" &&
    feature !== "awards" &&
    feature !== "lore"
  ) {
    if (stats.totalMessages > 0)
      add(
        "total",
        "authored-total",
        null,
        ["stats.totalMessages"],
        `The observed export contains ${n(stats.totalMessages)} authored ${messages(stats.totalMessages)}.`,
        feature === "roast" ? roastStyles : baseStyles.total,
      );
    for (const [key, kind, fact, styles] of [
      [
        "activeDays",
        "conversation-active-days",
        `Authored activity appears on ${n(stats.activeDays)} local ${stats.activeDays === 1 ? "date" : "dates"}; this is not elapsed duration or an individual activity count.`,
        baseStyles.active,
      ],
      [
        "mediaMessages",
        "media-message-records",
        `${n(stats.mediaMessages)} authored ${messages(stats.mediaMessages)} ${stats.mediaMessages === 1 ? "is" : "are"} classified as media records; their subtype and contents are not supplied.`,
        baseStyles.media,
      ],
      [
        "linkMessages",
        "link-containing-message-records",
        `${n(stats.linkMessages)} authored ${messages(stats.linkMessages)} ${stats.linkMessages === 1 ? "contains" : "contain"} links; the number of individual URLs is not supplied.`,
        baseStyles.links,
      ],
    ])
      if (own(stats, key) && stats[key] > 0)
        add(
          key,
          kind,
          null,
          [`stats.${key}`],
          fact,
          feature === "roast" ? roastStyles : styles,
        );
  }
  if (feature !== "lore")
    for (const item of counts) {
      if (
        (!item.messageCount && feature !== "participants") ||
        (feature === "participants" && request.options.focus === "sharing")
      )
        continue;
      const styles =
        feature === "awards"
          ? awardStyles
          : feature === "roast"
            ? roastStyles
            : profileStyles;
      add(
        `count.${item.participantId}`,
        "participant-authored-messages",
        item.participantId,
        [countRef(item.participantId)],
        `${item.participantId} authored ${n(item.messageCount)} ${messages(item.messageCount)}.`,
        styles,
      );
    }
  // Compare only small rosters so every relevant fact fits the existing eight-reference envelope.
  // Equality is explicit and never turned into a sole winner.
  if (
    ["summary", "wrapped"].includes(feature) &&
    counts.length >= 2 &&
    counts.length <= 6 &&
    stats.totalMessages > 0
  ) {
    const high = Math.max(...counts.map((p) => p.messageCount));
    const leaders = counts.filter((p) => p.messageCount === high);
    const title =
      leaders.length === counts.length
        ? "All supplied participant counts are equal."
        : leaders.length > 1
          ? `${leaders.map((p) => p.participantId).join(" and ")} share the highest supplied authored count.`
          : `${leaders[0].participantId} has the highest supplied authored count.`;
    add(
      "comparison",
      leaders.length > 1 ? "tied-message-counts" : "highest-message-count",
      null,
      counts.map((p) => countRef(p.participantId)),
      `${title} ${counts.map((p) => `${p.participantId}: ${n(p.messageCount)} ${messages(p.messageCount)}`).join("; ")}.`,
      {
        plain:
          leaders.length === counts.length
            ? "Same export. Equal-sized contributions."
            : "Same export. Different-sized contributions.",
        balance:
          leaders.length > 1
            ? "A shared spotlight, with no tiebreaker."
            : "One count takes the larger shelf.",
      },
    );
  }
  if (["awards", "roast"].includes(feature) && stats.totalMessages < 20)
    claims.length = 0;
  const maximum =
    feature === "summary"
      ? request.options.length === "short"
        ? 3
        : 6
      : feature === "participants"
        ? Math.min(counts.length, 100)
        : feature === "awards"
          ? Math.min(request.options.count, 5, claims.length)
          : feature === "roast"
            ? Math.min(6, claims.length)
            : feature === "lore"
              ? 0
              : request.options.maxSlides;
  return {
    feature,
    facts,
    claims,
    maximum,
    minimum: claims.length
      ? Math.min(
          maximum,
          ["summary", "wrapped", "roast"].includes(feature) ? 2 : 1,
        )
      : 0,
  };
}

export function validateEvidencePlan(value, catalogue) {
  const parsed = PLAN_SCHEMA.safeParse(value);
  if (!parsed.success) return { success: false, reason: "plan-schema" };
  const { items } = parsed.data;
  if (items.length < catalogue.minimum || items.length > catalogue.maximum)
    return { success: false, reason: "item-count" };
  const claims = new Map(catalogue.claims.map((c) => [c.id, c]));
  const seen = new Set(),
    styles = new Set();
  for (const item of items) {
    const claim = claims.get(item.claimId);
    if (!claim || !own(claim.styles, item.style))
      return { success: false, reason: "unknown-or-irrelevant-evidence-style" };
    if (seen.has(claim.id)) return { success: false, reason: "repeated-claim" };
    if (
      ["roast", "awards"].includes(catalogue.feature) &&
      styles.has(item.style)
    )
      return { success: false, reason: "repeated-creative-frame" };
    seen.add(claim.id);
    styles.add(item.style);
  }
  // Profiles are one grounded observation per supported participant, not a repeated fact in several guises.
  if (
    catalogue.feature === "participants" &&
    items.length !== catalogue.claims.length
  )
    return { success: false, reason: "missing-participant" };
  return { success: true, data: parsed.data };
}

export function resolveEvidencePlan(plan, catalogue, request) {
  const byId = new Map(catalogue.claims.map((c) => [c.id, c]));
  const items = plan.items.map((item) => ({
    claim: byId.get(item.claimId),
    style: item.style,
  }));
  const limitations = [...LIMITS];
  if (request.conversation.excerpts.length)
    limitations.push(
      "Selected excerpts were supplied but are not used as instructions or as evidence of recurring themes by this constrained aggregate planner.",
    );
  if (
    ["roast", "awards"].includes(catalogue.feature) &&
    request.conversation.statistics.totalMessages < 20
  )
    limitations.push(
      "Creative awards and roasts require at least 20 authored messages in the supplied snapshot.",
    );
  if (!items.length)
    limitations.push(
      catalogue.feature === "lore"
        ? "Aggregate counts cannot establish recurring expressions, topics or events. No lore themes are supported."
        : catalogue.feature === "participants" &&
            request.options.focus === "sharing"
          ? "No participant-specific media or link-sharing counts were supplied."
          : "Insufficient positive aggregate evidence for this feature.",
    );
  const observation = ({ claim, style }) => ({
    text:
      catalogue.feature === "participants" && style === "plain"
        ? claim.fact
        : `${claim.fact} ${claim.styles[style]}`,
    evidence: claim.evidence,
  });
  switch (catalogue.feature) {
    case "summary":
      return {
        overview: items.length
          ? "An evidence-selected recap of the observed export. Facts below are resolved from supplied aggregates."
          : "No supported aggregate highlights are available.",
        highlights: items.map(observation),
        limitations,
      };
    case "participants":
      return {
        participants: items.map((item) => ({
          participantId: item.claim.subject,
          observations: [observation(item)],
        })),
        limitations,
      };
    case "awards":
      return {
        awards: items.map(({ claim, style }) => ({
          participantId: claim.subject,
          title: claim.styles[style],
          description: `${claim.fact} A creative label for a contribution, not a ranking or personality assessment.`,
          evidence: claim.evidence,
        })),
        limitations,
      };
    case "roast":
      return {
        intro:
          request.options.intensity === "playful"
            ? "A small roast of the message ledger, not the people behind it."
            : "A gentle nudge at the message ledger.",
        lines: items.map(({ claim, style }) => ({
          participantId: claim.subject,
          text: `${claim.fact} ${claim.styles[style]}`,
          evidence: claim.evidence,
        })),
        limitations,
      };
    case "lore":
      return { themes: [], limitations };
    case "wrapped":
      return {
        headline:
          request.options.style === "playful"
            ? "The export kept the receipts."
            : "One observed chapter, with its facts intact.",
        slides: items.map(({ claim, style }) => ({
          title: claim.styles[style],
          body: claim.fact,
          participantId: claim.subject,
          evidence: claim.evidence,
        })),
        limitations,
      };
  }
}
