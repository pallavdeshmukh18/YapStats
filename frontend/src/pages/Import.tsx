import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  FileText,
  FolderArchive,
  Upload,
  LockKeyhole,
  X,
  Check,
  RotateCcw,
  Info,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  Brand,
  Badge,
  Button,
  Card,
  ErrorState,
  PrivacyNote,
  Progress,
} from "../components/ui";
import { ExportGuide } from "../components/ExportGuide";
import { useAppStore } from "../app/store";
import type { ImportConfirmation } from "../features/chat/ingestion/types";
import type { ConversationType, DateConvention } from "../features/chat/types";
const stageLabels = {
  reading: [
    "Opening your export…",
    "Reading the file locally. Nothing is being uploaded.",
  ],
  "inspecting-archive": [
    "Checking the ZIP…",
    "Inspecting archive paths, sizes and text candidates.",
  ],
  extracting: [
    "Finding the conversation…",
    "Extracting chat text. Media files stay untouched.",
  ],
  decoding: [
    "Making sense of the text…",
    "Checking UTF-8 encoding and export structure.",
  ],
  parsing: [
    "Counting the yap…",
    "Rebuilding messages, checking dates and doing the math in a worker.",
  ],
  complete: [
    "Putting the numbers in order…",
    "Finishing the local analytics report. Large chats may take a little longer.",
  ],
} as const;
const fileSize = (size: number) =>
  size < 1024 * 1024
    ? `${(size / 1024).toFixed(1)} KiB`
    : `${(size / 1024 / 1024).toFixed(1)} MiB`;
function ConfirmationForm({
  requirements,
}: {
  requirements: readonly ImportConfirmation[];
}) {
  const update = useAppStore((s) => s.updateParser),
    setType = useAppStore((s) => s.setType),
    run = useAppStore((s) => s.run);
  const kinds = [...new Map(requirements.map((r) => [r.kind, r])).values()];
  const unsupported = kinds.filter(
    (r) =>
      ![
        "century",
        "date-convention",
        "conversation-type",
        "source-format",
      ].includes(r.kind),
  );
  return (
    <Card>
      <p className="eyebrow lime">A QUICK SANITY CHECK.</p>
      <h2>Let’s get this right.</h2>
      <p>Some details can’t be safely guessed. Confirm them before we count.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          if (data.has("date"))
            update({ dateConvention: data.get("date") as DateConvention });
          if (data.has("century"))
            update({
              twoDigitYear: {
                mode: "confirmed-century",
                century: Number(data.get("century")),
              },
            });
          if (data.has("type")) setType(data.get("type") as ConversationType);
          const format = kinds.find((r) => r.kind === "source-format");
          if (format?.kind === "source-format")
            update({
              format: data.get("format") as (typeof format.candidates)[number],
            });
          void run();
        }}
      >
        {kinds.map((r) =>
          r.kind === "date-convention" ? (
            <label className="field" key={r.kind}>
              How are the dates written?
              <select name="date" defaultValue="" required>
                <option value="" disabled>
                  Choose date order
                </option>
                {r.candidates.map((value) => (
                  <option key={value} value={value}>
                    {value === "DMY"
                      ? "Day / Month / Year — 03/04 means 3 April"
                      : "Month / Day / Year — 03/04 means March 4"}
                  </option>
                ))}
              </select>
            </label>
          ) : r.kind === "century" ? (
            <label className="field" key={r.kind}>
              Which century do the two-digit years belong to?
              <span className="small muted">
                For 2026, enter 2000. For 1926, enter 1900. We don’t use a
                moving year cutoff.
              </span>
              <input
                name="century"
                type="number"
                min="0"
                max="9900"
                step="100"
                placeholder="e.g. 2000"
                required
              />
            </label>
          ) : r.kind === "conversation-type" ? (
            <label className="field" key={r.kind}>
              What kind of conversation is this?
              <select name="type" required defaultValue="">
                <option value="" disabled>
                  Choose conversation type
                </option>
                <option value="personal">Personal chat</option>
                <option value="group">Group chat</option>
                <option value="unknown">Keep it unknown</option>
              </select>
            </label>
          ) : r.kind === "source-format" ? (
            <label className="field" key={r.kind}>
              Export format
              <select required name="format" defaultValue="">
                <option value="" disabled>
                  Choose the supported format
                </option>
                {r.candidates.map((value) => (
                  <option value={value} key={value}>
                    Bracketed numeric dates, 12-hour time with seconds
                  </option>
                ))}
              </select>
            </label>
          ) : null,
        )}
        {unsupported.length > 0 ? (
          <ErrorState title="This ambiguity needs a different export.">
            <p>
              The current parser cannot accept a manual override for{" "}
              {unsupported.map((r) => r.kind.replaceAll("-", " ")).join(", ")}.
              We have kept it unresolved. Try a fresh supported export; we won’t
              guess a sender or record boundary.
            </p>
          </ErrorState>
        ) : (
          <Button type="submit">Confirm & continue</Button>
        )}
      </form>
    </Card>
  );
}
export function ImportPage() {
  const state = useAppStore(),
    navigate = useNavigate(),
    location = useLocation(),
    input = useRef<HTMLInputElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (state.status === "ready") navigate("/app/dashboard");
    else heading.current?.focus();
  }, [state.status, navigate]);
  const fileChange = (files: FileList | readonly File[] | null) => {
    if (files) state.choose(Array.from(files));
    if (input.current) input.current.value = "";
  };
  const busy = state.status === "processing",
    stages = stageLabels[state.progress?.stage ?? "reading"];
  const noSource = !state.source,
    showReview = state.status === "review";
  return (
    <div>
      <header className="site-nav container">
        <Brand />
        <Link className="text-button" to="/">
          Back to home
        </Link>
      </header>
      <main id="main" className="container import-page">
        <div className="page-intro">
          <p className="eyebrow lime">YOUR CHAT, DECODED.</p>
          <h1 ref={heading} tabIndex={-1}>
            {busy ? "A little number crunching." : "Bring the conversation."}
          </h1>
          <p>No account. No upload. Just you, your chat, and the math.</p>
        </div>
        <div className="import-grid">
          <div className="import-main">
            {location.state?.expired && state.status === "idle" && (
              <p className="session-note">
                <Info size={17} /> Your session is empty. Refreshing clears
                imported data; choose a file or try the demo to begin again.
              </p>
            )}
            <input
              ref={input}
              className="visually-hidden"
              tabIndex={-1}
              type="file"
              accept=".txt,.zip,text/plain,application/zip"
              aria-label="Choose WhatsApp TXT or ZIP export"
              onChange={(e) => fileChange(e.target.files)}
              disabled={busy}
            />
            {busy ? (
              <Card>
                <Progress label={stages[0]} detail={stages[1]} />
                {state.progress?.stage === "extracting" &&
                  state.progress.total > 1 && (
                    <p className="small muted center">
                      Inspecting text candidate{" "}
                      {Math.min(
                        state.progress.completed + 1,
                        state.progress.total,
                      )}{" "}
                      of {state.progress.total}
                    </p>
                  )}
                <div className="center">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      state.cancel();
                      toast(
                        "Processing cancelled. Your file stayed on this device.",
                      );
                    }}
                  >
                    Cancel processing
                  </Button>
                </div>
              </Card>
            ) : (
              <>
                {(noSource || showReview) && (
                  <div
                    className={`dropzone ${dragging ? "dragging" : ""} ${showReview ? "compact" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node))
                        setDragging(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      fileChange(e.dataTransfer.files);
                    }}
                  >
                    <div className="upload-symbol">
                      <Upload size={30} />
                    </div>
                    <h2>
                      {showReview
                        ? "Want a different conversation?"
                        : "Drop the chat. We’ll do the rest."}
                    </h2>
                    <p>Drag your WhatsApp export here, or choose a file.</p>
                    <Button
                      variant={showReview ? "secondary" : "primary"}
                      onClick={() => input.current?.click()}
                    >
                      Choose a file
                    </Button>
                    <span className="small muted">
                      TXT or ZIP · up to 64 MiB · without media recommended
                    </span>
                  </div>
                )}
                {state.source && (
                  <div className="file-metadata">
                    {/\.zip$/iu.test(state.source.name) ? (
                      <FolderArchive size={24} />
                    ) : (
                      <FileText size={24} />
                    )}
                    <div>
                      <strong>{state.source.name}</strong>
                      <span>
                        {fileSize(state.source.size)} ·{" "}
                        {state.source.demo
                          ? "Entirely synthetic demo"
                          : "Stays on this device"}
                      </span>
                    </div>
                    <button
                      className="icon-button"
                      onClick={state.reset}
                      aria-label="Remove selected file"
                    >
                      <X size={19} />
                    </button>
                  </div>
                )}
                {showReview &&
                  state.source &&
                  state.source.size >= 10 * 1024 * 1024 && (
                    <p className="session-note">
                      <Info size={18} /> This is a large export. Processing can
                      take several seconds and substantial memory. Keep this tab
                      open, or try a smaller export if your device struggles.
                    </p>
                  )}
                {showReview && (
                  <Card>
                    <div className="card-heading">
                      <h2>Meet your conversation.</h2>
                      {state.source?.demo && (
                        <Badge tone="purple">SYNTHETIC DEMO</Badge>
                      )}
                    </div>
                    <p>
                      Choose the type you know. We’ll ask about any unresolved
                      dates before showing results.
                    </p>
                    <fieldset className="type-options">
                      <legend>Conversation type</legend>
                      {(["personal", "group", "unknown"] as const).map(
                        (type) => (
                          <label key={type}>
                            <input
                              type="radio"
                              name="chat-type"
                              checked={
                                state.options.parser?.conversationType.mode ===
                                  "confirmed" &&
                                state.options.parser.conversationType.value ===
                                  type
                              }
                              onChange={() => state.setType(type)}
                            />
                            <span>
                              {type === "personal"
                                ? "Personal"
                                : type === "group"
                                  ? "Group chat"
                                  : "Keep unknown"}
                            </span>
                          </label>
                        ),
                      )}
                    </fieldset>
                    <details className="date-options">
                      <summary>
                        Already know your export’s date settings?
                      </summary>
                      <div className="settings-grid">
                        <label className="field">
                          Date order
                          <select
                            aria-label="Known date order"
                            value={
                              state.options.parser?.dateConvention ?? "auto"
                            }
                            onChange={(e) =>
                              state.updateParser({
                                dateConvention: e.target.value as
                                  DateConvention | "auto",
                              })
                            }
                          >
                            <option value="auto">Ask if ambiguous</option>
                            <option value="DMY">Day / Month / Year</option>
                            <option value="MDY">Month / Day / Year</option>
                          </select>
                        </label>
                        <label className="field">
                          Two-digit year century
                          <select
                            aria-label="Known century"
                            value={
                              state.options.parser?.twoDigitYear.mode ===
                              "confirmed-century"
                                ? state.options.parser.twoDigitYear.century
                                : ""
                            }
                            onChange={(e) =>
                              state.updateParser({
                                twoDigitYear: e.target.value
                                  ? {
                                      mode: "confirmed-century",
                                      century: Number(e.target.value),
                                    }
                                  : { mode: "require-confirmation" },
                              })
                            }
                          >
                            <option value="">Ask me to confirm</option>
                            <option value="2000">2000–2099</option>
                            <option value="1900">1900–1999</option>
                          </select>
                        </label>
                      </div>
                    </details>
                    <Button
                      className="full-width"
                      onClick={() => void state.run()}
                    >
                      Let’s count the yap
                    </Button>
                    <p className="small muted center">
                      Your export won’t be sent to a server.
                    </p>
                  </Card>
                )}
                {state.status === "selection" && (
                  <Card>
                    <p className="eyebrow lime">A FEW CONVERSATIONS IN HERE.</p>
                    <h2>Which chat should we open?</h2>
                    <p>
                      We found multiple valid chat text files. Choose one; media
                      stays unextracted.
                    </p>
                    <fieldset className="archive-options">
                      <legend className="visually-hidden">
                        Chat file in archive
                      </legend>
                      {state.candidates.map((candidate) => (
                        <label key={candidate.id}>
                          <input
                            type="radio"
                            name="archive-entry"
                            checked={
                              state.options.selectedEntryId === candidate.id
                            }
                            onChange={() => state.selectEntry(candidate.id)}
                          />
                          <FileText size={19} />
                          <span>
                            {candidate.name}
                            <small>{fileSize(candidate.sizeBytes)}</small>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                    <Button
                      disabled={!state.options.selectedEntryId}
                      onClick={() => void state.run()}
                    >
                      Open selected chat
                    </Button>
                  </Card>
                )}
                {state.status === "confirmation" && (
                  <ConfirmationForm requirements={state.confirmations} />
                )}
                {state.status === "error" && (
                  <Card>
                    <ErrorState title="That import didn’t quite land.">
                      <p>
                        {state.notices[0]?.message ??
                          "Try a fresh supported export."}
                      </p>
                    </ErrorState>
                    <div className="button-row">
                      {state.source && (
                        <Button onClick={() => void state.run()}>
                          <RotateCcw size={16} /> Retry import
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        onClick={() => input.current?.click()}
                      >
                        Choose another file
                      </Button>
                    </div>
                    <p className="small muted">
                      Current support: numeric-date iOS and Android TXT exports,
                      including Android minute timestamps, or a ZIP containing
                      a supported TXT export.
                    </p>
                  </Card>
                )}
                {state.status === "cancelled" && (
                  <Card>
                    <h2>Paused the yap.</h2>
                    <p>
                      Processing was cancelled. Your original file is unchanged.
                    </p>
                    <div className="button-row">
                      <Button onClick={() => void state.run()}>
                        <RotateCcw size={16} /> Try again
                      </Button>
                      <Button variant="secondary" onClick={state.reset}>
                        Choose a new chat
                      </Button>
                    </div>
                  </Card>
                )}
                {state.notices.length > 0 && (
                  <details className="diagnostic-details">
                    <summary>
                      <Info size={17} /> Import notes ({state.notices.length})
                    </summary>
                    <ul>
                      {state.notices.map((notice, i) => (
                        <li key={`${notice.code}-${i}`}>
                          {notice.message}
                          {notice.count > 1 && ` (${notice.count} occurrences)`}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {noSource && (
                  <button className="demo-button" onClick={state.demo}>
                    <span className="demo-icon">✳</span>
                    <span>
                      <strong>Just looking around?</strong>
                      <small>Try a fictional group chat. No file needed.</small>
                    </span>
                    <span>Try demo</span>
                  </button>
                )}
              </>
            )}
          </div>
          <aside className="import-aside">
            <Card>
              <LockKeyhole size={25} className="lime" />
              <h3>
                Between you and
                <br />
                your browser.
              </h3>
              <p>
                Chat text is processed locally. Nothing is uploaded, saved to
                browser storage, or sent to AI.
              </p>
              <ul className="check-list small">
                <li>
                  <Check /> No account required
                </li>
                <li>
                  <Check /> No chat uploads
                </li>
                <li>
                  <Check /> Clear everything in one click
                </li>
              </ul>
            </Card>
            <div className="import-export">
              <h3>Need the export first?</h3>
              <ExportGuide />
            </div>
            <p className="small muted aside-note">
              <ShieldCheck size={16} /> An export is a snapshot, not necessarily
              your complete chat history. Refreshing this page clears the
              session.
            </p>
          </aside>
        </div>
        <div className="import-footer">
          <PrivacyNote />
        </div>
      </main>
    </div>
  );
}
