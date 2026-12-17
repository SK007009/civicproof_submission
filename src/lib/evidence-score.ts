export type Alignment = "matches" | "conflicts" | "uncertain";

// An evidence score is a review aid. It never decides priority or confirms fraud.
export function evidenceScore(input: {
  alignment: Alignment;
  flags: string[];
  deviceLocation: boolean;
}) {
  const reasons: string[] = [];
  let score = 50;
  if (input.alignment === "matches") { score += 25; reasons.push("Image appears consistent with the reported issue"); }
  if (input.alignment === "conflicts") { score -= 25; reasons.push("Image may conflict with the reported issue"); }
  if (input.alignment === "uncertain") reasons.push("Image relevance is uncertain");
  if (input.deviceLocation) { score += 10; reasons.push("Device location supplied"); }
  for (const [flag, penalty, label] of [
    ["EXACT_REUSE", 25, "Identical image seen before"],
    ["NEAR_REUSE", 15, "Similar image seen before"],
    ["EXIF_GPS_MISMATCH", 20, "Photo GPS differs from report location"],
    ["EXIF_TIME_ODD", 10, "Photo timestamp needs review"],
    ["INTEGRITY_LOOKUP_UNAVAILABLE", 0, "Previous-image comparison unavailable"],
  ] as const) {
    if (input.flags.includes(flag)) {
      if (flag !== "NEAR_REUSE" || !input.flags.includes("EXACT_REUSE")) score -= penalty;
      reasons.push(label);
    }
  }
  return { score: Math.max(0, Math.min(100, score)), reasons };
}

// Only explicit officer review outcomes affect the citizen's historical score.
export function citizenTrust(confirmed: number, dismissed: number) {
  if (confirmed + dismissed < 5) return null;
  return Math.round(100 * (2 + dismissed) / (4 + confirmed + dismissed));
}

export function reviewedOutcome(codes: string[]) {
  const decisions = new Map<string, string>();
  for (const code of codes) {
    const match = /^REVIEWED:([^:]+):(confirmed_abuse|dismissed)$/.exec(code);
    if (match) decisions.set(match[1], match[2]);
  }
  if ([...decisions.values()].includes("confirmed_abuse")) return "confirmed";
  return decisions.size ? "dismissed" : "unreviewed";
}
