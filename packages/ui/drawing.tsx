import React from "react";
import { ArrowUpRight, Check, Hash, Pencil, RectangleHorizontal, Undo2 } from "lucide-react";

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

export function DrawingUndo({ disabled, onClick }: {
  disabled: boolean;
  onClick: () => void;
}) {
  const button = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    function handleUndo(event: KeyboardEvent) {
      if (
        event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
        !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z"
      ) return;
      const target = event.target;
      if (target instanceof HTMLElement &&
          (target.isContentEditable || target.matches("input, textarea, select"))) return;
      if (!button.current || button.current.disabled) return;
      event.preventDefault();
      button.current.click();
    }
    window.addEventListener("keydown", handleUndo);
    return () => window.removeEventListener("keydown", handleUndo);
  }, []);
  return (
    <button ref={button} className="icon" aria-label="Undo"
      title="Undo (Ctrl+Z / ⌘Z)" aria-keyshortcuts="Control+Z Meta+Z"
      disabled={disabled} onClick={onClick}>
      <Undo2 />
    </button>
  );
}
