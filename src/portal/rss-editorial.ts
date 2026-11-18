/** Deterministic editorial composition. No model, API or global synonym swapping. */
export const editorialGlossary = {
  organizer: [
    "En cuanto a la organización,",
    "Respecto a la entidad organizadora,",
    "En los datos de organización,",
    "Sobre la organización del evento,",
    "En el apartado de organización,",
    "Dentro de la convocatoria,",
    "En la información del organizador,",
    "Por lo que respecta a la organización,",
  ],
  exhibitors: [
    "En cuanto a los expositores,",
    "En el apartado de participación,",
    "Respecto a la cifra de expositores,",
    "Sobre los expositores anunciados,",
    "En los datos de participación,",
    "Dentro de las cifras del evento,",
    "En la información de expositores,",
    "Por lo que respecta a la participación,",
  ],
  production: [
    "En cuanto a la capacidad productiva,",
    "En el apartado de producción,",
    "Respecto a la capacidad anunciada,",
    "Sobre la capacidad de producción,",
    "En los datos de capacidad industrial,",
    "Dentro de las cifras de producción,",
    "En la información de fabricación,",
    "Por lo que respecta a la capacidad de planta,",
  ],

  attribution: [
    "Según la información de",
    "De acuerdo con lo publicado por",
    "Con base en los datos publicados por",
    "La información difundida por",
    "Los datos comunicados por",
    "La publicación de",
    "El reporte de",
    "La información recogida por",
  ],
  price: [
    "En materia de precio,",
    "En el apartado de precio,",
    "Respecto al precio anunciado,",
    "En cuanto al precio,",
    "Sobre el precio publicado,",
    "En la información de precio,",
    "Por lo que respecta al precio,",
    "Dentro de los datos de precio,",
  ],
  power: [
    "En el apartado mecánico,",
    "En cuanto a la potencia,",
    "Respecto a la potencia,",
    "En la ficha de potencia,",
    "Sobre el rendimiento declarado,",
    "Dentro de las cifras de potencia,",
    "En los datos de motorización,",
    "En materia de potencia,",
  ],
  torque: [
    "En cuanto al par motor,",
    "Respecto al torque,",
    "En la cifra de par,",
    "En el apartado de torque,",
    "Sobre el par declarado,",
    "En los datos de par motor,",
    "Dentro de las especificaciones de torque,",
    "En materia de par motor,",
  ],
  range: [
    "En cuanto a la autonomía,",
    "En el apartado de autonomía,",
    "Respecto a la distancia anunciada,",
    "Sobre la autonomía declarada,",
    "En los datos de autonomía,",
    "Dentro de las cifras de autonomía,",
    "Por lo que respecta a la autonomía,",
    "En materia de autonomía,",
  ],
  battery: [
    "En el apartado de batería,",
    "En cuanto a la batería,",
    "Respecto a la capacidad de batería,",
    "Sobre el almacenamiento de energía,",
    "En las cifras de batería,",
    "Dentro de la información de batería,",
    "En la ficha de batería,",
    "En los datos de capacidad de batería,",
  ],
  seats: [
    "En el interior,",
    "En cuanto a las plazas,",
    "Respecto a la capacidad de ocupantes,",
    "En el apartado de plazas,",
    "Sobre las plazas disponibles,",
    "Dentro de la configuración de plazas,",
    "En la información de ocupantes,",
    "En los datos del habitáculo,",
  ],
  investment: [
    "En materia de inversión,",
    "En el apartado de inversión,",
    "Respecto a los recursos anunciados,",
    "Sobre la inversión comunicada,",
    "En las cifras de inversión,",
    "En los datos de inversión,",
    "Dentro del anuncio de inversión,",
    "Por lo que respecta a la inversión,",
  ],
  jobs: [
    "En el apartado de empleo,",
    "En cuanto al empleo anunciado,",
    "Respecto a los puestos de trabajo,",
    "Sobre la cifra de empleos,",
    "En los datos de contratación,",
    "Dentro del anuncio de empleo,",
    "En materia de puestos de trabajo,",
    "Por lo que respecta a los empleos,",
  ],
  eventDate: [
    "En el calendario del evento,",
    "En cuanto a la fecha del evento,",
    "Respecto a la cita anunciada,",
    "Sobre la programación del evento,",
    "En los datos de la convocatoria,",
    "Dentro del calendario anunciado,",
    "En la información de fechas,",
    "Por lo que respecta al calendario,",
  ],
  eventVenue: [
    "En cuanto a la sede,",
    "En el apartado de ubicación,",
    "Respecto al lugar del evento,",
    "Sobre el recinto anunciado,",
    "En los datos de la sede,",
    "Dentro de la convocatoria,",
    "En la información del recinto,",
    "Por lo que respecta a la ubicación,",
  ],
} as const;
type Kind = Exclude<keyof typeof editorialGlossary, "attribution">;
type Fact = { kind: Kind; value: string; evidence: string; label: string };
const brands = [
  "Mercedes-Benz",
  "Volkswagen",
  "Stellantis",
  "Chevrolet",
  "Mitsubishi",
  "Lamborghini",
  "Koenigsegg",
  "Nissan",
  "Toyota",
  "Mazda",
  "Honda",
  "Ford",
  "Kia",
  "Hyundai",
  "Renault",
  "Peugeot",
  "Citroën",
  "Suzuki",
  "Subaru",
  "SEAT",
  "Cupra",
  "BMW",
  "Audi",
  "Porsche",
  "Volvo",
  "BYD",
  "Chirey",
  "Geely",
  "JAC",
  "MG",
  "GWM",
  "RAM",
  "Jeep",
  "Dodge",
  "Fiat",
  "Tesla",
  "Lexus",
  "Acura",
];
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const amount = String.raw`(?:hasta\s+)?\d[\d.,]*(?:\s*(?:millones|mil)(?:\s+de)?)?\s*(?:pesos mexicanos|pesos|MXN|USD|dólares|euros)`;
const patterns: Array<{ kind: Kind; pattern: RegExp; label: string }> = [
  {
    kind: "organizer",
    pattern:
      /(?:organizado por|organizada por)\s+((?:[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9-]*)(?:\s+(?:de|del|la|los|y|[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9-]*)){0,10})(?=[,.]|$)/g,
    label: "organización",
  },
  {
    kind: "exhibitors",
    pattern: /(?:contará con|reunirá|reúne)\s+(\d[\d.,]*\s+expositores)\b/gi,
    label: "expositores",
  },
  {
    kind: "production",
    pattern:
      /(?:capacidad de producción de|capacidad para producir)\s+(\d[\d.,]*\s+(?:vehículos|unidades)\s+(?:al año|anuales))\b/gi,
    label: "producción",
  },
  {
    kind: "price",
    pattern: new RegExp(
      String.raw`(?:precio inicial de|precio desde|precio de|cuesta)\s*([$€]?\s*${amount})`,
      "gi",
    ),
    label: "precio",
  },
  {
    kind: "power",
    pattern:
      /(?:potencia de|entrega|desarrolla|produce)\s*((?:hasta\s+)?\d[\d.,]*\s*(?:CV|hp|HP|caballos de fuerza|kW))\b/g,
    label: "potencia",
  },
  {
    kind: "torque",
    pattern: /(?:par de|torque de|par motor de)\s*((?:hasta\s+)?\d[\d.,]*\s*(?:Nm|N·m|lb-pie))\b/g,
    label: "par motor",
  },
  {
    kind: "range",
    pattern:
      /(?:autonomía de)\s*((?:hasta\s+)?\d[\d.,]*\s*(?:km|kilómetros)(?:\s+(?:según el ciclo|en ciclo|WLTP|EPA|NEDC|CLTC)(?:\s+(?:WLTP|EPA|NEDC|CLTC))?)?)/gi,
    label: "autonomía",
  },
  {
    kind: "battery",
    pattern:
      /(?:batería de|batería con capacidad de)\s*(\d[\d.,]*\s*kWh(?:\s+(?:útiles|brutos|netos))?)\b/g,
    label: "batería",
  },
  {
    kind: "seats",
    pattern: /(?:ofrece|dispone de|cuenta con)\s*([2-9]\s*(?:plazas|asientos))\b/g,
    label: "plazas",
  },
  {
    kind: "investment",
    pattern: new RegExp(String.raw`(?:inversión de|invierte)\s*([$€]?\s*${amount})`, "gi"),
    label: "inversión",
  },
  {
    kind: "jobs",
    pattern: /(?:genera|crea)\s*(\d[\d.,]*\s*(?:empleos|puestos de trabajo))\b/gi,
    label: "empleos",
  },
  {
    kind: "eventDate",
    pattern:
      /(?:se celebrará el|se realizará el|tendrá lugar el)\s*(\d{1,2}\s+de\s+[a-záéíóúñ]+\s+de\s+\d{4})/gi,
    label: "fecha del evento",
  },
  {
    kind: "eventVenue",
    pattern:
      /(?:se celebrará en|se realizará en|tendrá lugar en)\s+((?:el\s+)?(?:Centro|Salón|Autódromo|Recinto|Parque|Expo)[A-Za-zÁÉÍÓÚÑáéíóúñ0-9 -]{2,90})(?=[,.]|$)/g,
    label: "sede",
  },
];
const sentenceList = (paragraphs: string[]) =>
  paragraphs
    .flatMap((p) => p.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/u))
    .map((s) => s.trim())
    .filter(Boolean);
const forbidden =
  /\b(?:no|nunca|ni|quizá|podría|podria|rumor|rumores|estima|estimado|estimada|estimados|estimadas|aproximadamente|respectivamente|si|prevé|espera|podrá|podra|planea|proyecta|objetivo|sería|seria)\b|frente a|en comparación|mientras que|plazas adicionales|asientos adicionales|versión|variante|acabado|[“”«»"¿?]/i;
function subjectOf(title: string): string | null {
  const brand = brands.find((b) => new RegExp(`\\b${escape(b)}\\b`, "i").test(title));
  if (!brand) {
    const event = /^(?:(?:El|La)\s+)?((?:Salón|Expo|Exposición|Feria|Congreso)[^:–—]{5,90})[:–—]/
      .exec(title)?.[1]
      ?.trim();
    return event || null;
  }
  const index = title.toLowerCase().indexOf(brand.toLowerCase());
  const tail = title.slice(index + brand.length);
  const tokens = tail.trimStart().split(/\s+/);
  const modelParts: string[] = [];
  for (const token of tokens.slice(0, 3)) {
    if (
      !/^[A-Z0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9-]*$/.test(token) ||
      /^(México|Colombia|Brasil|Chile|Argentina|Latinoamérica|El|La|Los|Las|Presenta|Llega|Nuevo|Nueva)$/.test(
        token,
      )
    )
      break;
    modelParts.push(token);
  }
  const model = modelParts.join(" ");
  if (
    model &&
    !/^(México|Colombia|Brasil|Chile|Argentina|Latinoamérica|El|La|Los|Las)\b/.test(model)
  )
    return `${title.slice(index, index + brand.length)} ${model}`;
  return title.slice(index, index + brand.length);
}
function choose<T>(values: readonly T[], seed: number, offset: number): T {
  return values[(seed + offset * 17) % values.length]!;
}
function digest(text: string) {
  let hash = 2166136261;
  for (const c of text) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  return hash;
}
export function composeEditorial(input: {
  title: string;
  paragraphs: string[];
  sourceName: string;
  url: string;
}) {
  const subject = subjectOf(input.title);
  if (!subject) return null;
  const subjectPattern = new RegExp(`\\b${escape(subject)}\\b`, "i");
  const sentences = sentenceList(input.paragraphs).filter(
    (sentence) => subjectPattern.test(sentence) && !forbidden.test(sentence),
  );
  const scope = sentences.find((s) =>
    /\bMéxico\b|\bColombia\b|\bChile\b|\bArgentina\b|\bPerú(?=\W|$)|\bBrasil\b|Latinoamérica/i.test(
      s,
    ),
  );
  const market = scope?.match(
    /\bMéxico\b|\bColombia\b|\bChile\b|\bArgentina\b|\bPerú(?=\W|$)|\bBrasil\b|Latinoamérica/i,
  )?.[0];
  if (!market) return null;
  const facts: Fact[] = [];
  for (const sentence of sentences) {
    // A second named subject or contrast makes slot attribution ambiguous.
    const named = brands.flatMap((brand) => [
      ...sentence.matchAll(new RegExp(`\\b${escape(brand)}\\b`, "gi")),
    ]);
    if (
      named.length > 1 ||
      (brands.some((brand) => new RegExp(`\\b${escape(brand)}\\b`, "i").test(subject)) &&
        named.length !== 1)
    )
      continue;
    const countries =
      sentence.match(
        /\bMéxico\b|\bColombia\b|\bChile\b|\bArgentina\b|\bPerú(?=\W|$)|\bBrasil\b|Latinoamérica/gi,
      ) || [];
    if (countries.some((country) => country.toLowerCase() !== market.toLowerCase())) continue;
    for (const { kind, pattern, label } of patterns) {
      if (facts.some((f) => f.kind === kind)) continue;
      const matches = [...sentence.matchAll(new RegExp(pattern.source, pattern.flags))];
      if (matches.length !== 1 || !matches[0]?.[1]) continue;
      const value = matches[0][1].trim();
      if (
        kind === "range" &&
        (sentence.match(/\b(?:WLTP|EPA|NEDC|CLTC)\b/g) || []).some(
          (cycle) => !value.includes(cycle),
        )
      )
        continue;
      // Preserve evidence verbatim. Never substitute units, amounts, dates or names.
      if (sentence.includes(value)) facts.push({ kind, value, evidence: sentence, label });
    }
  }
  if (facts.length < 4) return null;
  const seed = digest(input.url),
    labels = facts.slice(0, 3).map((f) => f.label);
  const title = choose(
    [
      `${subject} en ${market}: ${labels.join(", ")}`,
      `${subject}: las cifras de ${labels[0]} y ${labels[1]} para ${market}`,
      `${subject} en ${market}: los datos de su ${labels[0]} y ${labels[1]}`,
      `${subject}: ${labels[0]} y ${labels[1]} en la información para ${market}`,
    ],
    seed,
    0,
  );
  const lead = choose(
    [
      `La información sobre ${subject} en ${market} detalla ${labels.join(", ")}. Los datos proceden de ${input.sourceName}.`,
      `${input.sourceName} publica datos de ${labels.join(", ")} sobre ${subject} en ${market}. Estos son los datos recogidos en esa información.`,
      `${subject} figura en la información de ${input.sourceName} para ${market}, que incluye datos de ${labels.join(", ")}.`,
      `El reporte de ${input.sourceName} sobre ${subject} en ${market} reúne cifras de ${labels.join(", ")}.`,
    ],
    seed,
    1,
  );
  const paragraphs = [lead];
  for (const [index, fact] of facts.entries()) {
    const prefix = choose(
      editorialGlossary[fact.kind],
      digest(`${input.url}:${fact.kind}`),
      index + 2,
    );
    const predicate: Record<Kind, string> = {
      organizer: `la organización d${/^(Salón|Expo|Exposición|Feria|Congreso)/.test(subject) ? `el ${subject}` : `el evento de ${subject}`} corresponde a ${fact.value}`,
      exhibitors: `la convocatoria de ${subject} recoge ${fact.value}`,
      production: `la capacidad productiva anunciada por ${subject} es de ${fact.value}`,
      price: `la cifra publicada para ${subject} es ${fact.value}`,
      power: `la potencia declarada para ${subject} es de ${fact.value}`,
      torque: `${subject} tiene un par anunciado de ${fact.value}`,
      range: `la autonomía declarada para ${subject} es de ${fact.value}`,
      battery: `la batería de ${subject} tiene una capacidad de ${fact.value}`,
      seats: `${subject} dispone de ${fact.value}`,
      investment: `la cifra comunicada para ${subject} es de ${fact.value}`,
      jobs: `el anuncio de ${subject} recoge ${fact.value}`,
      eventDate: `la fecha anunciada para ${/^(Salón|Expo|Exposición|Feria|Congreso)/.test(subject) ? `el ${subject}` : `el evento de ${subject}`} es el ${fact.value}`,
      eventVenue: `la sede anunciada para ${/^(Salón|Expo|Exposición|Feria|Congreso)/.test(subject) ? `el ${subject}` : `el evento de ${subject}`} es ${fact.value}`,
    };
    paragraphs.push(`${prefix} ${predicate[fact.kind]}.`);
  }
  const fingerprint = [subject, market, ...facts.map((f) => `${f.kind}:${f.value}`).sort()]
    .join("|")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return { title, summary: lead, paragraphs, facts, fingerprint, templateVersion: 1 };
}
