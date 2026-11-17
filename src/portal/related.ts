import { type Article, inSection, sectionNames } from "./model";
const ignored = new Set(
  "para como este esta estos estas sobre entre desde hasta tiene nuevo nueva nuevos nuevas noticia noticias según porque pero que del las los una uno unos unas con por más sus sin".split(
    " ",
  ),
);
const words = (article: Article) =>
  new Set(
    `${article.title_es} ${article.summary_es}`
      .toLocaleLowerCase("es")
      .match(/[\p{L}\p{N}]{4,}/gu)
      ?.filter((word) => !ignored.has(word)) || [],
  );
export function relatedArticles(article: Article, candidates: Article[], limit = 4): Article[] {
  const terms = words(article);
  const sections = Object.keys(sectionNames).filter((section) => inSection(article, section));
  const seen = new Set<number>([article.id]);
  return candidates
    .filter((candidate) => {
      if (seen.has(candidate.id) || candidate.url === article.url) return false;
      seen.add(candidate.id);
      return true;
    })
    .map((candidate, order) => ({
      candidate,
      order,
      score:
        [...words(candidate)].filter((word) => terms.has(word)).length +
        sections.filter((section) => inSection(candidate, section)).length * 3,
    }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((item) => item.candidate);
}
