import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router";
import { useAliases, useReport } from "../../dashboard/hooks";
import { PageHeading, ScopeSelect } from "../../dashboard/components/Shared";
import { buildSlides } from "../model";
import { Artwork } from "../Artwork";
const StoryPlayer = lazy(() => import("../StoryPlayer"));
export default function Wrapped() {
  const r = useReport(),
    aliases = useAliases(),
    [playing, setPlaying] = useState(false),
    [participant, setParticipant] = useState("all"),
    slides = useMemo(
      () => buildSlides(r, aliases, participant),
      [r, aliases, participant],
    );
  return (
    <>
      <PageHeading
        eyebrow="YOUR EXPORT. ITS MAIN CHARACTER MOMENT."
        title="All that yap. One recap."
        description="A story made from your observed export. Nothing sent away. Nothing made up."
      />
      <section className="wrapped-launch theme-lime">
        <div>
          <span className="eyebrow">YAPWRAPPED · ON YOUR DEVICE</span>
          <h2>
            This chat
            <br />
            had an era.
          </h2>
          <p>Meet its words, its rhythms, its usual suspects.</p>
          <div className="button-row">
            <button
              className="button dark-button"
              onClick={() => setPlaying(true)}
            >
              Play your recap
            </button>
            <Link className="button award-share" to="/app/cards">
              Make a recap card
            </Link>
          </div>
        </div>
        <Artwork symbol="✳" />
      </section>
      <div className="wrapped-options">
        <ScopeSelect
          report={r}
          aliases={aliases}
          value={participant}
          onChange={setParticipant}
        />
        <p>
          {slides.length} available slides. Participant selection focuses the
          personalized award section; conversation-wide highlights keep their
          original scope.
        </p>
        <p>
          Auto-advance is off by default. Use arrow keys, swipe, or the
          on-screen controls. Reduced motion follows your device preference.
        </p>
      </div>
      {playing && (
        <Suspense fallback={<p role="status">Opening your local story…</p>}>
          <StoryPlayer
            key={slides.map((slide) => slide.id).join("|")}
            slides={slides}
            report={r}
            onExit={() => {
              setPlaying(false);
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLButtonElement>(".wrapped-launch button")
                  ?.focus(),
              );
            }}
          />
        </Suspense>
      )}
    </>
  );
}
