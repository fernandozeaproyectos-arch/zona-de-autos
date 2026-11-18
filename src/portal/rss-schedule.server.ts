// Server-only deployment policy. Activation explicitly authorized by the owner.
// Cron authentication and ingestion locking remain mandatory in the calling route.
export const scheduledRssMaxPublications = 5;
export const scheduledRssSourceIds = [111, 112, 126, 149, 150];
export const scheduledRssSourceFocus = "automotive-blogs-mexico-first";
const verifiedHosts = [
  "autodinamico.mx",
  "autosactual.mx",
  "www.autosactual.mx",
  "autodesign.mx",
  "autotest.com.ar",
  "parabrisas.perfil.com",
];
export function scheduledRssSettings(settings: Record<string, string | undefined>): Record<
  string,
  string | undefined
> & {
  NEWS_RSS_ENABLED: string;
  NEWS_RSS_ALLOWED_HOSTS: string;
} {
  return {
    ...settings,
    // Replaces the retired env-only activation, which was never configured in production.
    // Emergency stop is server-only and takes precedence over this deployment policy.
    NEWS_RSS_ENABLED: settings["NEWS_RSS_EMERGENCY_STOP"] === "true" ? "false" : "true",
    NEWS_RSS_ALLOWED_HOSTS: verifiedHosts.join(","),
  };
}
