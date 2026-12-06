import {
  Crown,
  Feather,
  Moon,
  Sun,
  Sparkles,
  Smile,
  Image,
  Link2,
  MessagesSquare,
  Zap,
  Flame,
} from "lucide-react";
const icons = {
  crown: Crown,
  pen: Feather,
  moon: Moon,
  sun: Sun,
  spark: Sparkles,
  smile: Smile,
  image: Image,
  link: Link2,
  messages: MessagesSquare,
  bolt: Zap,
  flame: Flame,
};
export function Artwork({ symbol = "✳" }: { symbol?: string }) {
  if (symbol === "crown")
    return (
      <svg
        className="celebrate-art crown-art"
        viewBox="0 0 360 270"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M16 40 100 112 180 0 260 112 344 40 302 225H58Z"
        />
        <rect
          fill="currentColor"
          x="58"
          y="244"
          width="244"
          height="23"
          rx="8"
        />
      </svg>
    );
  const Icon = icons[symbol as keyof typeof icons];
  return Icon ? (
    <Icon className="celebrate-art" strokeWidth={1.3} aria-hidden="true" />
  ) : (
    <span className="celebrate-glyph" aria-hidden="true">
      {symbol}
    </span>
  );
}
