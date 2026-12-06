import { useEffect, useId, useRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import {
  X,
  ShieldCheck,
  AlertCircle,
  LoaderCircle,
  MessageCircle,
} from "lucide-react";
import { Link } from "react-router";
export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="YapStats home">
      <span className="brand-mark">
        <MessageCircle size={19} strokeWidth={2.5} />
      </span>
      yapstats<span className="lime">.</span>
    </Link>
  );
}
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return <button className={`button ${variant} ${className}`} {...props} />;
}
export function Badge({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`card ${className}`}>{children}</section>;
}
export function PrivacyNote() {
  return (
    <span className="privacy-note">
      <ShieldCheck size={16} /> Processed on your device. No account needed.
    </span>
  );
}
export function ErrorState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="error-state" role="alert">
      <AlertCircle size={22} />
      <div>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}
export function Progress({ label, detail }: { label: string; detail: string }) {
  return (
    <div role="status" aria-live="polite" className="processing">
      <div className="processing-symbol">
        <LoaderCircle className="spin" size={38} />
      </div>
      <p className="eyebrow lime">A little math. A lot of yap.</p>
      <h2>{label}</h2>
      <p>{detail}</p>
      <div className="progress-track" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}
export function Tooltip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <span className="tooltip" tabIndex={0} aria-describedby={id}>
      {children}
      <span id={id} role="tooltip">
        {label}
      </span>
    </span>
  );
}
export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !open) return;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    return () => {
      element.close();
      previous?.focus();
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-labelledby={titleId}
    >
      <button
        className="icon-button dialog-close"
        aria-label="Close dialog"
        onClick={onClose}
      >
        <X />
      </button>
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}
