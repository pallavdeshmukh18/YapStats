// No live calls without --live. Explicit bounded rounds; never automatically retries.
import fs from "node:fs";
import { reserveLiveCall, MAX_LIVE_CALLS } from "../evaluation/budget.js";
import http from "node:http";
import { setTimeout as pause } from "node:timers/promises";
import dotenv from "dotenv";
import Groq from "groq-sdk";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { createGroqProvider } from "../src/services/providers/groq.js";
import {
  createMockProvider,
  mockEvidencePlan,
} from "../src/services/providers/mock.js";
import { PROMPT_VERSION } from "../src/prompts/v2.js";
import {
  buildEvidencePlan,
  validateEvidencePlan,
  PLAN_SCHEMA,
} from "../src/services/evidence-plan.js";
import { requestSchema, FEATURES } from "../src/validators/ai.schemas.js";
import { CASES, evaluationRequest } from "../evaluation/cases.js";
import { assessPlan } from "../evaluation/assess.js";
const live = process.argv.includes("--live");
const round =
  process.argv.find((a) => a.startsWith("--round="))?.split("=")[1] ??
  "primary";
const destination = process.argv
  .find((a) => a.startsWith("--output="))
  ?.slice(9);
const ledgerPath = "/tmp/yapstats-phase61/live-budget.json";
const rounds = {
  primary: [
    ["group", "participants"],
    ["group", "roast"],
    ["imbalanced", "wrapped"],
    ["balanced", "summary"],
    ["tied", "awards"],
    ["group", "lore"],
  ],
  repeat: [
    ["balanced", "participants"],
    ["imbalanced", "roast"],
    ["tied", "wrapped"],
  ],
  sparse: ["participants", "roast", "wrapped"].map((feature) => [
    "sparse",
    feature,
  ]),
};
rounds.final = rounds.primary;
if (!rounds[round]) throw Error("Unknown evaluation round.");
let base, client;
if (live) {
  dotenv.config({ path: new URL("../.env", import.meta.url), quiet: true });
  base = loadConfig();
  if (base.ai.provider !== "groq" || base.ai.model !== "openai/gpt-oss-20b")
    throw Error("Configured provider/model mismatch. No silent substitution.");
  client = new Groq({
    apiKey: base.ai.keys.groq,
    maxRetries: 0,
    timeout: base.ai.timeoutMs,
    logLevel: "off",
  });
  if (!fs.existsSync(ledgerPath))
    fs.writeFileSync(
      ledgerPath,
      JSON.stringify({ maximum: 18, attempts: 0, records: [] }),
      { flag: "wx" },
    );
  if (JSON.parse(fs.readFileSync(ledgerPath)).attempts >= MAX_LIVE_CALLS)
    throw new Error(
      "Live-call budget exhausted. No more generation calls permitted in this task.",
    );
  if (round === "primary") {
    try {
      const models = await client.models.list();
      const present = models.data.some((m) => m.id === base.ai.model);
      console.log(
        JSON.stringify({
          metadata: true,
          provider: base.ai.provider,
          model: base.ai.model,
          available: present,
        }),
      );
      if (!present) process.exit(1);
    } catch (error) {
      console.log(
        JSON.stringify({
          stopped: "Model metadata unavailable",
          status: Number(error?.status) || null,
        }),
      );
      process.exit(1);
    }
  }
} else base = loadConfig({ NODE_ENV: "test", AI_PROVIDER: "mock" });
const config = {
  ...base,
  ...(!live ? { aiRateLimit: 1000, apiRateLimit: 1000 } : {}),
  ai: { ...base.ai, enabledFeatures: FEATURES, maxRetries: 0 },
};
let current, observed;
const observer = {
  chat: {
    completions: {
      async create(...args) {
        reserveLiveCall(ledgerPath, {
          round,
          case: current.name,
          feature: current.feature,
          started: new Date().toISOString(),
        });
        try {
          const result = await client.chat.completions.create(...args),
            raw = result.choices?.[0]?.message?.content;
          let plan = null;
          try {
            const parsed = PLAN_SCHEMA.safeParse(JSON.parse(raw));
            if (parsed.success) plan = parsed.data;
          } catch {
            /* Never retain unstructured rejected output. */
          }
          observed = {
            plan,
            usage: {
              input: result.usage?.prompt_tokens ?? null,
              output: result.usage?.completion_tokens ?? null,
              total: result.usage?.total_tokens ?? null,
              reasoning:
                result.usage?.completion_tokens_details?.reasoning_tokens ??
                null,
            },
            finish: result.choices?.[0]?.finish_reason ?? null,
          };
          return result;
        } catch (error) {
          observed = {
            upstreamStatus: Number(error?.status) || null,
            upstreamCode: /^[a-zA-Z_]{1,80}$/u.test(
              String(error?.error?.code ?? error?.code ?? ""),
            )
              ? String(error?.error?.code ?? error?.code ?? "")
              : null,
          };
          throw error;
        }
      },
    },
  },
};
const provider = live
  ? createGroqProvider(config, observer)
  : createMockProvider();
const app = createApp({ config, provider, logger: { log() {} } }),
  server = http.createServer(app);
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`,
  results = [];
try {
  const cases = live
    ? rounds[round]
    : Object.keys(CASES).flatMap((name) => FEATURES.map((f) => [name, f]));
  for (const [index, [name, feature]] of cases.entries()) {
    current = { name, feature };
    observed = null;
    const input = requestSchema(feature).parse(
        evaluationRequest(name, feature),
      ),
      catalogue = buildEvidencePlan(feature, input),
      start = performance.now();
    const response = await fetch(`${origin}/api/ai/${feature}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
      body = await response.json();
    const plan = live ? observed?.plan : mockEvidencePlan(catalogue),
      validation = plan
        ? validateEvidencePlan(plan, catalogue)
        : { success: false, reason: "unparseable-or-provider-error" };
    const result = {
      case: name,
      feature,
      provider: config.ai.provider,
      model: config.ai.model,
      promptVersion: PROMPT_VERSION,
      status: response.status,
      code: body.error?.code ?? null,
      latencyMs: Math.round(performance.now() - start),
      usage: observed?.usage ?? null,
      upstreamStatus: observed?.upstreamStatus ?? null,
      upstreamCode: observed?.upstreamCode ?? null,
      finish: observed?.finish ?? null,
      planValidation: validation.success ? "valid" : validation.reason,
      assessment:
        body.success && plan
          ? assessPlan(feature, input, catalogue, plan, body.data)
          : null,
      ...(body.success ? { plan, data: body.data } : {}),
      subjective: {
        specificity: null,
        humor: null,
        repetition: null,
        note: "Human review required; no automated humor score.",
      },
    };
    results.push(result);
    console.log(JSON.stringify(result));
    if (destination)
      fs.writeFileSync(destination, JSON.stringify(results, null, 2));
    if (live && [429, 503, 504].includes(response.status)) {
      console.log(
        JSON.stringify({
          stopped: "Provider limit or availability failure; no automatic retry",
          round,
        }),
      );
      break;
    }
    if (live && index < cases.length - 1) await pause(20000);
  }
} finally {
  app.locals.lifecycle.service.shutdown();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
