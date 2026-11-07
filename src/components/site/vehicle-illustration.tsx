import { useId } from "react";

/** Original decorative artwork: no real model, price or availability is represented. */
export function VehicleIllustration() {
  const prefix = useId().replace(/:/g, "");
  return (
    <figure className="discovery-illustration">
      <svg viewBox="0 0 640 420" role="img" aria-labelledby={`${prefix}-title`}>
        <title id={`${prefix}-title`}>
          Ilustración conceptual de un automóvil, sin marca ni modelo real
        </title>
        <defs>
          <linearGradient id={`${prefix}-body`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0%" stopColor="#fff" />
            <stop offset="100%" stopColor="#c9d7d9" />
          </linearGradient>
          <linearGradient id={`${prefix}-glass`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#48636a" />
            <stop offset="100%" stopColor="#18282c" />
          </linearGradient>
        </defs>
        <circle cx="480" cy="142" r="120" fill="var(--discovery-peach)" />
        <path d="M20 275 280 38h108L112 288Z" fill="#fff" fillOpacity=".32" />
        <path
          d="m470 50 55-35m-3 68 72-10m-66 45 52 25"
          stroke="#111"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <ellipse cx="320" cy="342" rx="270" ry="24" fill="#111" fillOpacity=".12" />
        <path
          d="M72 261q8-29 61-39l69-74q14-15 42-15h139q25 0 43 21l57 66 65 18q24 8 29 35l-4 37H67Z"
          fill={`url(#${prefix}-body)`}
          stroke="#18282c"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="m213 155-57 66 264 1-39-67Z"
          fill={`url(#${prefix}-glass)`}
          stroke="#18282c"
          strokeWidth="3"
        />
        <path d="m280 151 7 74m86-71 45 72" stroke="#d3dfe0" strokeWidth="8" />
        <path d="m188 171 51-16h22l-62 62h-43Z" fill="#fff" fillOpacity=".13" />
        <path
          d="m79 270 478-4m-356-37-3 60m195-59 12 62"
          fill="none"
          stroke="#a0b4b9"
          strokeWidth="2"
        />
        <path d="m224 241 24-1m159-1 23 1" stroke="#18282c" strokeWidth="4" strokeLinecap="round" />
        <path d="m433 207 27 5 3 12-34-2Z" fill="#18282c" />
        <path d="M78 251h37l-4 14H73Z" fill="#c62828" />
        <path d="m521 247 45 8 5 13-47-6Z" fill="#faffff" stroke="#718b93" strokeWidth="2" />
        <path d="m533 279 41 3-4 16h-37Z" fill="#18282c" />
        <path d="M67 300h505v13H67Z" fill="#263d43" />
        {[161, 465].map((x) => (
          <g key={x}>
            <circle cx={x} cy="305" r="48" fill="#18282c" />
            <circle cx={x} cy="305" r="34" fill="#dbe5e7" />
            <circle cx={x} cy="305" r="23" fill="#748d95" />
            <path
              d={`M${x} 276v58m-29-29h58m-49-20 40 40m-40 0 40-40`}
              stroke="#dbe5e7"
              strokeWidth="5"
            />
            <circle cx={x} cy="305" r="8" fill="#18282c" />
          </g>
        ))}
        <path d="M54 365h460m25 0h45" stroke="#111" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <figcaption>Ilustración editorial · Elige con información, conduce con criterio.</figcaption>
    </figure>
  );
}
