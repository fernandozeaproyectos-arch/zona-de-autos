import type { PublicMedia } from "@/features/magazine/model";
import { variantSchema } from "@/features/seo/media";
export function ResponsiveImage({
  asset,
  alt = asset.alt,
  priority = false,
  width = 1200,
  height = 750,
  sizes = "(max-width: 760px) 100vw, 1200px",
}: {
  asset: PublicMedia;
  alt?: string;
  priority?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
}) {
  const variants = (asset.responsiveVariants ?? []).filter(
    (v) => variantSchema.safeParse(v).success,
  );
  const sets = (mime: string) =>
    variants
      .filter((v) => v.mimeType === mime)
      .sort((a, b) => a.width - b.width)
      .map((v) => `${new URL(v.url).href.replace(/,/g, "%2C")} ${v.width}w`)
      .join(", ");
  const fallbacks = variants.filter((v) => v.mimeType === asset.mimeType);
  if (asset.width && !fallbacks.some((v) => v.width === asset.width))
    fallbacks.push({
      url: asset.url,
      width: asset.width,
      height: asset.height ?? height,
      mimeType: asset.mimeType as (typeof fallbacks)[number]["mimeType"],
    });
  const fallbackSet = fallbacks
    .sort((a, b) => a.width - b.width)
    .map((v) => `${new URL(v.url).href.replace(/,/g, "%2C")} ${v.width}w`)
    .join(", ");
  return (
    <picture>
      {["image/avif", "image/webp"]
        .filter((type) => type !== asset.mimeType && sets(type))
        .map((type) => (
          <source key={type} type={type} srcSet={sets(type)} sizes={sizes} />
        ))}
      <img
        src={asset.url}
        alt={alt}
        width={asset.width ?? width}
        height={asset.height ?? height}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        style={
          !asset.width || !asset.height
            ? { aspectRatio: `${width} / ${height}`, objectFit: "contain" }
            : undefined
        }
        {...(fallbackSet ? { srcSet: fallbackSet, sizes } : {})}
      />
    </picture>
  );
}
