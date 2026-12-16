import sharp from "sharp";
import * as ExifReader from "exifreader";
import { haversineMeters } from "../algorithms";

const dctCosines = Array.from({ length: 32 }, (_, frequency) =>
  Array.from({ length: 32 }, (_, position) => Math.cos((Math.PI * (2 * position + 1) * frequency) / 64)),
);

export async function perceptualHash(bytes: Buffer) {
  const { data } = await sharp(bytes, { failOn: "error", limitInputPixels: 20_000_000 })
    .resize(32, 32, { fit: "fill" })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rowTransform = new Float64Array(32 * 32);
  for (let y = 0; y < 32; y += 1) {
    for (let u = 0; u < 32; u += 1) {
      let sum = 0;
      for (let x = 0; x < 32; x += 1) sum += data[y * 32 + x] * dctCosines[u][x];
      rowTransform[y * 32 + u] = sum;
    }
  }
  const low = new Array<number>(64);
  for (let v = 0; v < 8; v += 1) {
    for (let u = 0; u < 8; u += 1) {
      let sum = 0;
      for (let y = 0; y < 32; y += 1) sum += rowTransform[y * 32 + u] * dctCosines[v][y];
      const scale = (frequency: number) => frequency === 0 ? Math.sqrt(1 / 32) : Math.sqrt(2 / 32);
      low[v * 8 + u] = sum * scale(u) * scale(v);
    }
  }
  const medianValues = low.slice(1).sort((a, b) => a - b);
  const median = medianValues[Math.floor(medianValues.length / 2)];
  const bits = low.map((value) => value > median ? "1" : "0").join("");
  return Array.from({ length: 16 }, (_, index) => parseInt(bits.slice(index * 4, index * 4 + 4), 2).toString(16)).join("");
}

export function hammingDistance64(first: string, second: string) {
  if (!/^[a-f0-9]{16}$/i.test(first) || !/^[a-f0-9]{16}$/i.test(second)) {
    throw new Error("Expected two 64-bit hexadecimal hashes.");
  }
  let count = 0;
  for (let index = 0; index < 16; index += 1) {
    let nibble = parseInt(first[index], 16) ^ parseInt(second[index], 16);
    while (nibble) {
      count += 1;
      nibble &= nibble - 1;
    }
  }
  return count;
}

export type ImageMetadata = {
  gpsLatitude: number | null;
  gpsLongitude: number | null;
  capturedAt: string | null;
  state: "present" | "absent" | "unreadable";
};

export function extractImageMetadata(bytes: Buffer): ImageMetadata {
  try {
    const tags = ExifReader.load(bytes, { expanded: true });
    const gps = tags.gps;
    const lat = typeof gps?.Latitude === "number" ? gps.Latitude : null;
    const lng = typeof gps?.Longitude === "number" ? gps.Longitude : null;
    const rawDate = tags.exif?.DateTimeOriginal?.description;
    const rawOffset = tags.exif?.OffsetTimeOriginal?.description;
    const match = typeof rawDate === "string" ? rawDate.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})$/) : null;
    const hasTimezone = typeof rawOffset === "string" && /^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(rawOffset);
    const capturedAt = match && hasTimezone ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}${rawOffset}` : null;
    const hasUseful = lat !== null && lng !== null || capturedAt !== null;
    return { gpsLatitude: lat, gpsLongitude: lng, capturedAt, state: hasUseful ? "present" : "absent" };
  } catch (error) {
    return { gpsLatitude: null, gpsLongitude: null, capturedAt: null,
      state: error instanceof ExifReader.errors.MetadataMissingError ? "absent" : "unreadable" };
  }
}

export function integrityReasons(input: {
  reused: boolean;
  hashDistance: number | null;
  metadata: ImageMetadata;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  submittedAt?: Date;
}) {
  const reasons: Array<{ code: string; strength: "informational" | "review" | "high"; details: Record<string, unknown> }> = [];
  if (input.reused) reasons.push({ code: "EXACT_REUSE", strength: "review", details: { sameBytes: true } });
  if (input.hashDistance !== null && input.hashDistance <= 8) reasons.push({ code: "NEAR_REUSE", strength: "review", details: { hammingDistance: input.hashDistance, threshold: 8 } });
  if (input.metadata.state === "absent") reasons.push({ code: "EXIF_ABSENT", strength: "informational", details: { interpretation: "unknown; not evidence of fraud" } });
  if (input.metadata.state === "unreadable") reasons.push({ code: "EXIF_UNKNOWN", strength: "informational", details: { interpretation: "metadata could not be read" } });
  if (input.metadata.gpsLatitude !== null && input.metadata.gpsLongitude !== null) {
    const distanceM = haversineMeters(input.latitude, input.longitude, input.metadata.gpsLatitude, input.metadata.gpsLongitude);
    const thresholdM = Math.max(100, 2 * (input.accuracyM ?? 50));
    if (distanceM > thresholdM) reasons.push({ code: "EXIF_GPS_MISMATCH", strength: "review", details: { distanceM: Math.round(distanceM), thresholdM: Math.round(thresholdM) } });
  }
  if (input.metadata.capturedAt) {
    const captured = Date.parse(input.metadata.capturedAt);
    const submitted = (input.submittedAt ?? new Date()).getTime();
    const ageDays = (submitted - captured) / 86_400_000;
    if (captured - submitted > 10 * 60_000 || ageDays > 365) reasons.push({ code: "EXIF_TIME_ODD", strength: "review", details: { ageDays: Math.round(ageDays) } });
  }
  return reasons;
}
