"use client";

import { useRef } from "react";

export function PublicScoringToggle({ defaultChecked = false }: { defaultChecked?: boolean }) {
  return <TournamentSwitch name="public_scoring_enabled" title="Public score entry"
    description="When off, results can only be entered from the Admin panel." defaultChecked={defaultChecked} />;
}

export function RankingToggle() {
  return <TournamentSwitch name="counts_for_rankings" title="Count toward ratings and rankings" defaultChecked
    description="Turn off for a friendly. Scores and standings stay visible without affecting player ratings or player and team rankings. This choice is fixed after creation." />;
}

function TournamentSwitch({ name, title, description, defaultChecked }: {
  name: string; title: string; description: string; defaultChecked: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const start = useRef<number | null>(null);
  const dragged = useRef(false);
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-slate-200 bg-slate-50 p-3">
      <span className="min-w-0">
        <span className="block text-sm font-black text-slate-950">{title}</span>
        <span className="mt-0.5 block text-xs font-semibold text-slate-600">
          {description}
        </span>
      </span>
      <span className="relative shrink-0 touch-pan-y select-none"
        onPointerDown={e => {
          if (!e.isPrimary) return;
          start.current = e.clientX;
          dragged.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerCancel={() => { start.current = null; }}
        onPointerUp={e => {
          if (!e.isPrimary || start.current === null) return;
          const dx = e.clientX - start.current;
          start.current = null;
          if (Math.abs(dx) < 6 || !input.current) return;
          dragged.current = true;
          input.current.checked = dx > 0;
        }}
        onClick={e => {
          if (dragged.current && e.detail > 0) e.preventDefault();
          dragged.current = false;
        }}>
        <input
          className="peer sr-only"
          ref={input}
          role="switch"
          name={name}
          type="checkbox"
          defaultChecked={defaultChecked}
        />
        <span className="block h-6 w-11 rounded-full bg-slate-300 transition peer-focus-visible:ring-2 peer-focus-visible:ring-lime-400 peer-checked:bg-emerald-600" />
        <span className="absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow-sm transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}
