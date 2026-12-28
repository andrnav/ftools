"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const MODULES = [
  { href: "/collage", label: "Koliažai" },
  { href: "/background-removal", label: "Fono šalinimas" },
  { href: "/restoration", label: "Nuotraukų atkūrimas", soon: true },
];

export default function AppHeader() {
  const path = usePathname();
  return (
    <header className="flex h-11 shrink-0 items-center gap-6 border-b border-neutral-800 bg-neutral-950 px-4">
      <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white">
        <span className="grid h-6 w-6 place-items-center rounded bg-amber-500 text-neutral-950">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <rect x="3" y="3" width="10" height="10" rx="1" />
            <rect x="15" y="3" width="6" height="6" rx="1" />
            <rect x="15" y="11" width="6" height="10" rx="1" />
            <rect x="3" y="15" width="10" height="6" rx="1" />
          </svg>
        </span>
        Foto Collage Studio
      </Link>
      <nav className="flex items-center gap-1">
        {MODULES.map((m) => {
          const active = path.startsWith(m.href);
          return (
            <Link
              key={m.href}
              href={m.href}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                active ? "bg-neutral-800 text-white" : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100"
              }`}
            >
              {m.label}
              {m.soon && <span className="rounded bg-neutral-700 px-1 py-px text-[9px] uppercase tracking-wide text-neutral-300">greitai</span>}
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto text-[11px] text-neutral-500">Visi vaizdai apdorojami lokaliai jūsų naršyklėje</div>
    </header>
  );
}
