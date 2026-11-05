import { z } from "zod";
const https = z
  .string()
  .url()
  .max(2048)
  .refine((v) => {
    const u = new URL(v);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !Array.from(u.searchParams.keys()).some((k) =>
        /^(token|secret|password|api_key|signature)$/i.test(k),
      )
    );
  })
  .transform((v) => new URL(v).href);
export const variantSchema = z
  .object({
    url: https,
    width: z.number().int().min(1).max(16000),
    height: z.number().int().min(1).max(16000),
    mimeType: z.enum(["image/avif", "image/webp", "image/jpeg", "image/png"]),
  })
  .strict();
export const mediaDimensionsSchema = z
  .object({
    width: z.number().int().min(1).max(16000).optional(),
    height: z.number().int().min(1).max(16000).optional(),
    responsiveVariants: z.array(variantSchema).max(8).optional(),
  })
  .superRefine((d, c) => {
    if ((d.width === undefined) !== (d.height === undefined))
      c.addIssue({ code: "custom", message: "Indica ancho y alto juntos." });
    if (d.responsiveVariants?.length && (!d.width || !d.height))
      c.addIssue({
        code: "custom",
        message: "Las variantes requieren dimensiones de la imagen original.",
      });
    const keys = new Set<string>();
    for (const v of d.responsiveVariants ?? []) {
      const key = `${v.mimeType}:${v.width}`;
      if (keys.has(key))
        c.addIssue({ code: "custom", message: "Ancho/formato de variante repetido." });
      keys.add(key);
      if (
        d.width &&
        d.height &&
        (v.width > d.width ||
          Math.abs(v.width / v.height - d.width / d.height) > 0.02 * (d.width / d.height))
      )
        c.addIssue({
          code: "custom",
          message: "Las variantes deben mantener proporción y no superar el ancho original.",
        });
    }
  });
export type ImageVariant = z.infer<typeof variantSchema>;
