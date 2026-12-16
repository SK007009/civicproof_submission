export const categoryLabels: Record<string, string> = {
  pothole: "Pothole", garbage: "Garbage", waterlogging: "Waterlogging", streetlight: "Streetlight",
  open_manhole: "Open manhole", live_wire: "Exposed live wire", other: "Other issue", uncertain: "Needs review",
};
export const statusLabels: Record<string, string> = {
  open: "Open", acknowledged: "Acknowledged", in_progress: "In progress", resolved: "Resolved", closed: "Closed",
};
export function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value));
}
export function slaText(due: string, resolvedAt?: string | null) {
  const minutes = Math.ceil((Date.parse(due) - (resolvedAt ? Date.parse(resolvedAt) : Date.now())) / 60_000);
  const absolute = Math.abs(minutes);
  const duration = absolute >= 60 ? `${Math.floor(absolute / 60)}h ${absolute % 60}m` : `${absolute}m`;
  return resolvedAt ? (minutes >= 0 ? `Resolved ${duration} before target` : `Resolved ${duration} after target`)
    : minutes >= 0 ? `${duration} remaining` : `${duration} overdue`;
}
export type PublicTicket = {
  id: string; category: string; severity: string; possibleCritical: boolean; latitude: number; longitude: number;
  status: string; slaDueAt: string; createdAt: string; resolvedAt: string | null; reportCount: number; demo: boolean;
};
