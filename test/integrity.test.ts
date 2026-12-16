import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { extractImageMetadata, hammingDistance64, integrityReasons, perceptualHash } from "../src/lib/server/integrity";

describe("evidence integrity signals", () => {
  it("counts 64-bit Hamming distance and rejects malformed hashes", () => {
    expect(hammingDistance64("0000000000000000", "000000000000000f")).toBe(4);
    expect(() => hammingDistance64("short", "0000000000000000")).toThrow();
  });

  it("treats missing EXIF as informational and never fraud", () => {
    const reasons = integrityReasons({ reused: false, hashDistance: null, metadata: extractImageMetadata(Buffer.from("not an image")), latitude: 20, longitude: 78, accuracyM: null });
    expect(reasons.map((reason) => reason.code)).toContain("EXIF_UNKNOWN");
    expect(reasons.some((reason) => reason.strength === "high")).toBe(false);
  });

  it("flags exact and near reuse for review rather than declaring fraud", () => {
    const reasons = integrityReasons({ reused: true, hashDistance: 5, metadata: { gpsLatitude: 20, gpsLongitude: 78, capturedAt: null, state: "present" }, latitude: 20, longitude: 78, accuracyM: null });
    expect(reasons.map((reason) => reason.code)).toEqual(expect.arrayContaining(["EXACT_REUSE", "NEAR_REUSE"]));
    expect(reasons.every((reason) => reason.strength !== "high")).toBe(true);
  });

  it("recognizes a resized and recompressed synthetic image", async () => {
    const original = await readFile("test/fixtures/synthetic-pothole.jpg");
    expect(extractImageMetadata(original).state).toBe("absent");
    const resized = await sharp(original).resize(512).jpeg({ quality: 60 }).toBuffer();
    const distance = hammingDistance64(await perceptualHash(original), await perceptualHash(resized));
    expect(distance).toBeLessThanOrEqual(8);
  });

  it("flags a location mismatch without labelling it fraud", () => {
    const reasons = integrityReasons({ reused: false, hashDistance: null, metadata: { gpsLatitude: 20.01, gpsLongitude: 78, capturedAt: null, state: "present" }, latitude: 20, longitude: 78, accuracyM: 10 });
    expect(reasons).toMatchObject([{ code: "EXIF_GPS_MISMATCH", strength: "review" }]);
  });
});
