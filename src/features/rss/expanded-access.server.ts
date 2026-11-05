import { normalizeFeedUrl } from "./model.ts";
export interface ExpandedGrant {
  origin: string;
  termsUrl: string;
  evidence: string;
  expiresAt: string;
  allowedPaths: string[];
  allowFacts: boolean;
  summaryLimit: number;
}
export interface RobotsDecision {
  url: string;
  userAgent: "ZonaDeAutosRSS/1.0";
  checkedAt: string;
  allowed: boolean;
}
export interface ExpandedRequest {
  url: string;
  grant: ExpandedGrant | null;
  robots: RobotsDecision | null;
  paywall: "present" | "absent" | "unknown";
}
// An access decision is not a downloader. No operational adapter is configured.
export function assessExpandedAccess(request: ExpandedRequest, now = new Date()): string {
  let url: URL;
  try {
    url = new URL(normalizeFeedUrl(request.url));
  } catch {
    return "invalid_url";
  }
  const grant = request.grant;
  if (
    !grant ||
    grant.origin !== url.origin ||
    !grant.evidence.trim() ||
    !grant.allowFacts ||
    !Number.isFinite(Date.parse(grant.expiresAt)) ||
    Date.parse(grant.expiresAt) <= now.getTime()
  )
    return "permission_required";
  try {
    normalizeFeedUrl(grant.termsUrl);
  } catch {
    return "terms_required";
  }
  if (!grant.allowedPaths.includes(url.pathname + url.search)) return "path_not_authorized";
  if (!Number.isInteger(grant.summaryLimit) || grant.summaryLimit < 0 || grant.summaryLimit > 1000)
    return "invalid_limit";
  const robots = request.robots;
  if (
    !robots ||
    robots.url !== url.href ||
    robots.userAgent !== "ZonaDeAutosRSS/1.0" ||
    !Number.isFinite(Date.parse(robots.checkedAt)) ||
    Date.parse(robots.checkedAt) > now.getTime() ||
    now.getTime() - Date.parse(robots.checkedAt) > 900000
  )
    return "robots_required";
  if (!robots.allowed) return "robots_denied";
  if (request.paywall !== "absent") return "restricted_access";
  return "adapter_not_configured";
}
export type ExpandedResult =
  | { status: "blocked"; reason: string }
  | {
      status: "extracted";
      summary: string;
      facts: {
        claim: string;
        sourceUrl: string;
        sourcePublishedAt: string | null;
        observedAt: string;
      }[];
    };
export interface ExpandedContentAdapter {
  // Future adapters must enforce server-side grants/robots and bounded output;
  // never return a full article body. This phase supplies only the blocked adapter.
  extract(request: ExpandedRequest): Promise<ExpandedResult>;
}
export const unavailableExpandedAdapter: ExpandedContentAdapter = {
  async extract(request) {
    return { status: "blocked", reason: assessExpandedAccess(request) };
  },
};
