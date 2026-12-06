import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { AnalyticsReport } from "../analytics/types";
import type { StorySlide } from "./model";
import { Artwork } from "./Artwork";
import { coalesceBars } from "./cards";
import {
  participantColor,
  participantIndex,
  number,
} from "../dashboard/presentation";
export default function StoryPlayer({
  slides,
  report,
  onExit,
}: {
  slides: readonly StorySlide[];
  report: AnalyticsReport;
  onExit: () => void;
}) {
  const [index, setIndex] = useState(0),
    [auto, setAuto] = useState(false),
    [paused, setPaused] = useState(false),
    [hidden, setHidden] = useState(document.hidden),
    [sharing, setSharing] = useState(false),
    [focusWithin, setFocusWithin] = useState(false),
    reduced = useReducedMotion(),
    root = useRef<HTMLDivElement>(null),
    touch = useRef<{ x: number; y: number } | null>(null),
    slide = slides[index],
    last = index === slides.length - 1;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    if (!auto || paused || hidden || sharing || focusWithin || last) return;
    const timer = setTimeout(
      () => setIndex((i) => Math.min(i + 1, slides.length - 1)),
      8000,
    );
    return () => clearTimeout(timer);
  }, [auto, paused, hidden, sharing, focusWithin, last, index, slides.length]);
  const move = (delta: number) => {
    setIndex((i) => Math.max(0, Math.min(slides.length - 1, i + delta)));
    setSharing(false);
  };
  const bars = useMemo(
    () =>
      slide.items
        ? coalesceBars(
            slide.items.map((item) => ({
              label: item.label,
              value: item.value,
            })),
            slide.kind === "timeline" ? 24 : 6,
          )
        : [],
    [slide],
  );
  return (
    <div
      className="story-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="YapWrapped story"
      tabIndex={-1}
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          if (sharing) setSharing(false);
          else onExit();
        }
        if (
          e.target instanceof HTMLElement &&
          ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)
        )
          return;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
        if (e.key === " " && e.target === root.current) {
          e.preventDefault();
          setPaused((p) => !p);
        }
        if (e.key === "Tab") {
          const buttons = root.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled), a[href], input, select",
          );
          if (!buttons?.length) return;
          const first = buttons[0],
            end = buttons[buttons.length - 1];
          if (
            e.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === root.current)
          ) {
            e.preventDefault();
            end.focus();
          } else if (!e.shiftKey && document.activeElement === end) {
            e.preventDefault();
            first.focus();
          }
        }
      }}
    >
      <div className="story-toolbar">
        <Link className="story-brand" to="/app/wrapped" onClick={onExit}>
          yapwrapped.
        </Link>
        <span aria-live="polite">
          {index + 1} / {slides.length}
        </span>
        <button onClick={onExit}>Exit recap</button>
      </div>
      <div className="story-progress" aria-label="Story progress">
        {slides.map((s, i) => (
          <button
            key={s.id}
            title={s.title}
            aria-label={`Go to slide ${i + 1}: ${s.title}`}
            aria-current={i === index ? "step" : undefined}
            className={i <= index ? "complete" : ""}
            onClick={() => {
              setIndex(i);
              setSharing(false);
            }}
          />
        ))}
      </div>
      <div
        className="story-stage"
        onPointerDown={(e) => {
          if (e.pointerType === "touch")
            touch.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (!touch.current) return;
          const dx = e.clientX - touch.current.x,
            dy = e.clientY - touch.current.y;
          touch.current = null;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy))
            move(dx < 0 ? 1 : -1);
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={slide.id}
            className={`story-slide story-${slide.kind} theme-${slide.theme}`}
            initial={
              reduced ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0, y: -12 }}
            transition={{ duration: reduced ? 0 : 0.28 }}
            aria-label={`Slide ${index + 1}`}
          >
            <p className="eyebrow">{slide.title}</p>
            <h2>{slide.hero}</h2>
            {slide.symbol && <Artwork symbol={slide.symbol} />}
            <p className="story-subtitle">{slide.subtitle}</p>
            {bars.length > 0 && slide.kind === "timeline" ? (
              <div
                className="story-bars"
                role="img"
                aria-label={`Activity bars; ${number(bars.reduce((n, b) => n + b.value, 0))} eligible messages in ${bars.length} displayed periods`}
              >
                {bars.map((b, i) => (
                  <span
                    key={i}
                    title={`${b.label}: ${b.value}`}
                    style={{
                      height: `${Math.max(1, (b.value / Math.max(...bars.map((b) => b.value), 1)) * 100)}%`,
                    }}
                  />
                ))}
              </div>
            ) : (
              slide.items && (
                <ul className="story-list">
                  {slide.items.slice(0, 6).map((item, i) => (
                    <li key={i}>
                      <span>
                        {item.participantId && (
                          <i
                            style={{
                              background: participantColor(
                                participantIndex(report, item.participantId),
                              ),
                            }}
                          />
                        )}
                        {item.label}
                      </span>
                      <strong>{number(item.value)}</strong>
                    </li>
                  ))}
                </ul>
              )
            )}
            <p className="story-note">{slide.note}</p>
            {last && (
              <button
                className="button dark-button"
                onClick={() => {
                  setIndex(0);
                  setAuto(false);
                  setPaused(false);
                }}
              >
                Replay recap
              </button>
            )}
          </motion.section>
        </AnimatePresence>
      </div>
      <div
        className="story-controls"
        onFocusCapture={() => setFocusWithin(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocusWithin(false);
        }}
      >
        <button disabled={index === 0} onClick={() => move(-1)}>
          Previous
        </button>
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked);
              setPaused(false);
            }}
          />{" "}
          Auto-advance · 8s
        </label>
        <button onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
          {paused ? "Play" : "Pause"}
        </button>
        <button onClick={() => setSharing((s) => !s)} aria-expanded={sharing}>
          Share slide
        </button>
        <button disabled={last} onClick={() => move(1)}>
          Next
        </button>
      </div>
      {auto && (
        <p className="story-auto-note" role="status">
          {paused || hidden || sharing || focusWithin
            ? "Auto-advance paused."
            : last
              ? "Recap complete."
              : "Auto-advance on."}{" "}
          Keyboard focus in controls pauses the timer.
        </p>
      )}
      {sharing && (
        <div className="story-share">
          <p>
            Preview and choose what leaves this device. Words stay hidden until
            you include them.
          </p>
          <Link
            className="button primary"
            to={`/app/cards?template=wrapped&highlight=${slide.id}`}
          >
            Customize this slide’s card
          </Link>
          <button
            className="button secondary"
            onClick={() => setSharing(false)}
          >
            Keep watching
          </button>
        </div>
      )}
    </div>
  );
}
