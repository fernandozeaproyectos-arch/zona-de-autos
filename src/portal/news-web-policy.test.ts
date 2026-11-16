import { describe, expect, it } from "vitest";
import {
  discoverStories,
  extractStory,
  validateEdition,
  newsIntervalMinutes,
} from "./news-web-policy";

describe("web news, without RSS", () => {
  it("discovers same-site article links and excludes feeds and navigation", () => {
    expect(
      discoverStories(
        '<a href="/news/new-electric-car-announced">A new electric car has been announced</a><a href="/feed.xml">Latest news and updates for cars</a><a href="https://other.com/a-new-electric-car">A new electric car has been announced</a>',
        "https://cars.example.com/",
      ),
    ).toEqual(["https://cars.example.com/news/new-electric-car-announced"]);
  });
  it("requires a verifiable recent publication date", () => {
    const story = {
      "@type": "NewsArticle",
      headline: "New electric vehicle battery announced",
      datePublished: "2026-11-16T09:00:00Z",
      description: "Verified specifications from the manufacturer's announcement. ".repeat(4),
      image: "/car.jpg",
    };
    const page = `<script type="application/ld+json">${JSON.stringify(story)}</script>`;
    expect(
      extractStory(page, "https://cars.example.com/story", Date.parse("2026-11-16T10:00:00Z"))
        ?.image,
    ).toBe("https://cars.example.com/car.jpg");
    expect(
      extractStory(page, "https://cars.example.com/story", Date.parse("2026-12-16T10:00:00Z")),
    ).toBeNull();
    expect(
      extractStory(
        '<meta property="og:title" content="New battery announced">',
        "https://cars.example.com/story",
      ),
    ).toBeNull();
  });
  it("rejects incomplete AI output rather than publishing invented fallback news", () => {
    expect(() => validateEdition({ es: { title: "Test" } })).toThrow();
    const edition = {
      title: "New battery development announced",
      summary: "A manufacturer has announced a new battery development.",
      paragraphs: [
        "The announcement describes a new battery development for future vehicles.",
        "Further details should be checked in the original manufacturer's announcement.",
      ],
    };
    expect(validateEdition({ es: edition, en: edition, pt: edition })["es"]?.title).toBe(
      edition.title,
    );
    expect(newsIntervalMinutes).toBe(30);
  });
});
