import React from "react";
import { ArrowUpRight, Check, Hash, Pencil, RectangleHorizontal } from "lucide-react";

export const drawingTools = [
  ["Number", Hash],
  ["Arrow", ArrowUpRight],
  ["Pen", Pencil],
  ["Rectangle", RectangleHorizontal],
] as const;
export type Tool = typeof drawingTools[number][0];

const inks = [
  ["Mint", "#55e4ac"],
  ["Gold", "#ffce45"],
  ["Blue", "#2663ff"],
  ["White", "#ffffff"],
  ["Ink", "#20242c"],
] as const;

export function StrokeOptions({ color, tint, width, resize }: {
  color: string;
  tint: (value: string) => void;
  width: number;
  resize: (value: number) => void;
}) {
  return (
    <div className="row wrap ink-options">
      <div className="row" role="group" aria-label="Stroke color">
        {inks.map(([name, value]) => (
          <button key={name} aria-label={name} aria-pressed={color === value}
            style={{ background: value, color: ["Ink", "Blue"].includes(name) ? "white" : "#102922" }}
            onClick={() => tint(value)}>
            {color === value && <Check />}
          </button>
        ))}
      </div>
      <div className="row" role="group" aria-label="Stroke width">
        {[2, 5, 9].map(size => (
          <button key={size} aria-label={size + " px"} aria-pressed={width === size}
            onClick={() => resize(size)}>
            <i style={{ height: size }} />
          </button>
        ))}
      </div>
    </div>
  );
}
