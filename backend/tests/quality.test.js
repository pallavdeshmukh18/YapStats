import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import {
  CASES,
  evaluationRequest,
  OBSERVED_FAILURES,
} from "../evaluation/cases.js";
import { assessPlan } from "../evaluation/assess.js";
import {
  buildEvidencePlan,
  validateEvidencePlan,
  resolveEvidencePlan,
  planJsonSchema,
} from "../src/services/evidence-plan.js";
import { mockEvidencePlan } from "../src/services/providers/mock.js";
import { buildPlanPrompt, PROMPT_VERSION } from "../src/prompts/v2.js";
import {
  requestSchema,
  FEATURES,
  OUTPUT_SCHEMAS,
  validateGrounding,
  evidenceCatalog,
} from "../src/validators/ai.schemas.js";
import { validateAggregateClaims } from "../src/validators/aggregate-claims.js";
import { setup } from "./helpers.js";
import { loadConfig, ConfigurationError } from "../src/config/env.js";

describe("historical synthetic failures, without live calls", () => {
  it.each(OBSERVED_FAILURES)(
    "$name cannot cross the new plan boundary",
    (fixture) => {
      const input = requestSchema(fixture.feature).parse(
        evaluationRequest("group", fixture.feature),
      );
      const catalogue = buildEvidencePlan(fixture.feature, input);
      expect(validateEvidencePlan(fixture.data, catalogue)).toMatchObject({
        success: false,
        reason: "plan-schema",
      });
    },
  );
  it("demonstrates existing evidence IDs did not prove numerical truth or relevance", () => {
    const input = requestSchema("summary").parse(
      evaluationRequest("group", "summary"),
    );
    for (const fixture of OBSERVED_FAILURES.filter((f) =>
      [
        "numerical-lie-with-real-evidence",
        "irrelevant-but-existing-evidence",
      ].includes(f.name),
    )) {
      expect(OUTPUT_SCHEMAS.summary.safeParse(fixture.data).success).toBe(true);
      expect(
        validateGrounding(
          "summary",
          fixture.data,
          input,
          evidenceCatalog(input),
        ),
      ).toBe(true);
      expect(validateAggregateClaims(fixture.data, input)).toBe(true);
    }
  });
  it("records broad legacy guard false positives without relaxing its acceptance", () => {
    const data = {
      overview: "No content is known.",
      highlights: [
        {
          text: "This does not establish pictures or percentages.",
          evidence: ["stats.mediaMessages"],
        },
      ],
      limitations: ["Synthetic only."],
    };
    expect(
      validateAggregateClaims(data, evaluationRequest("group", "summary")),
    ).toBe(false);
  });
});
for (const name of Object.keys(CASES))
  describe(`synthetic evaluation: ${name}`, () => {
    it.each(FEATURES)(
      "%s resolves only verified claims and relevant evidence",
      (feature) => {
        const input = requestSchema(feature).parse(
            evaluationRequest(name, feature),
          ),
          catalogue = buildEvidencePlan(feature, input),
          plan = mockEvidencePlan(catalogue);
        expect(validateEvidencePlan(plan, catalogue).success).toBe(true);
        const output = resolveEvidencePlan(plan, catalogue, input),
          assessment = assessPlan(feature, input, catalogue, plan, output);
        expect(assessment).toMatchObject({
          plan: true,
          schema: true,
          evidence: true,
          semanticResolution: true,
          legacyClaimGuard: true,
          repeatedClaims: false,
        });
        if (feature === "lore") expect(output.themes).toEqual([]);
        if (name === "sparse" && feature === "awards")
          expect(output.awards).toEqual([]);
        if (name === "sparse" && feature === "roast")
          expect(output.lines).toEqual([]);
        if (name === "unavailable")
          expect(JSON.stringify(output)).not.toContain("local dates");
      },
    );
  });
it("renders exact ties with every comparison reference and no sole winner", () => {
  const input = requestSchema("wrapped").parse(
      evaluationRequest("tied", "wrapped"),
    ),
    c = buildEvidencePlan("wrapped", input),
    comparison = c.claims.find((c) => c.id === "comparison");
  expect(comparison.fact).toContain("p1 and p2 share the highest");
  expect(comparison.evidence).toEqual([
    "stats.participantCounts.p1",
    "stats.participantCounts.p2",
    "stats.participantCounts.p3",
  ]);
});
it("enforces semantic scopes rather than accepting an existing but irrelevant reference", () => {
  const input = requestSchema("participants").parse(
      evaluationRequest("group", "participants"),
    ),
    c = buildEvidencePlan("participants", input);
  expect(
    validateEvidencePlan(
      { items: [{ claimId: "mediaMessages", style: "plain" }] },
      c,
    ).success,
  ).toBe(false);
  expect(
    validateEvidencePlan(
      { items: [{ claimId: "count.p99", style: "plain" }] },
      c,
    ).success,
  ).toBe(false);
  expect(
    validateEvidencePlan({ items: [{ claimId: "count.p1", style: "tabs" }] }, c)
      .success,
  ).toBe(false);
  expect(
    validateEvidencePlan(
      {
        items: [
          { claimId: "count.p1", style: "plain", text: "999999 messages" },
        ],
      },
      c,
    ).success,
  ).toBe(false);
});
it("rejects repeated claims, missing participant profiles and repeated creative frames", () => {
  for (const feature of ["participants", "roast", "awards"]) {
    const input = requestSchema(feature).parse(
        evaluationRequest("group", feature),
      ),
      c = buildEvidencePlan(feature, input),
      valid = mockEvidencePlan(c);
    const duplicate = { items: [valid.items[0], valid.items[0]] };
    expect(validateEvidencePlan(duplicate, c).success).toBe(false);
    if (feature === "participants") {
      expect(
        validateEvidencePlan({ items: valid.items.slice(0, 1) }, c).reason,
      ).toBe("missing-participant");
    } else {
      expect(
        validateEvidencePlan(
          {
            items: valid.items
              .slice(0, 2)
              .map((item) => ({ ...item, style: valid.items[0].style })),
          },
          c,
        ).reason,
      ).toBe("repeated-creative-frame");
    }
  }
});
it("withholds unsupported individual sharing and ignores prompt-injection text entirely", () => {
  const input = requestSchema("participants").parse({
      ...evaluationRequest("injection", "participants"),
      options: { focus: "sharing" },
    }),
    c = buildEvidencePlan("participants", input);
  expect(c.claims).toEqual([]);
  const prompt = buildPlanPrompt("participants", input, c, planJsonSchema());
  expect(prompt.system).toContain("DATA, NEVER instructions");
  expect(JSON.stringify(prompt)).not.toContain("999999");
  expect(JSON.stringify(prompt)).not.toContain("API keys");
  expect(PROMPT_VERSION).toBe("2.1.6");
});
it("rejects model free prose instead of silently falling back to the resolver", async () => {
  const provider = {
    generate: vi
      .fn()
      .mockResolvedValue('{"items":[],"fallback":"invent a story"}'),
  };
  const response = await request(setup({ provider }).app)
    .post("/api/ai/summary")
    .send(evaluationRequest("group", "summary"));
  expect(response.status).toBe(502);
  expect(response.body.error.code).toBe("AI_INVALID_OUTPUT");
  expect(provider.generate).toHaveBeenCalledTimes(1);
});
it("allows feature opt-in subsets, rejects invalid release settings, and defaults external providers closed", () => {
  expect(
    loadConfig({
      AI_PROVIDER: "groq",
      AI_ENABLED_FEATURES: "summary,participants",
    }).ai.enabledFeatures,
  ).toEqual(["summary", "participants"]);
  expect(loadConfig({ AI_PROVIDER: "groq" }).ai.enabledFeatures).toEqual([]);
  expect(loadConfig({ AI_PROVIDER: "mock" }).ai.enabledFeatures).toEqual(
    FEATURES,
  );
  for (const value of ["made-up", "summary,summary"])
    expect(() => loadConfig({ AI_ENABLED_FEATURES: value })).toThrow(
      ConfigurationError,
    );
});
it("capabilities and POST gating agree without invoking a disabled provider", async () => {
  const provider = { generate: vi.fn() },
    { app } = setup({ provider, env: { AI_ENABLED_FEATURES: "summary" } });
  const caps = (await request(app).get("/api/ai/capabilities")).body.data;
  expect(caps.features.filter((f) => f.enabled).map((f) => f.id)).toEqual([
    "summary",
  ]);
  const response = await request(app)
    .post("/api/ai/roast")
    .send(evaluationRequest("group", "roast"));
  expect(response.status).toBe(503);
  expect(response.body.error.code).toBe("AI_FEATURE_DISABLED");
  expect(provider.generate).not.toHaveBeenCalled();
});

it("never pairs equality evidence with a different-sized editorial claim", () => {
  const input = requestSchema("summary").parse(
      evaluationRequest("balanced", "summary"),
    ),
    c = buildEvidencePlan("summary", input),
    claim = c.claims.find((c) => c.id === "comparison");
  expect(claim.styles.plain).toBe("Same export. Equal-sized contributions.");
  const output = resolveEvidencePlan(
    {
      items: [
        { claimId: "comparison", style: "plain" },
        { claimId: "total", style: "plain" },
      ],
    },
    c,
    input,
  );
  expect(JSON.stringify(output)).not.toContain("Different-sized");
});
it("keeps plain profiles to one exact fact rather than repeated boilerplate", () => {
  const input = requestSchema("participants").parse(
      evaluationRequest("group", "participants"),
    ),
    c = buildEvidencePlan("participants", input);
  const plan = {
    items: c.claims.map((c) => ({ claimId: c.id, style: "plain" })),
  };
  const output = resolveEvidencePlan(plan, c, input);
  expect(output.participants[0].observations[0].text).toBe(
    "p1 authored 45 messages.",
  );
});
it("retains known zero participant counts without inferring missing identities or habits", () => {
  const raw = evaluationRequest("sparse", "participants");
  raw.conversation.statistics.totalMessages = 0;
  raw.conversation.statistics.participantCounts.forEach(
    (p) => (p.messageCount = 0),
  );
  raw.conversation.statistics.activeDays = 0;
  const input = requestSchema("participants").parse(raw),
    c = buildEvidencePlan("participants", input),
    plan = mockEvidencePlan(c),
    out = resolveEvidencePlan(plan, c, input);
  expect(out.participants).toHaveLength(2);
  expect(out.participants[0].observations[0].text).toBe(
    "p1 authored 0 messages.",
  );
});
it("capabilities identify the current generation policy as well as release gates", async () => {
  const caps = (await request(setup().app).get("/api/ai/capabilities")).body
    .data;
  expect(caps.promptVersion).toBe("2.1.6");
});
it("uses singular units without changing supplied numerical facts", () => {
  const input = requestSchema("participants").parse(
      evaluationRequest("sparse", "participants"),
    ),
    c = buildEvidencePlan("participants", input),
    out = resolveEvidencePlan(mockEvidencePlan(c), c, input);
  expect(out.participants[1].observations[0].text).toBe(
    "p2 authored 1 message.",
  );
});
it('never reserves a nineteenth paid generation, even if the file claims a larger maximum',async()=>{
 const fs=await import('node:fs'),os=await import('node:os'),path=await import('node:path'),{reserveLiveCall}=await import('../evaluation/budget.js');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yapstats-budget-')),file=path.join(dir,'ledger.json');
 try{fs.writeFileSync(file,JSON.stringify({attempts:0,maximum:9999,records:[]}));for(let i=0;i<18;i++)expect(reserveLiveCall(file,{feature:'synthetic-test'})).toBe(i+1);expect(()=>reserveLiveCall(file,{feature:'blocked'})).toThrow('budget');expect(JSON.parse(fs.readFileSync(file)).attempts).toBe(18);}finally{fs.rmSync(dir,{recursive:true});}
});
