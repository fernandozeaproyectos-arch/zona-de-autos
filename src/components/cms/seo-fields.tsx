import { useId } from "react";
import type { SeoMetadata } from "@/features/seo/model";
export function SeoFields({
  value = {},
  images,
  onChange,
}: {
  value?: SeoMetadata | undefined;
  images: { id: string; label: string }[];
  onChange: (next: SeoMetadata) => void;
}) {
  const titleHelp = useId();
  return (
    <fieldset>
      <legend>SEO y vista social</legend>
      <label>
        Título para buscadores
        <input
          aria-label="Título para buscadores"
          aria-describedby={titleHelp}
          maxLength={80}
          value={value.title ?? ""}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
        />
        <span id={titleHelp} className="cms-help">
          Vacío usa el título editorial. No cambia el encabezado visible.
        </span>
      </label>
      <label>
        Descripción para buscadores
        <textarea
          aria-label="Descripción para buscadores"
          maxLength={200}
          value={value.description ?? ""}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
      </label>
      <label>
        Imagen social
        <select
          aria-label="Imagen social"
          value={value.socialMediaId ?? ""}
          onChange={(e) => {
            const next = { ...value };
            if (e.target.value) next.socialMediaId = e.target.value;
            else delete next.socialMediaId;
            onChange(next);
          }}
        >
          <option value="">Usar portada o primera imagen verificada</option>
          {images.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.excludeFromIndex ?? false}
          onChange={(e) => onChange({ ...value, excludeFromIndex: e.target.checked })}
        />
        Excluir esta revisión de buscadores
      </label>
      <p className="cms-help">
        Se guarda como parte de la revisión y requiere su aprobación habitual. No oculta la página a
        lectores ni reemplaza los permisos editoriales. Desarrollo y staging permanecen sin
        indexación.
      </p>
    </fieldset>
  );
}
