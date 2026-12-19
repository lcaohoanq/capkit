import React from "react";
// An original scalable fixture for image and timeline previews.
export function Scene() {
  return (
    <svg
      className="scene"
      viewBox="0 0 800 400"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Sun setting over a mountain lake"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#8275b4" />
          <stop offset=".46" stopColor="#ffab94" />
          <stop offset=".62" stopColor="#ffda96" />
          <stop offset="1" stopColor="#8b79ab" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0h800v400H0z" />
      <circle cx="482" cy="156" r="59" fill="#fff0be" />
      <path
        fill="#bb7791"
        d="M0 130L90 80 227 171 310 121 430 201 610 135 800 224V244H0"
      />
      <path
        fill="#755987"
        d="M0 90L180 185 262 168 409 228 510 213 690 120 800 164V246H0"
      />
      <path
        fill="#483e6b"
        d="M0 154L120 190 300 232 373 247H0M800 71L690 171 550 227 465 247H800"
      />
      {Array.from({ length: 38 }, (_, i) => (
        <rect
          key={i}
          x={450 + Math.sin(i * 7) * 50}
          y={250 + i * 4}
          width={10 + (i % 7) * 9}
          height="2"
          fill="#ffdfa9"
          opacity=".75"
        />
      ))}
      {[0, 1].map((k) => (
        <g
          key={k}
          transform={k ? "translate(800 45) scale(-1 1)" : ""}
          fill="#242642"
        >
          <path d="M0 236Q215 290 361 400H0" />
          {Array.from({ length: 60 }, (_, i) => (
            <path
              key={i}
              transform={
                "translate(" +
                i * 5 +
                " " +
                (260 + i * 2) +
                ") scale(" +
                (1.7 - i / 40) * (0.45 + Math.cos(i * 13) ** 2) +
                ")"
              }
              d="M0-84L-10-51H-5L-15-28H-9L-22 3H22L9-28H15L5-51H10Z"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
