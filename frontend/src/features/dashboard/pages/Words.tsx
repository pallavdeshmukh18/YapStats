import { Link } from "react-router";
import { useMemo, useState } from "react";
import { Button } from "../../../components/ui";
import { useAppStore } from "../../../app/store";
import { useAliases, useReport } from "../hooks";
import {
  frequencyPoints,
  metric,
  number,
  labelFor,
  participantColor,
  participantIndex,
} from "../presentation";
import { Plot } from "../components/Charts";
import {
  Empty,
  Note,
  PageHeading,
  Panel,
  Ranking,
  ReferenceRecord,
  ScopeSelect,
  Stats,
} from "../components/Shared";
export default function Words() {
  const r = useReport(),
    aliases = useAliases(),
    [scope, setScope] = useState("all"),
    [ranking, setRanking] = useState<
      "wordFrequency" | "bigrams" | "trigrams" | "expressions"
    >("wordFrequency"),
    [view, setView] = useState<"ranked" | "cloud">("ranked"),
    [stopwords, setStopwords] = useState<string | null>(null);
  const recompute = useAppStore((s) => s.recompute),
    busy = useAppStore((s) => s.recomputing),
    source = useAppStore((s) => s.source);
  const scopeSeries = useMemo(
    () => [
      {
        key: "count",
        label:
          scope === "all" ? "emoji occurrences" : labelFor(r, aliases, scope),
        color:
          scope === "all"
            ? "#C4F82A"
            : participantColor(participantIndex(r, scope)),
      },
    ],
    [r, aliases, scope],
  );
  const p = r.participants.find((p) => p.participantId === scope),
    text = p?.text ?? r.text,
    emoji = p?.emoji ?? r.emoji,
    data = text[ranking];
  const emojiTrend = useMemo(() => frequencyPoints(emoji.daily), [emoji]);
  const draft = stopwords ?? r.options.stopwords.join(", "),
    words = draft
      .split(/[,\n]+/u)
      .map((s) => s.trim())
      .filter(Boolean),
    tooMany = words.length > 200 || words.some((w) => w.length > 80);
  return (
    <>
      <div className="celebrate-entry">
        <Link className="button secondary" to="/app/awards">
          Explore YapAwards
        </Link>
        <Link className="button secondary" to="/app/wrapped">
          Play YapWrapped
        </Link>
        <Link className="button secondary" to="/app/cards?template=word">
          Create a share card
        </Link>
      </div>
      <PageHeading
        eyebrow="THE DICTIONARY OF THIS CONVERSATION."
        title="Your words. Your little rituals."
        description="Unicode-aware words, expressions and complete emoji graphemes from available text. No language or personality guesses."
      >
        <ScopeSelect
          report={r}
          aliases={aliases}
          value={scope}
          onChange={setScope}
        />
      </PageHeading>
      <Stats
        items={[
          { label: "Lexical words", value: number(text.words) },
          { label: "Vocabulary", value: number(text.vocabularySize) },
          {
            label: "Avg. words / text message",
            value: metric(text.averageWords),
          },
          {
            label: "Avg. graphemes / text message",
            value: metric(text.averageCharacters),
          },
        ]}
      />
      <div className="analytics-two">
        <Panel
          title="On repeat."
          description="Stopwords affect rankings and ngrams; word totals and vocabulary retain their contract definitions."
        >
          <div className="analytics-toolbar">
            <label className="inline-select">
              Ranking
              <select
                value={ranking}
                onChange={(e) => setRanking(e.target.value as typeof ranking)}
              >
                <option value="wordFrequency">Words</option>
                <option value="bigrams">Bigrams</option>
                <option value="trigrams">Trigrams</option>
                <option value="expressions">Repeated expressions</option>
              </select>
            </label>
            <div className="segmented" role="group" aria-label="Word display">
              <button
                aria-pressed={view === "ranked"}
                onClick={() => setView("ranked")}
              >
                Ranked
              </button>
              <button
                aria-pressed={view === "cloud"}
                onClick={() => setView("cloud")}
              >
                Word cloud
              </button>
            </div>
          </div>
          {view === "cloud" ? (
            data.length ? (
              <>
                <div
                  className="word-cloud"
                  aria-label="Word cloud; a ranked alternative follows"
                >
                  {data.slice(0, 35).map((word, i) => (
                    <span
                      key={word.value}
                      dir="auto"
                      style={{
                        fontSize: `${0.9 + Math.sqrt(word.count / (data[0]?.count || 1)) * 1.7}rem`,
                        color: ["#C4F82A", "#A78BFA", "#F5F5F5", "#38BDF8"][
                          i % 4
                        ],
                      }}
                      title={`${word.value}: ${word.count} occurrences`}
                    >
                      {word.value}
                    </span>
                  ))}
                </div>
                <details>
                  <summary>Readable ranked alternative</summary>
                  <Ranking key={ranking} data={data} />
                </details>
              </>
            ) : (
              <Empty />
            )
          ) : (
            <Ranking key={ranking} data={data} />
          )}
        </Panel>
        <Panel title="A few textual records.">
          <Stats
            items={[
              {
                label: "Available-text messages",
                value: number(text.messages),
              },
              { label: "Grapheme characters", value: number(text.characters) },
              { label: "Question marks", value: number(text.questionMarks) },
              {
                label: "Exclamation marks",
                value: number(text.exclamationMarks),
              },
            ]}
          />
          <ReferenceRecord
            label="Longest available text"
            value={
              text.longestMessages
                ? `${number(text.longestMessages.value)} graphemes`
                : "Unavailable"
            }
            ties={text.longestMessages?.ties}
          />
          <Note>
            Captions can contribute text. Deleted/empty content, structural
            placeholders, URLs and complete emoji are excluded from lexical
            words. URL/emoji-only messages can still be text-bearing for length
            averages.
          </Note>
          <Note>
            Unspaced CJK/Thai segmentation and language detection are not
            claimed. Hinglish stopwords are an explicit choice below.
          </Note>
        </Panel>
      </div>
      <Panel
        title="Tune out a few familiar words."
        description="This control recalculates locally from the retained source in the existing worker. It is not a cosmetic filter on the visible top words."
      >
        <form
          className="stopword-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!tooMany) void recompute({ stopwords: words });
          }}
        >
          <label className="field">
            Custom stopwords
            <textarea
              rows={3}
              value={draft}
              placeholder="e.g. yaar, hai, the"
              onChange={(e) => setStopwords(e.target.value)}
              maxLength={16000}
              disabled={busy}
            />
          </label>
          <div className="button-row">
            <Button type="submit" disabled={busy || tooMany || !source}>
              {busy ? "Recalculating locally…" : "Apply stopwords locally"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={busy || !source}
              onClick={() => {
                setStopwords("");
                void recompute({ stopwords: [] });
              }}
            >
              Clear stopwords & recalculate
            </Button>
          </div>
          {tooMany && (
            <p role="alert">
              Use at most 200 entries, each up to 80 characters.
            </p>
          )}
          {!source && (
            <Note>
              The source is no longer available in memory. Import again to
              recalculate.
            </Note>
          )}
          <p className="small muted">
            Currently applied:{" "}
            {r.options.stopwords.length
              ? `${number(r.options.stopwords.length)} explicit entries`
              : "none"}
            . Totals retain all lexical tokens; rankings and ngrams exclude
            chosen stopwords. No automatic language detection.
          </p>
        </form>
      </Panel>
      <div className="analytics-two">
        <Panel
          title="The emoji vocabulary."
          description="Skin tones, flags, variation selectors and ZWJ families remain complete and distinct."
        >
          <Stats
            items={[
              { label: "Emoji occurrences", value: number(emoji.occurrences) },
              { label: "Unique forms", value: number(emoji.unique) },
              { label: "Messages with emoji", value: number(emoji.messages) },
            ]}
          />
          <Ranking data={emoji.ranking} unit="emoji occurrences" />
        </Panel>
        <Panel
          title="A mood, over time."
          description="Daily counts of emoji grapheme occurrences, not messages or inferred sentiment."
        >
          <Plot
            data={emojiTrend}
            title="Daily emoji occurrences"
            series={scopeSeries}
            unit="emoji occurrences"
          />
        </Panel>
      </div>
    </>
  );
}
