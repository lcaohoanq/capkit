import React from "react";
import type { LucideIcon } from "lucide-react";
export function Brand() {
  return (
    <strong className="brand">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#56e6b0" />
        <path
          stroke="#102b25"
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
          d="M13 8H8v5m11-5h5v5M8 19v5h5m11-5v5h-5"
        />
        <circle cx="16" cy="16" r="4" fill="#102b25" />
      </svg>
      CapKit
    </strong>
  );
}
export function IconButton({
  icon: Icon,
  label,
  onClick,
  active,
  disabled,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className="icon"
    >
      <Icon />
    </button>
  );
}
export function Toggle({
  label,
  value,
  change,
}: {
  label: string;
  value: boolean;
  change: () => void;
}) {
  return (
    <button
      className="row justify-between w-full"
      role="switch"
      aria-checked={value}
      onClick={change}
    >
      {label}
      <i className="toggle" />
    </button>
  );
}
