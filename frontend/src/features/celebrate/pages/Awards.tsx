import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { motion } from "motion/react";
import { useAliases, useReport } from "../../dashboard/hooks";
import { PageHeading, ScopeSelect } from "../../dashboard/components/Shared";
import {
  AWARD_DESIGNS,
  AWARD_IDS,
  awardValue,
  displayName,
  eligibility,
} from "../model";
import { Artwork } from "../Artwork";
export default function Awards() {
  const r = useReport(),
    aliases = useAliases(),
    [params] = useSearchParams(),
    [scope, setScope] = useState(params.get("participant") ?? "all"),
    [page, setPage] = useState<Record<string, number>>({});
  const awards = useMemo(() => new Map(r.awards.map((a) => [a.id, a])), [r]);
  return (
    <>
      <PageHeading
        eyebrow="THE CHAT HAS SPOKEN."
        title="A little too good at this."
        description="Eleven measured titles. Zero personality diagnoses. All exact ties share the spotlight."
      >
        <ScopeSelect
          report={r}
          aliases={aliases}
          value={scope}
          onChange={setScope}
        />
      </PageHeading>
      <div className="celebrate-launch">
        <div>
          <p className="eyebrow">KEEP THE RECEIPTS. SHARE THE NUMBERS.</p>
          <h2>Award-worthy. Story-ready.</h2>
          <p>Make a local card or let your export have its recap moment.</p>
        </div>
        <div className="button-row">
          <Link className="button primary" to="/app/wrapped">
            Open YapWrapped
          </Link>
          <Link className="button secondary" to="/app/cards?template=award">
            Make an award card
          </Link>
        </div>
      </div>
      <div className="awards-grid">
        {AWARD_IDS.map((id, i) => {
          const a = awards.get(id),
            design = AWARD_DESIGNS[id],
            disabled = r.options.awards.disabled.includes(id),
            selected =
              scope === "all" ||
              !!a?.recipients.includes(scope as (typeof a.recipients)[number]),
            n = page[id] ?? 0,
            recipients =
              scope === "all"
                ? (a?.recipients.slice(n * 8, n * 8 + 8) ?? [])
                : (a?.recipients.filter((p) => p === scope) ?? []);
          return (
            <motion.article
              key={id}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.28, delay: (i % 3) * 0.04 }}
              className={`award-card theme-${design.theme} ${!a || !selected ? "award-unavailable" : ""}`}
            >
              <span className="award-kicker">
                {disabled
                  ? "DISABLED IN ANALYSIS"
                  : !a
                    ? "EVIDENCE FIRST"
                    : !selected
                      ? "AWARDED ELSEWHERE"
                      : "THE OFFICIAL"}
              </span>
              <h2>{design.title}</h2>
              <Artwork symbol={design.icon} />
              {a && selected ? (
                <>
                  <div
                    className="award-recipients"
                    aria-label={`${design.title} recipients`}
                  >
                    {recipients.map((p) => (
                      <strong key={p}>{displayName(r, aliases, p)}</strong>
                    ))}
                  </div>
                  {scope === "all" && a.recipients.length > 8 && (
                    <div className="pagination">
                      <button
                        disabled={!n}
                        onClick={() => setPage({ ...page, [id]: n - 1 })}
                      >
                        Previous recipients
                      </button>
                      <span>
                        {n + 1} / {Math.ceil(a.recipients.length / 8)}
                      </span>
                      <button
                        disabled={(n + 1) * 8 >= a.recipients.length}
                        onClick={() => setPage({ ...page, [id]: n + 1 })}
                      >
                        Next recipients
                      </button>
                    </div>
                  )}
                  <p className="award-stat">{awardValue(a)}</p>
                  {a.recipients.length > 1 && (
                    <p>
                      Shared by {a.recipients.length} tied recipients. No
                      tie-breaker.
                    </p>
                  )}
                  <p className="award-quip">{design.quip}</p>
                  <details>
                    <summary>Why this award?</summary>
                    <p>{a.explanation}</p>
                    <p>{a.eligibility}</p>
                  </details>
                  <Link
                    className="button award-share"
                    to={`/app/cards?template=award&award=${id}`}
                  >
                    Preview share card
                  </Link>
                </>
              ) : (
                <>
                  <h3>
                    {disabled
                      ? "Not enabled."
                      : a
                        ? "Not in this collection."
                        : "Not enough eligible evidence."}
                  </h3>
                  <p>
                    {a
                      ? "Choose everyone to see the recipients."
                      : eligibility(id, r.options)}
                  </p>
                  <p>No winner is invented.</p>
                </>
              )}
            </motion.article>
          );
        })}
      </div>
      <p className="session-note">
        Rapid Responder compares exact incoming conversational turn gaps, not
        confirmed replies or read time. All awards describe this export only.
      </p>
    </>
  );
}
