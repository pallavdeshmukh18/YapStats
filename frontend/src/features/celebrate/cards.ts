import type { AnalyticsReport } from "../analytics/types";
import { awardValue, buildSlides, displayName } from "./model";
import { duration, number } from "../dashboard/presentation";
export const TEMPLATES = [
  "recap",
  "contribution",
  "award",
  "emoji",
  "word",
  "streak",
  "peak",
  "wrapped",
] as const;
export type Template = (typeof TEMPLATES)[number];
export const THEMES = {
  lime: { bg: "#C4F82A", fg: "#101010", accent: "#101010" },
  purple: { bg: "#AA8CF6", fg: "#101010", accent: "#101010" },
  dark: { bg: "#101010", fg: "#F5F5F5", accent: "#C4F82A" },
  pink: { bg: "#F2A8CF", fg: "#101010", accent: "#101010" },
  blue: { bg: "#97B9F5", fg: "#101010", accent: "#101010" },
} as const;
export type Theme = keyof typeof THEMES;
export interface CardSettings {
  template: Template;
  ratio: "story" | "square";
  theme: Theme;
  participantId: string;
  awardId: string;
  highlightId: string;
  showNames: boolean;
  useAliases: boolean;
  showDates: boolean;
  showStats: boolean;
  includeWords: boolean;
}
export function defaultSettings(r: AnalyticsReport): CardSettings {
  return {
    template: "recap",
    ratio: "story",
    theme: "lime",
    participantId: r.participants[0]?.participantId ?? "",
    awardId: r.awards[0]?.id ?? "",
    highlightId: "messages",
    showNames: true,
    useAliases: false,
    showDates: false,
    showStats: true,
    includeWords: false,
  };
}
/** This is the entire export payload. Never pass the analytics report to the renderer. */
export interface CardContent {
  title: string;
  hero: string;
  subtitle: string;
  note: string;
  footer: string;
  symbol: string;
  names: string[];
  bars: { label: string; value: number }[];
  available: boolean;
}
export function cardContent(
  r: AnalyticsReport,
  s: CardSettings,
  aliases: Readonly<Record<string, string>>,
): CardContent {
  const w = r.wrapped,
    content: CardContent = {
      title: "YOUR OBSERVED CHAT, RECAPTURED.",
      hero: s.showStats ? number(w.overview.totalMessages) : "Your yap era.",
      subtitle: s.showStats
        ? `${number(w.overview.participantCount)} participant labels · ${number(w.timeline.activeDays)} active days`
        : "A little nostalgia. A lot of yap.",
      note: "Only this export. Never the whole story.",
      footer: "You yap. We do the math.",
      symbol: "✳",
      names: [],
      bars: [],
      available: w.overview.totalMessages > 0,
    };
  const name = (id: string) => displayName(r, aliases, id, s.useAliases);
  const p = r.participants.find((p) => p.participantId === s.participantId);
  if (s.template === "contribution") {
    content.title = "LEFT A MARK ON THE CHAT";
    content.hero =
      s.showStats && p ? number(p.messages) : "A voice of your own.";
    content.subtitle =
      s.showStats && p
        ? `${p.contributionPercent.status === "available" ? `${number(p.contributionPercent.value)}% of all authored messages` : "Contribution share unavailable"}`
        : "Every voice counts.";
    content.names = s.showNames && p ? [name(p.participantId)] : [];
    content.available = !!p;
  }
  if (s.template === "award") {
    const a = r.awards.find((a) => a.id === s.awardId);
    content.title = "THE OFFICIAL";
    content.hero = a?.title ?? "No eligible award";
    content.subtitle =
      s.showStats && a ? awardValue(a) : "The numbers have spoken.";
    content.names = s.showNames && a ? a.recipients.slice(0, 4).map(name) : [];
    content.note = a
      ? `${a.recipients.length > 4 && s.showNames ? `+ ${number(a.recipients.length - 4)} more tied recipients. ` : ""}${a.explanation}`
      : "No winner has been invented.";
    content.symbol = a?.id === "certified-yapper" ? "crown" : "✦";
    content.available = !!a;
  }
  if (s.template === "emoji") {
    const top = w.topEmojis[0];
    content.title = "OUR CHAT IN ONE EMOJI";
    content.hero = top?.value ?? "No emoji yet";
    content.symbol = top?.value ?? "✳";
    content.subtitle =
      s.showStats && top
        ? `${number(top.count)} occurrences. An entire mood.`
        : "An entire mood.";
    content.note = "Top ranked emoji. Equal counts may share the lead.";
    content.available = !!top;
  }
  if (s.template === "word") {
    const top = w.topWords[0];
    content.title = "THE UNOFFICIAL CHAT DICTIONARY";
    content.hero = s.includeWords && top ? top.value : "Words stay private.";
    content.subtitle =
      s.includeWords && s.showStats && top
        ? `${number(top.count)} occurrences.`
        : "Deliberately include words to reveal this highlight.";
    content.symbol = "✎";
    content.available = !!top && s.includeWords;
  }
  if (s.template === "streak") {
    content.title = "KEPT THE CALENDAR COMPANY";
    content.hero = s.showStats
      ? number(w.streaks.longestDays)
      : "Kept showing up.";
    content.subtitle = "consecutive active local days";
    content.symbol = "✹";
    content.available = w.streaks.longestDays > 0;
  }
  if (s.template === "peak") {
    content.title = "THE CHAT HAD OFFICE HOURS";
    content.hero =
      s.showStats && w.peakHours
        ? w.peakHours.winners
            .slice(0, 4)
            .map((h) => `${String(h).padStart(2, "0")}:00`)
            .join(" / ")
        : "A rhythm of its own.";
    content.subtitle =
      s.showStats && w.peakHours
        ? `${number(w.peakHours.value)} messages per peak local hour${w.peakHours.winners.length > 4 ? ` · ${w.peakHours.winners.length - 4} more tied` : ""}`
        : "Peak hours stay private.";
    content.note = "Local export hours. No timezone inferred.";
    content.symbol = "✺";
    content.available = !!w.peakHours;
  }
  if (s.template === "wrapped") {
    const slide = buildSlides(r, {}, "all").find(
      (slide) => slide.id === s.highlightId,
    );
    content.available = !!slide;
    if (slide) {
      content.title = slide.title;
      content.hero = s.showStats ? slide.hero : "Your conversation era.";
      content.subtitle = s.showStats
        ? slide.subtitle
        : "Some moments stay between you.";
      content.note = slide.note;
      content.symbol = slide.symbol ?? "✳";
      if (slide.id === "busiest" && !s.showDates) {
        content.hero = "A very busy day.";
        content.subtitle = s.showStats
          ? `${number(w.busiestDays?.value ?? 0)} messages on each busiest date.`
          : "Dates and statistics stay private.";
        content.note = "Busiest local dates hidden.";
      }
      if (slide.kind === "words" && !s.includeWords) {
        content.hero = "Words stay private.";
        content.subtitle =
          "Deliberately include words to reveal this highlight.";
        content.available = false;
      }
      // Participant identifiers are resolved only after explicit visibility choices.
      if (slide.kind === "award") {
        const a = w.awards.find((a) => a.id === slide.awardId)!;
        content.hero = a.title;
        content.subtitle = s.showStats ? awardValue(a) : "A measured moment.";
        content.names = s.showNames ? a.recipients.slice(0, 4).map(name) : [];
        content.note = `${a.recipients.length > 4 && s.showNames ? `+ ${number(a.recipients.length - 4)} more tied recipients. ` : ""}${a.explanation}`;
      }
      if (slide.kind === "contributions") {
        content.subtitle = "Every voice counts.";
        content.bars = s.showStats
          ? w.contributions.slice(0, 6).map((p) => ({
              label: s.showNames ? name(p.participantId) : "",
              value: p.messages,
            }))
          : [];
        content.note =
          w.contributions.length > 6
            ? "First six labels in stable report order. Only this observed export."
            : "Only this observed export.";
      }
      if (slide.kind === "timeline" && s.showStats)
        content.bars = coalesceBars(
          r.temporal.daily.map((d) => ({
            label: s.showDates ? d.date : "Observed period",
            value: d.count,
          })),
        );
      // Freeform subtitles/notes can contain counts even when stats are hidden.
      if (!s.showStats) {
        content.note = "Statistics hidden. Only this observed export.";
        if (slide.kind === "words" && s.includeWords) content.hero = slide.hero;
      }
    }
  }
  if (!s.showStats) {
    content.bars = [];
    content.note = "Statistics hidden. Only this observed export.";
  }
  // Dates are attached only here; renderer never sees source timestamps otherwise.
  if (s.showDates && w.timeline.first && w.timeline.last)
    content.footer = `${w.timeline.first} — ${w.timeline.last} · local dates`;
  return content;
}
export function coalesceBars(
  items: readonly { label: string; value: number }[],
  limit = 24,
) {
  const size = Math.max(1, Math.ceil(items.length / limit)),
    out: { label: string; value: number }[] = [];
  for (let i = 0; i < items.length; i += size) {
    const group = items.slice(i, i + size);
    out.push({
      label:
        group.length === 1
          ? group[0].label
          : `${group[0].label} – ${group[group.length - 1].label}`,
      value: group.reduce((n, v) => n + v.value, 0),
    });
  }
  return out;
}
export const observedDuration = (r: AnalyticsReport) =>
  r.overview.observedDurationMs.status === "available"
    ? duration(r.overview.observedDurationMs.value)
    : "Exact duration unavailable";
