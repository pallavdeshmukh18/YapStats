import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import {
  AudioLines,
  BarChart3,
  Check,
  Fingerprint,
  Heart,
  LockKeyhole,
  MessageCircle,
  Plus,
  Sparkles,
  Trophy,
  Upload,
  WandSparkles,
} from "lucide-react";
import { Brand, Badge, PrivacyNote } from "../components/ui";
import { ExportGuide } from "../components/ExportGuide";
import { useAppStore } from "../app/store";
const week = [24, 42, 30, 69, 47, 94, 56];
export function Landing() {
  const [preview, setPreview] = useState<"activity" | "awards">("activity");
  const navigate = useNavigate(),
    demo = useAppStore((s) => s.demo);
  const tryDemo = () => {
    demo();
    navigate("/import");
  };
  return (
    <div className="landing">
      <header className="site-nav container">
        <Brand />
        <nav aria-label="Main navigation">
          <a href="#inside">What’s inside</a>
          <a href="#how-it-works">How it works</a>
          <a href="#privacy">Privacy first</a>
        </nav>
        <Link className="button secondary nav-cta" to="/import">
          Let’s yap
        </Link>
      </header>
      <main id="main">
        <section className="hero container">
          <motion.div
            className="hero-copy"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Badge>
              <LockKeyhole size={13} /> PRIVATE BY DESIGN. PERSONAL BY NATURE.
            </Badge>
            <h1>
              You yap.
              <br />
              We do
              <br />
              the{" "}
              <span className="lime math">
                math<span className="period">.</span>
                <svg viewBox="0 0 360 20" aria-hidden="true">
                  <path d="M5 12 Q170 -4 350 10 M35 19 Q190 5 325 17" />
                </svg>
              </span>
            </h1>
            <p className="hero-description">
              Turn your WhatsApp chats into a story
              <br className="desktop-break" /> only the numbers could tell.
            </p>
            <div className="hero-actions">
              <Link className="button primary large" to="/import">
                <MessageCircle size={19} /> Analyze my chat
              </Link>
              <button className="text-button" onClick={tryDemo}>
                Take a peek. Try the demo
              </button>
            </div>
            <PrivacyNote />
          </motion.div>
          <motion.div
            className="preview-composition"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
          >
            <div className="preview-orbit" aria-hidden="true" />
            <div className="preview-sticker">
              <Sparkles size={17} /> the group chat has receipts.
            </div>
            <div className="preview-board">
              <div className="preview-top">
                <span className="mini-brand">yapstats.</span>
                <Badge tone="subtle">SYNTHETIC PREVIEW</Badge>
              </div>
              <div className="preview-heading">
                <span className="eyebrow">THE CHAT THAT NEVER SLEEPS</span>
                <h2>
                  “One last message.”
                  <br />
                  <span className="muted">12,408 messages ago.</span>
                </h2>
              </div>
              <div className="preview-metrics">
                <div>
                  <strong>12,408</strong>
                  <span>messages sent</span>
                </div>
                <div>
                  <strong>4</strong>
                  <span>certified yappers</span>
                </div>
                <span className="preview-spark" aria-hidden="true">
                  ✳
                </span>
              </div>
              <div
                className="preview-tabs"
                role="group"
                aria-label="Synthetic preview"
              >
                <button
                  aria-pressed={preview === "activity"}
                  onClick={() => setPreview("activity")}
                >
                  The yap levels
                </button>
                <button
                  aria-pressed={preview === "awards"}
                  onClick={() => setPreview("awards")}
                >
                  The YapAwards
                </button>
              </div>
              {preview === "activity" ? (
                <div
                  className="mini-chart"
                  aria-label="Synthetic weekday activity"
                >
                  <div className="chart-bars">
                    {week.map((value, i) => (
                      <div key={i} className="chart-column">
                        <div
                          className={`chart-bar ${i === 5 ? "peak" : ""}`}
                          style={{ height: `${value}%` }}
                          title={`${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}: ${value} synthetic activity units`}
                        />
                        <span>{["M", "T", "W", "T", "F", "S", "S"][i]}</span>
                      </div>
                    ))}
                  </div>
                  <div className="chart-caption">
                    <span>Saturday carried the conversation.</span>
                    <span className="lime">BIG YAP ENERGY</span>
                  </div>
                </div>
              ) : (
                <div className="preview-award">
                  <Trophy size={44} />
                  <div>
                    <span className="eyebrow">CERTIFIED YAPPER</span>
                    <h3>Aster takes the mic.</h3>
                    <p>Most messages in this fictional chat.</p>
                  </div>
                </div>
              )}
              <div className="preview-bottom">
                <div className="avatar-stack">
                  <span>A</span>
                  <span>B</span>
                  <span>C</span>
                  <span>D</span>
                </div>
                <span>Every chat has its characters.</span>
                <Heart size={16} />
              </div>
            </div>
            <div className="local-sticker">
              <Fingerprint size={29} />
              <div>
                <strong>Your chat. Your device.</strong>
                <span>Zero uploads. Zero awkward explanations.</span>
              </div>
              <Check size={16} />
            </div>
          </motion.div>
        </section>
        <div className="ticker" aria-hidden="true">
          <div>
            BIG YAP ENERGY <span>✳</span> LITTLE DETAILS, BIG REVEALS{" "}
            <span>✳</span> FOR THE LORE <span>✳</span> YOUR CHAT, DECODED{" "}
            <span>✳</span> BIG YAP ENERGY <span>✳</span>
          </div>
        </div>
        <section className="section container" id="inside">
          <div className="section-heading">
            <div>
              <p className="eyebrow lime">THERE’S A LOT IN THAT LITTLE CHAT.</p>
              <h2>
                More than a<br />
                message count.
              </h2>
            </div>
            <p>
              The late-night essays. The emoji phases.
              <br />
              The person keeping the chat alive.
              <br />
              Let the numbers tell their side.
            </p>
          </div>
          <div className="feature-grid">
            {[
              {
                Icon: BarChart3,
                name: "The full picture.",
                label: "Chat analytics",
                body: "When you talk, what you share, and how the conversation flows.",
                color: "lime",
              },
              {
                Icon: Trophy,
                name: "Credit where it’s due.",
                label: "YapAwards",
                body: "Eleven measurable awards. Yes, Double Texter is one of them.",
                color: "purple",
              },
              {
                Icon: AudioLines,
                name: "A chat worth revisiting.",
                label: "YapWrapped",
                body: "A ready-to-explore recap of your shared chat history.",
                color: "pink",
              },
              {
                Icon: WandSparkles,
                name: "A little extra perspective.",
                label: "Optional YapAI",
                body: "Optional insights with explicit consent. Your chat never opts itself in.",
                color: "blue",
              },
            ].map(({ Icon, name, label, body, color }) => (
              <article className="feature" key={label}>
                <div className={`feature-icon ${color}`}>
                  <Icon size={28} />
                </div>
                <p className="eyebrow">{label}</p>
                <h3>{name}</h3>
                <p>{body}</p>
                <span className="feature-status">
                  {label === "Chat analytics"
                    ? "Local overview available"
                    : "Detailed screens coming next"}
                </span>
              </article>
            ))}
          </div>
        </section>
        <section className="how-section" id="how-it-works">
          <div className="container how-grid">
            <div>
              <p className="eyebrow lime">SMALL EFFORT. EXCELLENT LORE.</p>
              <h2>
                Export it.
                <br />
                Drop it.
                <br />
                <span className="muted">Get the picture.</span>
              </h2>
              <p>
                No sign-ups. No connecting your account.
                <br />
                Just a chat export and a little curiosity.
              </p>
              <Link to="/import" className="button primary">
                Analyze my chat
              </Link>
            </div>
            <div className="steps">
              {[
                {
                  Icon: Upload,
                  title: "Bring your conversation.",
                  text: "Export a WhatsApp chat without media. TXT or ZIP, we’ll take it from there.",
                },
                {
                  Icon: LockKeyhole,
                  title: "Let your device do the work.",
                  text: "The math happens right here in your browser. Nothing gets uploaded.",
                },
                {
                  Icon: Sparkles,
                  title: "Meet your chat in numbers.",
                  text: "Explore a real overview. Detailed analytics, awards and recaps have their own space.",
                },
              ].map(({ Icon, title, text }) => (
                <div className="step" key={title}>
                  <span>
                    <Icon size={22} />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="section container export-section" id="export">
          <div>
            <p className="eyebrow lime">YOUR CHAT’S TICKET IN.</p>
            <h2>First, get the export.</h2>
            <p>
              A few taps in WhatsApp. We recommend
              <br />
              exporting without media to keep things light.
            </p>
            <p className="small muted">
              Format support varies. Unsupported exports get
              <br />a clear error, never made-up results.
            </p>
          </div>
          <ExportGuide />
        </section>
        <section className="container privacy-section" id="privacy">
          <div className="privacy-art" aria-hidden="true">
            <div className="privacy-ring">
              <Fingerprint size={100} strokeWidth={1} />
            </div>
            <span className="privacy-art-label">
              <LockKeyhole size={14} /> LOCAL. ALWAYS YOURS.
            </span>
          </div>
          <div>
            <p className="eyebrow lime">YOUR GROUP CHAT IS A SAFE SPACE.</p>
            <h2>
              Let’s keep
              <br />
              it that way.
            </h2>
            <p>
              Your conversations belong to you. Parsing and analytics run on
              your device, with no chat uploads, accounts, or saved history.
            </p>
            <ul className="check-list">
              <li>
                <Check /> No private chat storage or telemetry
              </li>
              <li>
                <Check /> Clear your data whenever you want
              </li>
              <li>
                <Check /> Optional AI needs separate, explicit consent
              </li>
            </ul>
            <p className="small muted">
              Refreshing closes your session. AI sending is not enabled in this
              version.
            </p>
          </div>
        </section>
        <section className="section container faq-section" id="faq">
          <div>
            <p className="eyebrow lime">BEFORE YOU SPILL THE TEXT.</p>
            <h2>
              A few good
              <br />
              questions.
            </h2>
          </div>
          <div className="faq-list">
            {[
              {
                q: "Does my chat leave my device?",
                a: "No. Importing, parsing and deterministic analytics run locally in your browser. No chat is uploaded. Optional AI is a separate, consent-based feature; sending is not enabled in this version.",
              },
              {
                q: "Can I use a group chat?",
                a: "Yes. Personal and group conversations are supported. You can confirm the chat type during import; sender counts alone do not establish whether a chat is a group.",
              },
              {
                q: "What files can I use?",
                a: "Choose a WhatsApp TXT or ZIP export, up to 64 MiB. The current parser supports bracketed numeric dates with 12-hour times including seconds. Other export formats are rejected explicitly.",
              },
              {
                q: "Will this show my entire chat history?",
                a: "Only what is in your export. WhatsApp may limit export history, deleted content is unavailable, and these statistics cannot establish the complete original conversation.",
              },
              {
                q: "What happens if I refresh or leave?",
                a: "Your session is held in memory, with no private data saved to browser storage. Refreshing starts fresh. Use Clear data to release the current source and report immediately.",
              },
              {
                q: "Are awards and AI making judgments about me?",
                a: "Deterministic awards use measurable activity and minimum sample sizes, with ties and insufficient evidence handled explicitly. They do not diagnose personalities or relationships. AI insights are optional and unavailable for sending in this phase.",
              },
            ].map(({ q, a }) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={19} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="closing container">
          <span className="closing-star" aria-hidden="true">
            ✳
          </span>
          <p className="eyebrow">THE GROUP CHAT HAS ENTERED THE SPREADSHEET.</p>
          <h2>
            Less guessing.
            <br />
            <span className="lime">More yapstats.</span>
          </h2>
          <Link className="button primary large" to="/import">
            Analyze my chat
          </Link>
          <PrivacyNote />
        </section>
      </main>
      <footer className="container site-footer">
        <Brand />
        <p>Made for the conversations that make us.</p>
        <div>
          <a href="#privacy">Privacy</a>
          <a href="#export">Export guide</a>
          <a href="#faq">FAQ</a>
        </div>
        <span className="small muted">
          Not affiliated with WhatsApp or Meta.
        </span>
      </footer>
    </div>
  );
}
