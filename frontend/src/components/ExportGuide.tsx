import { useState } from "react";
import { Smartphone, Download } from "lucide-react";
export function ExportGuide() {
  const [platform, setPlatform] = useState<"ios" | "android">("ios");
  return (
    <div className="export-guide">
      <div className="segmented" role="group" aria-label="Phone platform">
        <button
          aria-pressed={platform === "ios"}
          onClick={() => setPlatform("ios")}
        >
          iPhone
        </button>
        <button
          aria-pressed={platform === "android"}
          onClick={() => setPlatform("android")}
        >
          Android
        </button>
      </div>
      <ol>
        <li>
          <Smartphone size={19} />
          <span>Open the WhatsApp conversation you want to explore.</span>
        </li>
        <li>
          <span className="guide-dot" />
          <span>
            {platform === "ios"
              ? "Tap the contact or group name, then choose Export Chat."
              : "Tap the three-dot menu, then More → Export chat."}
          </span>
        </li>
        <li>
          <Download size={19} />
          <span>
            Choose <strong>Without media</strong>, save the export to your
            device, then select the TXT or ZIP here.
          </span>
        </li>
      </ol>
      <p className="small muted">
        Menu labels can vary.{" "}
        <a
          href={`https://faq.whatsapp.com/1180414079177245/?cms_platform=${platform === "ios" ? "iphone" : "android"}`}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp’s export guide
        </a>
      </p>
    </div>
  );
}
