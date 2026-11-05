import { ResponsiveImage } from "@/components/content/responsive-image";
import { formatLabels } from "@/features/cms/model";
import { articleUrl, publicationDate, type PublicArticle } from "@/features/magazine/model";
import { Arrow } from "./site-shell";
export function ArticleCard({ article }: { article: PublicArticle }) {
  return (
    <article className={`magazine-card format-${article.format}`}>
      {article.cover && (
        <a href={articleUrl(article.slug)} tabIndex={-1} aria-hidden="true">
          <ResponsiveImage
            asset={article.cover}
            alt=""
            width={640}
            height={400}
            sizes="(max-width: 760px) 100vw, (max-width: 1100px) 50vw, 33vw"
          />
        </a>
      )}
      <div className="magazine-card-body">
        <div className="magazine-card-meta">
          <span>{article.category.name}</span>
          <span>{formatLabels[article.format]}</span>
        </div>
        {article.format === "patrocinado" && (
          <p className="sponsored-label">Contenido patrocinado · {article.sponsor?.name}</p>
        )}
        <h3>
          <a href={articleUrl(article.slug)}>{article.title}</a>
        </h3>
        <p>{article.excerpt}</p>
        <div className="magazine-card-bottom">
          <time dateTime={article.publishedAt}>{publicationDate(article.publishedAt)}</time>
          <span>
            {article.readingMinutes} min de lectura <Arrow />
          </span>
        </div>
      </div>
    </article>
  );
}
