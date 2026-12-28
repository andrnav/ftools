import Link from "next/link";

const MODULES = [
  {
    href: "/collage",
    title: "Koliažo kūrimas",
    status: "Veikia",
    desc: "Nustatykite fizinį dydį (cm / mm, 150–300 DPI), įkelkite nuotraukas ir pasirinkite iš automatiškai sugeneruotų išdėstymų. Kadravimas langeliuose, paraštės, tarpai, apvadai, fonai, korekcijos ir spaudos kokybės eksportas (JPG, PNG, TIFF, PDF).",
    points: ["Automatiniai išdėstymų variantai", "Kadravimas ir kaukės langeliuose", "Nedestruktyvios korekcijos", "Eksportas pilna raiška"],
  },
  {
    href: "/background-removal",
    title: "Fono šalinimas",
    status: "Veikia",
    desc: "Automatinis žmogaus atskyrimas nuo fono, rankinis maskės koregavimas teptukais, kraštų tobulinimas (plaukai, kontūrai) ir PNG eksportas su skaidrumu. Segmentavimo variklis keičiamas – galima jungti AI modelius.",
    points: ["Kelių nuotraukų apdorojimas", "Išsaugoti / šalinti teptukai", "Kraštų tobulinimas (guided filter)", "PNG su skaidrumu"],
  },
  {
    href: "/restoration",
    title: "Nuotraukų atkūrimas",
    status: "Ruošiama",
    desc: "Būsimas modulis senoms nuotraukoms: įbrėžimų ir dulkių šalinimas, pažeistų vietų atkūrimas, spalvinimas, raiškos didinimas ir veidų detalių atkūrimas. Šiame etape įgyvendinta tik architektūra – funkcijų dar nėra.",
    points: ["Įbrėžimai ir dulkės", "Pažeistų vietų atkūrimas", "Spalvinimas", "Raiškos didinimas"],
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-8 py-12">
      <div className="mb-10">
        <h1 className="text-3xl font-semibold tracking-tight text-white">Foto Collage Studio</h1>
        <p className="mt-2 max-w-2xl text-neutral-400">
          Profesionali darbo aplinka foto gamybai: koliažai tiksliais fiziniais matmenimis, nuotraukų fono šalinimas ir – ateityje – senų nuotraukų atkūrimas. Viskas apdorojama lokaliai naršyklėje, be prisijungimo.
        </p>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {MODULES.map((m) => (
          <Link key={m.href} href={m.href} className="group flex flex-col rounded-xl border border-neutral-800 bg-neutral-950/60 p-5 transition-colors hover:border-amber-500/60">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">{m.title}</h2>
              <span className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${m.status === "Veikia" ? "bg-emerald-500/15 text-emerald-300" : "bg-neutral-700 text-neutral-300"}`}>{m.status}</span>
            </div>
            <p className="flex-1 text-sm leading-relaxed text-neutral-400">{m.desc}</p>
            <ul className="mt-4 space-y-1 text-xs text-neutral-300">
              {m.points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span className="text-amber-500">•</span>
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-5 text-sm font-medium text-amber-400 group-hover:text-amber-300">{m.status === "Veikia" ? "Atidaryti →" : "Peržiūrėti planą →"}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
