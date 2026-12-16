"use client";

import { Minus, Plus } from "lucide-react";

export default function RatingSlider({ value, onChange, onClear }) {
  const adjust = delta => onChange((Math.round(value * 10) + delta) / 10);
  const buttonStyle = "grid size-10 shrink-0 place-items-center rounded-full bg-[var(--theme-surface)] border border-[var(--theme-border)] hover:border-amber-400 disabled:opacity-30 cursor-pointer";

  return (
    <div className="space-y-2 text-[var(--theme-fg)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold">Your rating</span>
        <output className="font-black text-xl tabular-nums text-amber-500">
          {value ? <>{value}<span className="text-sm text-[var(--theme-muted)]">/10</span></> : "Unrated"}
        </output>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" className={buttonStyle} disabled={!value}
          aria-label="Decrease rating by 0.1" onClick={() => adjust(-1)}>
          <Minus size={16} />
        </button>
        <input type="range" min="0" max="10" step="0.1" value={value}
          aria-label="Your rating" aria-valuetext={value ? `${value} out of 10` : "Unrated"}
          onChange={event => onChange(event.target.valueAsNumber)}
          className="h-10 min-w-0 flex-1 cursor-pointer accent-amber-400" />
        <button type="button" className={buttonStyle} disabled={value >= 10}
          aria-label="Increase rating by 0.1" onClick={() => adjust(1)}>
          <Plus size={16} />
        </button>
      </div>
      <div className="flex items-center justify-between text-xs text-[var(--theme-muted)]">
        <span>Ratings are public</span>
        {value > 0 && <button type="button" onClick={onClear} className="font-bold hover:underline cursor-pointer">Clear rating</button>}
      </div>
    </div>
  );
}
