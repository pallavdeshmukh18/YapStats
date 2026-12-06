import type {
  AnalyticsReport,
  Award,
  AwardId,
  AnalyticsOptions,
} from "../analytics/types";
import { AWARD_IDS } from "../analytics/types";
import { duration, number, participantIndex } from "../dashboard/presentation";

export const AWARD_DESIGNS: Record<
  AwardId,
  { title: string; icon: string; quip: string; theme: string }
> = {
  "certified-yapper": {
    title: "Certified Yapper",
    icon: "crown",
    quip: "The floor? Permanently yours.",
    theme: "lime",
  },
  "essay-writer": {
    title: "Essay Writer",
    icon: "pen",
    quip: "A tiny novel. Every time.",
    theme: "purple",
  },
  "night-owl": {
    title: "Night Owl",
    icon: "moon",
    quip: "Sleep mode was merely a suggestion.",
    theme: "dark",
  },
  "early-bird": {
    title: "Early Bird",
    icon: "sun",
    quip: "Already typing before the kettle.",
    theme: "pink",
  },
  "conversation-starter": {
    title: "Conversation Starter",
    icon: "spark",
    quip: "Someone had to break the silence.",
    theme: "lime",
  },
  "emoji-merchant": {
    title: "Emoji Merchant",
    icon: "smile",
    quip: "An entire mood. In graphemes.",
    theme: "purple",
  },
  "media-dealer": {
    title: "Media Dealer",
    icon: "image",
    quip: "The chat came with attachments.",
    theme: "blue",
  },
  "link-dealer": {
    title: "Link Dealer",
    icon: "link",
    quip: "The internet had a forwarding address.",
    theme: "pink",
  },
  "double-texter": {
    title: "Double Texter",
    icon: "messages",
    quip: "And another thing…",
    theme: "blue",
  },
  "rapid-responder": {
    title: "Rapid Responder",
    icon: "bolt",
    quip: "Small gaps. Carefully qualified.",
    theme: "dark",
  },
  "streak-champion": {
    title: "Streak Champion",
    icon: "flame",
    quip: "Kept the calendar company.",
    theme: "lime",
  },
};
export { AWARD_IDS };
export function awardValue(award: Award): string {
  const v = award.metric.value;
  const units: Record<string, string> = {
    messages: "authored messages",
    averageCharacters: "graphemes / text message",
    hourlyMessages: "messages in configured hours",
    sessionInitiations: "known session starts",
    emojiOccurrences: "emoji occurrences",
    mediaMessages: "media messages",
    urlOccurrences: "URL occurrences",
    extraMessages: "extra consecutive messages",
    longestActiveStreak: "consecutive active days",
  };
  return award.metric.key === "medianTurnGapMs"
    ? `${duration(v)} median incoming turn gap`
    : `${number(v)} ${units[award.metric.key] ?? award.metric.key}`;
}
export function eligibility(id: AwardId, options: AnalyticsOptions): string {
  const o = options.awards;
  const extra: Record<AwardId, string> = {
    "certified-yapper": "a positive authored count",
    "essay-writer": `${o.minTextMessages} available-text messages`,
    "night-owl": `${o.minEvents} messages in local hours ${o.nightHours.join(", ")}`,
    "early-bird": `${o.minEvents} messages in local hours ${o.earlyHours.join(", ")}`,
    "conversation-starter": `${o.minEvents} known session starts`,
    "emoji-merchant": `${o.minEvents} emoji occurrences`,
    "media-dealer": `${o.minEvents} media messages`,
    "link-dealer": `${o.minEvents} URL occurrences`,
    "double-texter": `${o.minEvents} extra consecutive messages`,
    "rapid-responder": `${o.minGapSamples} exact incoming turn gaps`,
    "streak-champion": `${o.minActiveDays} active dates`,
  };
  return `At least ${o.minMessages} authored messages; ${extra[id]}.`;
}
export function displayName(
  r: AnalyticsReport,
  aliases: Readonly<Record<string, string>>,
  id: string,
  useAliases = true,
): string {
  return (
    (useAliases && aliases[id]) || `Participant ${participantIndex(r, id) + 1}`
  );
}
export interface StorySlide {
  id: string;
  kind:
    | "intro"
    | "number"
    | "contributions"
    | "award"
    | "peak"
    | "timeline"
    | "words"
    | "emoji"
    | "media"
    | "streak"
    | "dynamics"
    | "records"
    | "final";
  title: string;
  hero: string;
  subtitle: string;
  note: string;
  theme: string;
  symbol?: string;
  awardId?: AwardId;
  items?: readonly { label: string; value: number; participantId?: string }[];
}
/** Projection of existing aggregates; never infers winners, replies, identity or full history. */
export function buildSlides(
  r: AnalyticsReport,
  aliases: Readonly<Record<string, string>> = {},
  participant = "all",
): StorySlide[] {
  const w = r.wrapped,
    slides: StorySlide[] = [
      {
        id: "intro",
        kind: "intro",
        title: "THIS EXPORT HAD A LOT TO SAY.",
        hero:
          r.conversationType === "group"
            ? "The group chat era."
            : r.conversationType === "personal"
              ? "Your shared yap era."
              : "Your conversation era.",
        subtitle: "A little nostalgia. A lot of local math.",
        note: "Only the observed export. Never the whole story.",
        theme: "lime",
        symbol: "✳",
      },
    ];
  if (!w.overview.totalMessages)
    return [
      ...slides,
      {
        id: "final",
        kind: "final",
        title: "NO AUTHORED MESSAGES YET",
        hero: "A quiet export.",
        subtitle:
          "Import an export with authored messages to find its highlights.",
        note: "No missing statistics have been invented.",
        theme: "purple",
      },
    ];
  slides.push({
    id: "messages",
    kind: "number",
    title: "YOUR CONVERSATION IN NUMBERS",
    hero: number(w.overview.totalMessages),
    subtitle: "authored messages. And somehow, there was more to say.",
    note:
      w.overview.observedDurationMs.status === "available"
        ? `${duration(w.overview.observedDurationMs.value)} observed local duration · ${number(w.timeline.activeDays)} active days`
        : `${number(w.timeline.activeDays)} active days · exact duration unavailable`,
    theme: "dark",
  });
  if (w.contributions.length)
    slides.push({
      id: "contributions",
      kind: "contributions",
      title: "EVERY VOICE LEFT A MARK",
      hero: `${number(w.overview.participantCount)} participant labels.`,
      subtitle:
        w.overview.participantCount > 6
          ? "First six in stable report order; explore everyone in Participants."
          : "Different people. One very busy chat.",
      note: "Counts include media, empty and deleted authored envelopes.",
      theme: "blue",
      items: w.contributions
        .slice(0, 6)
        .map((p) => ({
          label: displayName(r, aliases, p.participantId),
          value: p.messages,
          participantId: p.participantId,
        })),
    });
  const addAward = (a: Award) =>
    slides.push({
      id: `award-${a.id}`,
      kind: "award",
      awardId: a.id,
      title: "THE OFFICIAL",
      hero: a.title,
      subtitle:
        a.recipients
          .slice(0, 4)
          .map((id) => displayName(r, aliases, id))
          .join(" + ") +
        (a.recipients.length > 4
          ? ` + ${number(a.recipients.length - 4)} more tied recipients`
          : ""),
      note: `${awardValue(a)}. ${a.explanation}`,
      theme: AWARD_DESIGNS[a.id].theme,
      symbol: AWARD_DESIGNS[a.id].icon,
    });
  const yapper = w.awards.find((a) => a.id === "certified-yapper");
  if (yapper) addAward(yapper);
  if (w.peakHours)
    slides.push({
      id: "peak",
      kind: "peak",
      title: "THE CHAT HAD OFFICE HOURS",
      hero: w.peakHours.winners
        .slice(0, 4)
        .map((h) => `${String(h).padStart(2, "0")}:00`)
        .join(" / "),
      subtitle: `${number(w.peakHours.value)} messages in each peak local hour${w.peakHours.winners.length > 4 ? ` · ${w.peakHours.winners.length - 4} more tied` : ""}.`,
      note: "Local export hours. No timezone inferred. Exact ties share the spotlight.",
      theme: "pink",
      symbol: "✺",
    });
  if (w.busiestDays)
    slides.push({
      id: "busiest",
      kind: "peak",
      title: "THE DAY THE CHAT CLOCKED IN",
      hero: w.busiestDays.winners.slice(0, 2).join(" / "),
      subtitle: `${number(w.busiestDays.value)} messages on each busiest date${w.busiestDays.winners.length > 2 ? ` · ${w.busiestDays.winners.length - 2} more tied` : ""}.`,
      note: "Recorded local dates within this observed export.",
      theme: "purple",
      symbol: "✺",
    });
  if (r.temporal.daily.length)
    slides.push({
      id: "timeline",
      kind: "timeline",
      title: "A RHYTHM ALL YOUR OWN",
      hero: `${number(w.timeline.activeDays)} active days.`,
      subtitle: "Every bar is a sum of observed daily message counts.",
      note: "Adjacent periods may be combined; heights encode counts, not a decorative pattern.",
      theme: "dark",
      items: r.temporal.daily.map((d) => ({ label: d.date, value: d.count })),
    });
  if (w.topWords.length)
    slides.push({
      id: "words",
      kind: "words",
      title: "THE UNOFFICIAL CHAT DICTIONARY",
      hero: w.topWords[0].value,
      subtitle: `${number(w.topWords[0].count)} occurrences. A recurring theme, apparently.`,
      note: "Normalized available text; words and phrases need separate consent in shared cards.",
      theme: "lime",
      items: [...w.topWords.slice(0, 4), ...r.text.bigrams.slice(0, 2)].map(
        (f) => ({ label: f.value, value: f.count }),
      ),
    });
  if (w.topEmojis.length)
    slides.push({
      id: "emoji",
      kind: "emoji",
      title: "YOUR CHAT, IN ONE EMOJI",
      hero: w.topEmojis[0].value,
      subtitle: `${number(w.topEmojis[0].count)} occurrences. An entire mood.`,
      note: "Top ranked emoji; equal counts may share the lead. Complete emoji graphemes preserved.",
      theme: "purple",
      symbol: w.topEmojis[0].value,
    });
  if (w.media.total || w.links.occurrences)
    slides.push({
      id: "media",
      kind: "media",
      title: "THE CHAT HAD EXTRAS",
      hero: number(w.media.total),
      subtitle: `media messages. Plus ${number(w.links.messages)} link-containing messages and ${number(w.links.occurrences)} URL occurrences.`,
      note: `${number(w.links.unique)} distinct URLs. No attachment contents or previews inferred.`,
      theme: "blue",
      symbol: "✦",
    });
  if (w.streaks.longestDays > 0)
    slides.push({
      id: "streak",
      kind: "streak",
      title: "THE CALENDAR WAS LISTENING",
      hero: number(w.streaks.longestDays),
      subtitle: "consecutive active local days. Kept showing up.",
      note: "Longest streak within the observed export window.",
      theme: "pink",
      symbol: "✹",
    });
  if (w.dynamics.sessions)
    slides.push({
      id: "dynamics",
      kind: "dynamics",
      title: "THE BACK-AND-FORTH HAD CHAPTERS",
      hero: number(w.dynamics.sessions),
      subtitle: `observed sessions. ${number(w.dynamics.turns)} conversational turns.`,
      note: `Session threshold ${duration(r.options.sessionInactivityThresholdMs)}. ${w.dynamics.gaps.medianMs.status === "available" ? `${duration(w.dynamics.gaps.medianMs.value)} median exact incoming turn gap.` : "Exact median gap unavailable."} Gaps do not establish direct replies.`,
      theme: "dark",
      symbol: "〰",
    });
  if (w.records.longestMessage)
    slides.push({
      id: "records",
      kind: "records",
      title: "ONE MESSAGE WENT THE DISTANCE",
      hero: number(w.records.longestMessage.value),
      subtitle: `graphemes in the longest available message · ${number(w.records.longestMessage.ties)} tied record${w.records.longestMessage.ties === 1 ? "" : "s"}.`,
      note: "No private message text appears here or in generated cards.",
      theme: "purple",
      symbol: "✎",
    });
  w.awards
    .filter(
      (a) =>
        a.id !== "certified-yapper" &&
        (participant === "all" ||
          a.recipients.includes(participant as (typeof a.recipients)[number])),
    )
    .forEach(addAward);
  slides.push({
    id: "final",
    kind: "final",
    title: "YOU YAP. WE DO THE MATH.",
    hero: "Same chat. New perspective.",
    subtitle: `${number(w.overview.totalMessages)} authored messages. ${number(w.overview.participantCount)} participant labels. ${number(w.awards.length)} eligible awards.`,
    note: "A recap of this export, calculated on your device. The rest is your story.",
    theme: "lime",
    symbol: "✳",
  });
  return slides;
}
