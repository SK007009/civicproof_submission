import { describe, expect, it } from "vitest";
import { canTransition, decideMatch, haversineMeters, priorityScore, selectFusionCandidates, slaHours, sortByPriority } from "../src/lib/algorithms";

describe("risk-first priority", () => {
  it("uses fixed SLA targets and only permits ordered transitions", () => {
    expect(slaHours("high", false)).toBe(8);
    expect(slaHours("medium", false)).toBe(24);
    expect(slaHours("low", true)).toBe(2);
    expect(canTransition("open", "acknowledged")).toBe(true);
    expect(canTransition("open", "resolved")).toBe(false);
    expect(canTransition("resolved", "open")).toBe(true);
  });
  it("keeps a single possible critical hazard ahead of many ordinary reports", () => {
    const ordinary = Array.from({ length: 25 }, (_, index) => ({
      id: `ordinary-${index}`,
      possibleCritical: false,
      severity: "high" as const,
      reportCount: 100,
      ageHours: 15,
      slaFractionElapsed: 1,
      createdAt: "2026-01-01T00:00:00Z",
    }));
    const hazard = { id: "hazard", possibleCritical: true, severity: "critical" as const, reportCount: 1, ageHours: 0, slaFractionElapsed: 0, createdAt: "2026-02-01T00:00:00Z" };
    expect(sortByPriority([...ordinary, hazard])[0].id).toBe("hazard");
  });

  it("uses deterministic tie breaks and bounded support", () => {
    expect(priorityScore({ severity: "low", reportCount: 1, ageHours: 50, slaFractionElapsed: 2 })).toBe(45);
    const base = { possibleCritical: false, severity: "medium" as const, reportCount: 1, ageHours: 0, slaFractionElapsed: 0 };
    expect(sortByPriority([{ ...base, id: "b", createdAt: "2026-01-02" }, { ...base, id: "a", createdAt: "2026-01-01" }]).map((x) => x.id)).toEqual(["a", "b"]);
  });
});

describe("fusion safeguards", () => {
  it("measures distance and caps candidates to the nearest three active compatible tickets", () => {
    expect(haversineMeters(0, 0, 0, 1)).toBeGreaterThan(111_000);
    const candidates = Array.from({ length: 5 }, (_, i) => ({ id: String(i), category: "pothole", latitude: 0, longitude: i / 10_000, status: "open", createdAt: "2026-01-01" }));
    candidates.push({ id: "closed", category: "pothole", latitude: 0, longitude: 0, status: "resolved", createdAt: "2026-02-01" });
    candidates.push({ id: "other", category: "garbage", latitude: 0, longitude: 0, status: "open", createdAt: "2026-02-01" });
    expect(selectFusionCandidates(candidates, { category: "pothole", latitude: 0, longitude: 0 })).toHaveLength(3);
  });

  it("requires more than proximity and sends uncertain evidence to review", () => {
    const proximityOnly = { distanceM: 2, visual: "different" as const, semanticSimilarity: 0, categoryCompatible: true, locationUsable: true, contradiction: false };
    expect(decideMatch(proximityOnly, null).decision).toBe("new_ticket");
    const uncertain = { ...proximityOnly, visual: "uncertain" as const, semanticSimilarity: 0.8, locationUsable: false };
    expect(decideMatch(uncertain, null).decision).toBe("review");
    const strong = { distanceM: 10, visual: "same" as const, semanticSimilarity: 0.6, categoryCompatible: true, locationUsable: true, contradiction: false };
    expect(decideMatch(strong, 0.6).decision).toBe("auto_link");
    expect(decideMatch(strong, 0.8).decision).toBe("review");
  });
});
