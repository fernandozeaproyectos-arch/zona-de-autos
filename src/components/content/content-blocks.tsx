import { ConsentVideo } from "./consent-video";
import { ResponsiveImage } from "./responsive-image";
import type { Block } from "@/features/cms/model";
import type { PublicMedia } from "@/features/magazine/model";
export function ContentBlocks({
  blocks,
  media,
  preview = false,
}: {
  blocks: Block[];
  media: PublicMedia[];
  preview?: boolean;
}) {
  let step = 0;
  return (
    <div className="content-blocks">
      {blocks.map((block, index) => {
        const heading = (text: string, secondary = false) =>
          preview ? (
            secondary ? (
              <h4>{text}</h4>
            ) : (
              <h3>{text}</h3>
            )
          ) : secondary ? (
            <h3>{text}</h3>
          ) : (
            <h2>{text}</h2>
          );
        switch (block.type) {
          case "paragraph":
            return <p key={index}>{block.text}</p>;
          case "heading":
            return <div key={index}>{heading(block.text, block.level === 3)}</div>;
          case "list":
            return (
              <ul key={index}>
                {block.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            );
          case "quote":
            return (
              <blockquote key={index}>
                <p>{block.text}</p>
                {block.attribution && <cite>{block.attribution}</cite>}
              </blockquote>
            );
          case "qa":
            return (
              <section key={index} className="interview-answer">
                <span className="content-label">PREGUNTA</span>
                {heading(block.question)}
                <p>{block.answer}</p>
              </section>
            );
          case "step":
            step++;
            return (
              <section key={index} className="guide-step">
                <span className="step-number" aria-label={`Paso ${step}`}>
                  {String(step).padStart(2, "0")}
                </span>
                <div>
                  {heading(block.title)}
                  <p>{block.text}</p>
                </div>
              </section>
            );
          case "ranking":
            return (
              <ol key={index} className="content-ranking">
                {block.items.map((item, i) => (
                  <li key={i}>
                    {heading(item.title)}
                    <p>{item.text}</p>
                  </li>
                ))}
              </ol>
            );
          case "comparison":
            return (
              <div
                key={index}
                className="comparison-scroll"
                tabIndex={0}
                role="region"
                aria-label={`Tabla: ${block.caption}`}
              >
                <table>
                  <caption>{block.caption}</caption>
                  <thead>
                    <tr>
                      {block.columns.map((column, i) => (
                        <th key={i} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, i) => (
                      <tr key={i}>
                        {row.map((cell, j) =>
                          j === 0 ? (
                            <th key={j} scope="row">
                              {cell}
                            </th>
                          ) : (
                            <td key={j}>{cell}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "image":
          case "video": {
            const asset = media.find((item) => item.id === block.mediaId);
            if (!asset) return <p key={index}>Este medio no está disponible.</p>;
            return (
              <figure key={index}>
                {block.type === "image" ? (
                  <ResponsiveImage asset={asset} sizes="(max-width: 760px) 100vw, 760px" />
                ) : (
                  <ConsentVideo asset={asset} />
                )}
                <figcaption>
                  {asset.attribution} · {asset.license}
                </figcaption>
              </figure>
            );
          }
        }
      })}
    </div>
  );
}
