export type Severity = "critical" | "high" | "medium" | "low" | "uncertain";

export function slaHours(severity: Severity, possibleCritical: boolean) {
  if (possibleCritical || severity === "critical") return 2;
  if (severity === "high" || severity === "uncertain") return 8;
  return severity === "medium" ? 24 : 48;
}

export function canTransition(from: string, to: string) {
  const transitions: Record<string, string[]> = { open: ["acknowledged"], acknowledged: ["in_progress"], in_progress: ["resolved"], resolved: ["open"] };
  return transitions[from]?.includes(to) ?? false;
}
export type PriorityInput = {
  id: string;
  possibleCritical: boolean;
  severity: Severity;
  reportCount: number;
  ageHours: number;
  slaFractionElapsed: number;
  createdAt: string;
};

const severityBase: Record<Severity, number> = {
  critical: 100,
  high: 60,
  medium: 35,
  low: 10,
  uncertain: 25,
};

export function priorityScore(input: Pick<PriorityInput, "severity" | "reportCount" | "ageHours" | "slaFractionElapsed">) {
  const support = Math.min(15, 3 * Math.floor(Math.log2(Math.max(1, input.reportCount))));
  const age = Math.min(15, Math.max(0, input.ageHours));
  const urgency = Math.min(20, Math.max(0, input.slaFractionElapsed) * 20);
  return severityBase[input.severity] + support + age + urgency;
}

export function sortByPriority<T extends PriorityInput>(tickets: readonly T[]): T[] {
  return [...tickets].sort((a, b) => {
    if (a.possibleCritical !== b.possibleCritical) return a.possibleCritical ? -1 : 1;
    const scoreDifference = priorityScore(b) - priorityScore(a);
    if (scoreDifference !== 0) return scoreDifference;
    const ageDifference = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return ageDifference || a.id.localeCompare(b.id);
  });
}

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export type FusionCandidate = {
  id: string;
  category: string;
  latitude: number;
  longitude: number;
  status: string;
  createdAt: string;
  version?: number;
};

export function selectFusionCandidates(
  candidates: readonly FusionCandidate[],
  report: { category: string; latitude: number; longitude: number },
  limit = 3,
) {
  return candidates
    .filter((candidate) => candidate.status !== "resolved" && candidate.status !== "closed")
    .map((candidate) => ({ candidate, distanceM: haversineMeters(report.latitude, report.longitude, candidate.latitude, candidate.longitude) }))
    .filter(({ candidate, distanceM }) => candidate.category === report.category && distanceM <= 50)
    .sort((a, b) => a.distanceM - b.distanceM || Date.parse(b.candidate.createdAt) - Date.parse(a.candidate.createdAt) || a.candidate.id.localeCompare(b.candidate.id))
    .slice(0, Math.max(0, Math.min(3, limit)));
}

export type MatchEvidence = {
  distanceM: number;
  visual: "same" | "uncertain" | "different";
  semanticSimilarity: number;
  categoryCompatible: boolean;
  locationUsable: boolean;
  contradiction: boolean;
};

export function scoreMatch(evidence: MatchEvidence) {
  const distanceCloseness = Math.max(0, Math.min(1, 1 - evidence.distanceM / 50));
  const visualScore = evidence.visual === "same" ? 1 : evidence.visual === "uncertain" ? 0.4 : 0;
  const semanticScore = Math.max(0, Math.min(1, evidence.semanticSimilarity));
  return 0.25 * distanceCloseness + 0.5 * visualScore + 0.25 * semanticScore;
}

export function decideMatch(evidence: MatchEvidence, nextBestScore: number | null) {
  const score = scoreMatch(evidence);
  const uniqueBest = nextBestScore === null || score - nextBestScore >= 0.1;
  if (evidence.distanceM <= 50 && evidence.categoryCompatible && evidence.locationUsable && evidence.visual === "same" && evidence.semanticSimilarity > 0 && !evidence.contradiction && score >= 0.75 && uniqueBest) {
    return { decision: "auto_link" as const, score, reason: "Strong visual and semantic agreement at a usable nearby location." };
  }
  if (evidence.distanceM <= 50 && evidence.categoryCompatible && !evidence.contradiction && score >= 0.45) {
    return { decision: "review" as const, score, reason: evidence.locationUsable ? "Nearby compatible evidence is plausible but needs officer review." : "Location accuracy is insufficient for automatic linking; review the candidate." };
  }
  return { decision: "new_ticket" as const, score, reason: "No sufficiently supported match was found." };
}
