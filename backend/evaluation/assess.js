import {
  OUTPUT_SCHEMAS,
  evidenceCatalog,
  validateGrounding,
} from "../src/validators/ai.schemas.js";
import { validateAggregateClaims } from "../src/validators/aggregate-claims.js";
import {
  validateEvidencePlan,
  resolveEvidencePlan,
} from "../src/services/evidence-plan.js";
/** Objective mechanical checks. Humor and usefulness still require human review. */
export function assessPlan(feature, request, catalogue, plan, output) {
  const selected = validateEvidencePlan(plan, catalogue);
  const schema = OUTPUT_SCHEMAS[feature].safeParse(output).success;
  const evidence =
    schema &&
    validateGrounding(feature, output, request, evidenceCatalog(request));
  const resolution =
    selected.success &&
    JSON.stringify(resolveEvidencePlan(selected.data, catalogue, request)) ===
      JSON.stringify(output);
  return {
    plan: selected.success,
    reason: selected.success ? null : selected.reason,
    schema,
    evidence,
    semanticResolution: resolution,
    legacyClaimGuard: schema && validateAggregateClaims(output, request),
    repeatedClaims:
      Array.isArray(plan?.items) &&
      new Set(plan.items.map((item) => item.claimId)).size !==
        plan.items.length,
    subjectiveReview:
      "Required separately: specificity, humor and usefulness are not proven by these checks.",
  };
}
