export function embedSource(
  mime: string,
  url: string,
): { provider: string; src: string; privacy: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port || u.search || u.hash)
    return null;
  if (
    mime === "video/youtube" &&
    u.hostname === "www.youtube-nocookie.com" &&
    /^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname)
  )
    return {
      provider: "YouTube",
      src: `${u.origin}${u.pathname}?autoplay=0&rel=0`,
      privacy: "https://policies.google.com/privacy",
    };
  if (
    mime === "video/vimeo" &&
    u.hostname === "player.vimeo.com" &&
    /^\/video\/[0-9]{1,12}$/.test(u.pathname)
  )
    return {
      provider: "Vimeo",
      src: `${u.origin}${u.pathname}?dnt=1&autoplay=0`,
      privacy: "https://vimeo.com/privacy",
    };
  return null;
}
