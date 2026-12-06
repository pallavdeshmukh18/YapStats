import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router";
import {
  Activity,
  AudioLines,
  ChevronRight,
  FilePlus2,
  Hash,
  Image,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  MessageCircle,
  PanelLeftClose,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Brand, Badge, Button, Card, Dialog } from "../components/ui";
import { useAppStore } from "../app/store";

const routes = [
  { path: "dashboard", label: "Overview", Icon: LayoutDashboard },
  { path: "participants", label: "Participants", Icon: Users },
  { path: "activity", label: "Activity", Icon: Activity },
  { path: "words", label: "Words & Emojis", Icon: Hash },
  { path: "media", label: "Media & Links", Icon: Image },
  { path: "dynamics", label: "Conversation Dynamics", Icon: MessageCircle },
  { path: "awards", label: "YapAwards", Icon: Trophy },
  { path: "wrapped", label: "YapWrapped", Icon: AudioLines },
  { path: "cards", label: "YapCards", Icon: Image },
  { path: "ai", label: "YapAI", Icon: Sparkles },
];
const formatNumber = (value: number) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value);

export function RequireReport() {
  const report = useAppStore((s) => s.report);
  return report ? (
    <Outlet />
  ) : (
    <Navigate to="/import" replace state={{ expired: true }} />
  );
}
export function Workspace() {
  const report = useAppStore((s) => s.report)!,
    source = useAppStore((s) => s.source),
    busy = useAppStore((s) => s.recomputing),
    error = useAppStore((s) => s.recomputeError),
    cancelRecompute = useAppStore((s) => s.cancelRecompute),
    reset = useAppStore((s) => s.reset),
    setRoute = useAppStore((s) => s.navigate);
  const location = useLocation(),
    navigate = useNavigate(),
    [menu, setMenu] = useState(false),
    [clear, setClear] = useState(false);
  const current =
    routes.find((r) => location.pathname.endsWith(r.path)) ?? routes[0];
  useEffect(() => {
    setRoute(location.pathname);
    document.title = `${current.label} — yapstats.`;
    document.getElementById("route-heading")?.focus();
  }, [location.pathname, current.label, setRoute]);
  const navigation = (
    <>
      <Brand />
      <div className="workspace-label">
        <span className="eyebrow">YOUR CONVERSATION</span>
        <strong>
          {source?.demo ? "The fictional group chat" : "Your imported chat"}
        </strong>
        <Badge tone={source?.demo ? "purple" : ""}>
          {source?.demo ? "SYNTHETIC DEMO" : "LOCAL SESSION"}
        </Badge>
      </div>
      <nav aria-label="Analytics navigation">
        {routes.map(({ path, label, Icon }) => (
          <NavLink
            key={path}
            to={`/app/${path}`}
            onClick={() => setMenu(false)}
          >
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button
          onClick={() => {
            reset();
            navigate("/import");
            setMenu(false);
          }}
        >
          <FilePlus2 size={18} /> New conversation
        </button>
        <button
          onClick={() => {
            setClear(true);
            setMenu(false);
          }}
        >
          <Trash2 size={18} /> Clear all data
        </button>
        <p>
          <LockKeyhole size={13} /> On this device. Only this session.
        </p>
      </div>
    </>
  );
  return (
    <div className="workspace">
      <aside className="sidebar">{navigation}</aside>
      <Dialog open={menu} title="Your workspace" onClose={() => setMenu(false)}>
        <div className="mobile-navigation">{navigation}</div>
      </Dialog>
      <div className="workspace-content">
        <header className="workspace-top">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            aria-expanded={menu}
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            <PanelLeftClose size={17} />
            <span>Your chat</span>
            <ChevronRight size={14} />
            <strong>{current.label}</strong>
          </div>
          <span className="local-label">
            <ShieldCheck size={15} />{" "}
            {current.path === "ai"
              ? "Optional external AI"
              : "Processed locally"}
          </span>
        </header>
        <main id="main" className="workspace-main">
          {busy && (
            <div className="recompute-banner" role="status">
              <span>
                Recalculating locally… Your previous report stays visible until
                the update is ready.
              </span>
              <button onClick={cancelRecompute}>Cancel recalculation</button>
            </div>
          )}
          {error && (
            <p className="session-note" role="status">
              {error}
            </p>
          )}
          <Outlet />
        </main>
        <footer className="workspace-footer">
          <span>Just the export. Never the whole story.</span>
          <span>
            {formatNumber(report.overview.records)} source records · timezone
            not inferred
          </span>
        </footer>
      </div>
      <Dialog
        open={clear}
        title="Clear this conversation?"
        onClose={() => setClear(false)}
      >
        <p>
          This releases your selected file, report and display preferences from
          the app’s memory. Your original file won’t be changed.
        </p>
        <div className="button-row">
          <Button
            variant="danger"
            onClick={() => {
              reset();
              setClear(false);
              navigate("/import");
              toast.success("Conversation cleared from this session.");
            }}
          >
            Clear all imported data
          </Button>
          <Button variant="secondary" onClick={() => setClear(false)}>
            Keep exploring
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
const foundationCopy: Record<
  string,
  { title: string; description: string; detail: string }
> = {
  participants: {
    title: "Every chat has its people.",
    description:
      "Names from your export are shown locally. You can edit display names; these preferences stay in memory and never change source identity.",
    detail:
      "Detailed contribution, activity and sharing breakdowns are coming next.",
  },
  activity: {
    title: "Find the rhythm.",
    description:
      "Your local activity data is ready: hours, weekdays, calendar buckets and streaks.",
    detail: "Interactive timelines and activity heatmaps are coming next.",
  },
  words: {
    title: "A vocabulary all your own.",
    description:
      "Words, expressions and complete emoji clusters have been counted from available text.",
    detail: "Word exploration and emoji rankings are coming next.",
  },
  media: {
    title: "Sent with context.",
    description:
      "Media envelopes and valid links are counted separately. We never guess what unavailable media contains.",
    detail: "Media breakdowns and domain exploration are coming next.",
  },
  dynamics: {
    title: "The back-and-forth.",
    description:
      "Sessions and turns follow source order, with uncertainty boundaries respected.",
    detail:
      "Session exploration and turn-gap distributions are coming next. Turn gaps do not establish direct replies.",
  },
  awards: {
    title: "The chat deserves some credit.",
    description:
      "Eleven deterministic award rules are ready, with minimum evidence and tied winners.",
    detail:
      "Your award presentation is coming next. Awards never make personality or relationship judgments.",
  },
  wrapped: {
    title: "All that yap. One recap.",
    description:
      "Your deterministic recap data is ready for a future storytelling experience.",
    detail: "Wrapped screens, animations and shareable cards are coming later.",
  },
  ai: {
    title: "Your chat never opts itself in.",
    description:
      "Optional AI would send a minimized aggregate payload to an external provider, with separate consent for selected excerpts.",
    detail:
      "AI sending is not enabled here. No insights are generated and no consent is collected until a real send workflow is available.",
  },
};
export function FoundationPage() {
  const location = useLocation(),
    key = location.pathname.split("/").at(-1)!,
    copy = foundationCopy[key],
    report = useAppStore((s) => s.report)!,
    display = useAppStore((s) => s.participantDisplay),
    rename = useAppStore((s) => s.rename);
  return (
    <>
      <div className="workspace-intro">
        <Badge tone="subtle">
          FOUNDATIONAL LAYOUT · DETAILED VIEW COMING NEXT
        </Badge>
        <h1 id="route-heading" tabIndex={-1}>
          {copy.title}
        </h1>
        <p>{copy.description}</p>
      </div>
      <Card className="foundation-card">
        <div className="foundation-symbol" aria-hidden="true">
          ✳
        </div>
        <h2>
          The data’s here.
          <br />
          The deeper view is next.
        </h2>
        <p>{copy.detail}</p>
        <Link className="button secondary" to="/app/dashboard">
          Back to your overview
        </Link>
      </Card>
      {key === "participants" && (
        <Card>
          <h2>Local display names</h2>
          <p>Names from your export stay on this device. Edit them here; clear data or refresh to remove them.</p>
          <div className="alias-grid">
            {report.participants.map((p, i) => (
              <label className="field" key={p.participantId}>
                Participant {i + 1}
                <input
                  maxLength={60}
                  placeholder={`Participant ${i + 1}`}
                  value={display[p.participantId] ?? ""}
                  onChange={(e) => rename(p.participantId, e.target.value)}
                />
              </label>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
