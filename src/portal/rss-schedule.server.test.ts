import { describe, it, expect } from "vitest";
import { scheduledRssSettings, scheduledRssSourceIds } from "./rss-schedule.server";
describe("authorized persistent RSS deployment policy", () => {
  it("enables recurring ingestion even with the retired disabled environment configuration", () => {
    const result = scheduledRssSettings({ NEWS_RSS_ENABLED: "false" });
    expect(result.NEWS_RSS_ENABLED).toBe("true");
    expect(result.NEWS_RSS_ALLOWED_HOSTS.split(",")).toContain("autosactual.mx");
    expect(scheduledRssSourceIds).toContain(112);
    expect(new Set(scheduledRssSourceIds).size).toBe(9);
  });
  it("honors the emergency stop and preserves server credentials without adding them to policy", () => {
    const result = scheduledRssSettings({ NEWS_RSS_EMERGENCY_STOP: "true", SERVER_VALUE: "test" });
    expect(result.NEWS_RSS_ENABLED).toBe("false");
    expect(result["SERVER_VALUE"]).toBe("test");
  });
});
