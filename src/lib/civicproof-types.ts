import { z } from "zod";

export const categories = [
  "pothole",
  "garbage",
  "waterlogging",
  "streetlight",
  "open_manhole",
  "live_wire",
  "other",
  "uncertain",
] as const;

export const citizenCategories = categories.filter(
  (category) => category !== "uncertain",
);

export const categorySchema = z.enum(categories);
export const citizenCategorySchema = z.enum(citizenCategories);
export const severitySchema = z.enum([
  "critical",
  "high",
  "medium",
  "low",
  "uncertain",
]);

export const classificationSchema = z.object({
  issueAlignment: z.enum(["matches", "conflicts", "uncertain"]).default("uncertain"),
  category: categorySchema,
  severity: severitySchema,
  confidenceBand: z.enum(["high", "medium", "low"]),
  summary: z.string().trim().min(1).max(280),
  reasoning: z.string().trim().min(1).max(400),
  sceneTags: z.array(z.string().trim().min(1).max(48)).max(8),
  hazardIndicators: z
    .array(z.enum(["open_manhole", "live_wire", "flooding", "none"]))
    .max(4),
});

export type Classification = z.infer<typeof classificationSchema>;

const formNumber = z.string().trim().min(1).transform(Number).pipe(z.number().finite());

export const submitReportSchema = z.object({
  requestId: z.string().uuid(),
  latitude: formNumber.pipe(z.number().min(-90).max(90)),
  longitude: formNumber.pipe(z.number().min(-180).max(180)),
  accuracyM: z
    .union([formNumber.pipe(z.number().min(0).max(100_000)), z.null()])
    .optional()
    .default(null),
  locationSource: z.enum(["device", "manual"]),
  note: z.string().max(500),
  locale: z.string().trim().max(24).optional().default("en"),
  selectedCategory: citizenCategorySchema.nullable().optional().default(null),
  consent: z.literal("true"),
}).refine((data) => data.locationSource !== "device" || data.accuracyM !== null, {
  message: "Device location requires an accuracy reading.",
});

export type ReportReceipt = {
  evidenceScore?: { score: number; reasons: string[] };
  reportId: string;
  ticketId: string;
  category: (typeof categories)[number];
  severity: (typeof severitySchema.options)[number];
  possibleCritical: boolean;
  classifierStatus: "complete" | "uncertain" | "failed";
  summary: string | null;
  reason: string;
  alreadyReported: boolean;
};
