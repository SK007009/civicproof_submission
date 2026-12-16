import { describe, expect, it } from "vitest";
import { submitReportSchema } from "../src/lib/civicproof-types";

const valid = {
  requestId: "6ba7b810-9dad-41d1-80b4-00c04fd430c8", latitude: "19.076", longitude: "72.8777",
  accuracyM: null, locationSource: "manual", note: "रस्त्यावर खड्डा आहे", locale: "mr-IN",
  selectedCategory: "pothole", consent: "true",
};
describe("citizen report validation", () => {
  it("preserves Unicode notes and manual location without invented accuracy", () => {
    const result = submitReportSchema.parse(valid);
    expect(result.note).toBe(valid.note);
    expect(result.latitude).toBe(19.076);
    expect(result.accuracyM).toBeNull();
  });
  it("rejects missing, blank and out-of-range locations and missing consent", () => {
    for (const latitude of [null, "", "  ", "91", "not a number"]) {
      expect(submitReportSchema.safeParse({ ...valid, latitude }).success).toBe(false);
    }
    expect(submitReportSchema.safeParse({ ...valid, consent: "false" }).success).toBe(false);
    expect(submitReportSchema.safeParse({ ...valid, locationSource: "device" }).success).toBe(false);
    expect(submitReportSchema.safeParse({ ...valid, note: "x".repeat(501) }).success).toBe(false);
  });
});
