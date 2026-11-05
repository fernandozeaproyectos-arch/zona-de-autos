export const editorialAreas = [
  {
    id: "noticias",
    name: "Noticias",
    description: "La actualidad del mundo del automóvil, con contexto y perspectiva.",
    label: "Actualidad",
  },
  {
    id: "nuevos-modelos",
    name: "Nuevos modelos",
    description: "Diseño, novedades y lo que viene en el camino.",
    label: "Lanzamientos",
  },
  {
    id: "pruebas-y-comparativas",
    name: "Pruebas y comparativas",
    description: "Una mirada a fondo para tomar mejores decisiones.",
    label: "Al volante",
  },
  {
    id: "tecnologia",
    name: "Tecnología",
    description: "Las ideas que están transformando nuestra forma de movernos.",
    label: "Innovación",
  },
  {
    id: "cultura",
    name: "Cultura",
    description: "Historias, personas e iconos que trascienden el asfalto.",
    label: "Pasión",
  },
  {
    id: "guias",
    name: "Guías",
    description: "Información práctica para cada etapa de tu vida al volante.",
    label: "Esenciales",
  },
  {
    id: "estilo-de-vida",
    name: "Estilo de vida",
    description: "Rutas, experiencias y nuevas maneras de disfrutar el viaje.",
    label: "Más allá del auto",
  },
  {
    id: "zona-interactiva",
    name: "Zona interactiva",
    description:
      "Un espacio para explorar. Las herramientas se anunciarán cuando estén disponibles.",
    label: "Explora",
  },
] as const;

export function searchAreas(query: string) {
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("es");
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  return editorialAreas.filter((area) =>
    terms.every((term) =>
      normalize(`${area.name} ${area.label} ${area.description}`).includes(term),
    ),
  );
}
