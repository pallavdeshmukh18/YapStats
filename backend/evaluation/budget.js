import fs from "node:fs";
export const MAX_LIVE_CALLS = 18;
export function reserveLiveCall(path, record) {
  const ledger = JSON.parse(fs.readFileSync(path, "utf8"));
  if (
    !Number.isSafeInteger(ledger.attempts) ||
    ledger.attempts < 0 ||
    ledger.attempts >= MAX_LIVE_CALLS
  )
    throw new Error("Live-call budget exhausted or invalid");
  ledger.maximum = MAX_LIVE_CALLS;
  ledger.attempts++;
  ledger.records.push({ ...record, attempt: ledger.attempts });
  fs.writeFileSync(path, JSON.stringify(ledger, null, 2));
  return ledger.attempts;
}
