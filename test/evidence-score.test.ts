import { describe, expect, it } from "vitest";
import { citizenTrust, evidenceScore, reviewedOutcome } from "../src/lib/evidence-score";

describe("evidence scoring", () => {
  it("keeps unknown evidence neutral and does not penalize missing EXIF", () => {
    expect(evidenceScore({ alignment: "uncertain", flags: ["EXIF_ABSENT"], deviceLocation: false }).score).toBe(50);
  });
  it("uses relevance and location signals while avoiding duplicate reuse penalties", () => {
    expect(evidenceScore({ alignment: "matches", flags: [], deviceLocation: true }).score).toBe(85);
    expect(evidenceScore({ alignment: "conflicts", flags: ["EXACT_REUSE", "NEAR_REUSE"], deviceLocation: false }).score).toBe(0);
  });
  it("keeps citizen history neutral until explicit review", () => {
    expect(reviewedOutcome(["EXACT_REUSE"])).toBe("unreviewed");
    expect(reviewedOutcome(["REVIEWED:EXACT_REUSE:confirmed_abuse", "REVIEWED:EXACT_REUSE:dismissed"])).toBe("dismissed");
    expect(citizenTrust(0, 0)).toBeNull();
    expect(citizenTrust(5, 0)).toBeLessThan(50);
    expect(citizenTrust(0, 5)).toBeGreaterThan(50);
  });
});
