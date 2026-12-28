"use client";
import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Unit } from "@/lib/collage/types";
import { mmToUnit, unitToMm } from "@/lib/units";

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "subtle" | "danger" | "active";
  size?: "xs" | "sm" | "md";
};

export function Button({ variant = "subtle", size = "sm", className = "", ...p }: BtnProps) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none select-none whitespace-nowrap";
  const sizes = { xs: "px-2 py-1 text-[11px]", sm: "px-2.5 py-1.5 text-xs", md: "px-4 py-2 text-sm" }[size];
  const variants = {
    primary: "bg-amber-500 text-neutral-950 hover:bg-amber-400",
    subtle: "bg-neutral-700/70 text-neutral-100 hover:bg-neutral-600",
    ghost: "text-neutral-300 hover:bg-neutral-700/60 hover:text-white",
    danger: "bg-red-600/80 text-white hover:bg-red-500",
    active: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/60",
  }[variant];
  return <button type="button" className={`${base} ${sizes} ${variants} ${className}`} {...p} />;
}

export function Section({ title, children, defaultOpen = true, right }: { title: string; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-neutral-700/60">
      <div className="flex items-center justify-between px-3 py-2">
        <button type="button" onClick={() => setOpen(!open)} className="flex flex-1 items-center gap-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-neutral-400 hover:text-neutral-200">
          <span className={`inline-block transition-transform ${open ? "rotate-90" : ""}`}>▸</span>
          {title}
        </button>
        {right}
      </div>
      {open && <div className="space-y-3 px-3 pb-3">{children}</div>}
    </div>
  );
}

export function Row({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
      {label && <span className="shrink-0">{label}</span>}
      {children}
    </label>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  onStart,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  onStart?: () => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-neutral-300">
        <span>{label}</span>
        <span className="tabular-nums text-neutral-400">{format ? format(value) : value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onStart}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onDoubleClick={() => onChange(min < 0 && max > 0 ? 0 : value)}
        className="h-1.5 w-full cursor-pointer appearance-none rounded bg-neutral-600 accent-amber-500"
      />
    </div>
  );
}

export function NumField({
  valueMm,
  onChange,
  unit,
  min = 0,
  max = 100000,
  width = "w-20",
}: {
  valueMm: number;
  onChange: (mm: number) => void;
  unit: Unit;
  min?: number;
  max?: number;
  width?: string;
}) {
  const [txt, setTxt] = useState<string | null>(null);
  const d = unit === "cm" ? 2 : 1;
  const shown = txt ?? String(parseFloat(mmToUnit(valueMm, unit).toFixed(d)));
  return (
    <span className="inline-flex items-center gap-1">
      <input
        type="number"
        inputMode="decimal"
        step={unit === "cm" ? 0.1 : 1}
        value={shown}
        onChange={(e) => {
          setTxt(e.target.value);
          const v = parseFloat(e.target.value.replace(",", "."));
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, unitToMm(v, unit))));
        }}
        onBlur={() => setTxt(null)}
        className={`${width} rounded-md border border-neutral-600 bg-neutral-900 px-2 py-1 text-right text-xs tabular-nums text-neutral-100 outline-none focus:border-amber-500`}
      />
      <span className="w-5 text-[10px] text-neutral-500">{unit}</span>
    </span>
  );
}

export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  className = "",
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={`inline-flex overflow-hidden rounded-md border border-neutral-600 ${className}`}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`whitespace-nowrap px-2.5 py-1 text-xs transition-colors ${value === o.value ? "bg-amber-500 text-neutral-950" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ColorField({ value, onChange, swatches }: { value: string; onChange: (c: string) => void; swatches?: string[] }) {
  return (
    <div className="flex items-center gap-1.5">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-6 w-8 cursor-pointer rounded border border-neutral-600 bg-transparent p-0" />
      <input
        value={value}
        onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && onChange(e.target.value)}
        className="w-[4.5rem] rounded-md border border-neutral-600 bg-neutral-900 px-1.5 py-1 text-xs text-neutral-100 outline-none focus:border-amber-500"
      />
      {swatches?.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} title={c} className="h-5 w-5 rounded border border-neutral-500" style={{ background: c }} />
      ))}
    </div>
  );
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-3.5 w-3.5 accent-amber-500" />
      {label}
    </label>
  );
}
