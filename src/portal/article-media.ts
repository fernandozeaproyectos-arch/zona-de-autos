export type ArticleMedia = { type: "image" | "video" | "embed"; url: string; caption?: string };
export function articleMedia(body: string | null): ArticleMedia[] {
  try {
    const value: unknown = JSON.parse(body || "{}");
    if (!value || typeof value !== "object" || !("media" in value) || !Array.isArray(value.media))
      return [];
    return value.media.filter((item): item is ArticleMedia => {
      if (
        !item ||
        typeof item !== "object" ||
        !["image", "video", "embed"].includes(item.type) ||
        typeof item.url !== "string"
      )
        return false;
      try {
        const u = new URL(item.url);
        if (u.protocol !== "https:" || u.username || u.password) return false;
        if (
          item.type === "embed" &&
          !(
            (u.hostname === "www.youtube-nocookie.com" &&
              /^\/embed\/[\w-]{11}$/.test(u.pathname)) ||
            (u.hostname === "player.vimeo.com" && /^\/video\/\d+$/.test(u.pathname))
          )
        )
          return false;
        return !item.caption || typeof item.caption === "string";
      } catch {
        return false;
      }
    });
  } catch {
    return [];
  }
}
