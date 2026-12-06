import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useAppStore } from "../../../app/store";
import { useAliases, useReport } from "../../dashboard/hooks";
import { PageHeading } from "../../dashboard/components/Shared";
import { TEMPLATES, THEMES, cardContent, defaultSettings } from "../cards";
import type { CardSettings } from "../cards";
import { buildSlides, displayName } from "../model";
const labels = {
  recap: "Conversation recap",
  contribution: "Participant contribution",
  award: "Individual award",
  emoji: "Top emoji",
  word: "Top word",
  streak: "Messaging streak",
  peak: "Peak activity",
  wrapped: "Wrapped highlight",
};
export default function Cards() {
  const r = useReport(),
    aliases = useAliases(),
    rename = useAppStore((s) => s.rename),
    [params] = useSearchParams(),
    [settings, setSettings] = useState<CardSettings>(() => {
      const s = defaultSettings(r),
        t = params.get("template");
      if (TEMPLATES.includes(t as CardSettings["template"]))
        s.template = t as CardSettings["template"];
      s.awardId = params.get("award") ?? s.awardId;
      s.participantId = params.get("participant") ?? s.participantId;
      s.highlightId = params.get("highlight") ?? s.highlightId;
      return s;
    }),
    [preview, setPreview] = useState<{
      url: string;
      blob: Blob;
      key: string;
    } | null>(null),
    [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [exporting, setExporting] = useState(false);
  const content = useMemo(
      () => cardContent(r, settings, aliases),
      [r, settings, aliases],
    ),
    key = JSON.stringify({ content, settings }),
    slides = useMemo(() => buildSlides(r), [r]),
    update = <K extends keyof CardSettings>(k: K, value: CardSettings[K]) => {
      setSettings((s) => ({ ...s, [k]: value }));
      setStatus("");
    };
  useEffect(() => {
    let active = true,
      url: string | undefined;
    if (!content.available) return;
    void import("../export")
      .then((m) => m.renderCard(content, settings))
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setPreview({ url, blob, key });
        setError("");
      })
      .catch(() => {
        if (active)
          setError(
            "The card could not be rendered. Try a different template or use a browser with Canvas and local font support.",
          );
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [content, settings, key]);
  const ready = content.available && preview?.key === key && !error;
  async function output(share: boolean) {
    if (!ready || !preview) return;
    setExporting(true);
    try {
      const m = await import("../export");
      if (share) {
        const result = await m.shareCard(preview.blob);
        setStatus(
          result === "shared"
            ? "Card shared."
            : result === "cancelled"
              ? "Sharing cancelled. Your preview is still here."
              : "Native file sharing unavailable. PNG downloaded instead.",
        );
      } else {
        m.downloadCard(preview.blob);
        setStatus("PNG downloaded.");
      }
    } catch {
      setStatus(
        "Export did not finish. Your preview is still here; try downloading again.",
      );
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="SOME NUMBERS DESERVE A SCREENSHOT."
        title="Your chat. Your card. Your call."
        description="Create a PNG on this device. Review exactly what it shows before downloading or opening your device’s share sheet."
      />
      <div className="card-editor">
        <section className="card-controls" aria-label="Card customization">
          <label className="field">
            Card template
            <select
              value={settings.template}
              onChange={(e) =>
                update("template", e.target.value as CardSettings["template"])
              }
            >
              {TEMPLATES.map((t) => (
                <option key={t} value={t}>
                  {labels[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Export format
            <select
              value={settings.ratio}
              onChange={(e) =>
                update("ratio", e.target.value as CardSettings["ratio"])
              }
            >
              <option value="story">Instagram Story · 1080 × 1920</option>
              <option value="square">Square · 1080 × 1080</option>
            </select>
          </label>
          <fieldset className="card-themes">
            <legend>Branded colour theme</legend>
            {Object.entries(THEMES).map(([name, t]) => (
              <button
                type="button"
                key={name}
                aria-label={`${name} theme`}
                aria-pressed={settings.theme === name}
                style={{ background: t.bg, color: t.fg }}
                onClick={() => update("theme", name as CardSettings["theme"])}
              >
                {name}
              </button>
            ))}
          </fieldset>
          {settings.template === "award" && (
            <label className="field">
              Award
              <select
                value={settings.awardId}
                onChange={(e) => update("awardId", e.target.value)}
              >
                {!r.awards.length && (
                  <option value="">No eligible awards</option>
                )}
                {r.awards.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(settings.template === "contribution" || settings.useAliases) && (
            <label className="field">
              Participant
              <select
                value={settings.participantId}
                onChange={(e) => update("participantId", e.target.value)}
              >
                {!r.participants.length && (
                  <option value="">No participants</option>
                )}
                {r.participants.map((p) => (
                  <option key={p.participantId} value={p.participantId}>
                    {displayName(r, aliases, p.participantId)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {settings.template === "wrapped" && (
            <label className="field">
              Wrapped highlight
              <select
                value={settings.highlightId}
                onChange={(e) => update("highlightId", e.target.value)}
              >
                {slides.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <fieldset className="card-privacy">
            <legend>What appears on your card</legend>
            <label>
              <input
                type="checkbox"
                checked={settings.showNames}
                onChange={(e) => update("showNames", e.target.checked)}
              />{" "}
              Show participant labels
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.useAliases}
                onChange={(e) => update("useAliases", e.target.checked)}
              />{" "}
              Use my aliases instead of anonymous labels
            </label>
            {settings.useAliases && settings.participantId && (
              <label className="field">
                Alias for selected participant
                <input
                  maxLength={60}
                  value={aliases[settings.participantId] ?? ""}
                  placeholder="Participant alias"
                  onChange={(e) =>
                    rename(settings.participantId, e.target.value)
                  }
                />
              </label>
            )}
            <label>
              <input
                type="checkbox"
                checked={settings.showDates}
                onChange={(e) => update("showDates", e.target.checked)}
              />{" "}
              Include observed local date range
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.showStats}
                onChange={(e) => update("showStats", e.target.checked)}
              />{" "}
              Include numerical statistics and activity patterns
            </label>
            <label className="sensitive-opt-in">
              <input
                type="checkbox"
                checked={settings.includeWords}
                onChange={(e) => update("includeWords", e.target.checked)}
              />{" "}
              Deliberately include top words or phrases
            </label>
            <p>
              Words can reveal private topics or names. They are excluded by
              default. Raw messages, excerpts, URLs and domains are never
              included.
            </p>
          </fieldset>
        </section>
        <section
          className="card-preview-panel"
          aria-label="Explicit card preview"
        >
          <p className="eyebrow">YOUR EXACT PNG PREVIEW</p>
          <div
            className={`card-preview ${settings.ratio === "square" ? "square" : ""}`}
            aria-busy={content.available && !ready}
          >
            {!content.available ? (
              <div className="card-preview-empty">
                <h2>
                  {settings.template === "word" ||
                  (settings.template === "wrapped" &&
                    settings.highlightId === "words")
                    ? "Words stay private."
                    : "This highlight is unavailable."}
                </h2>
                <p>
                  {settings.template === "word" ||
                  settings.highlightId === "words"
                    ? "Enable deliberate word inclusion to preview and export this card."
                    : "Choose a highlight with enough observed evidence."}
                </p>
              </div>
            ) : error ? (
              <p role="alert">{error}</p>
            ) : ready ? (
              <img
                src={preview!.url}
                width={1080}
                height={settings.ratio === "story" ? 1920 : 1080}
                alt={`${labels[settings.template]} PNG preview. ${content.title}. ${content.hero}. ${content.names.join(", ")}. ${content.subtitle}. ${content.note}. ${content.footer}`}
              />
            ) : (
              <p role="status">Rendering your local PNG…</p>
            )}
          </div>
          <p className="card-preview-meta">
            1080 × {settings.ratio === "story" ? "1920" : "1080"} pixels · PNG ·
            generated locally
          </p>
          <div className="button-row">
            <button
              className="button primary"
              disabled={!ready || exporting}
              onClick={() => void output(false)}
            >
              Download PNG
            </button>
            <button
              className="button secondary"
              disabled={!ready || exporting}
              onClick={() => void output(true)}
            >
              Share card
            </button>
          </div>
          <p role="status">{status}</p>
          <p className="session-note">
            The preview above is the generated file. Sharing opens your device’s
            share sheet if file sharing is supported; otherwise it downloads the
            PNG. Nothing is uploaded automatically.
          </p>
        </section>
      </div>
    </>
  );
}
