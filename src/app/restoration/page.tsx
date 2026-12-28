import Link from "next/link";
import { RESTORATION_STEPS } from "@/modules/restoration/pipeline";

export const metadata = { title: "Nuotraukų atkūrimas · Foto Collage Studio" };

export default function RestorationPage() {
  return (
    <div className="mx-auto max-w-5xl px-8 py-10">
      <div className="mb-2 flex items-center gap-3">
        <h1 className="text-2xl font-semibold text-white">Nuotraukų atkūrimas</h1>
        <span className="rounded bg-neutral-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-200">Ruošiama</span>
      </div>
      <div className="mb-8 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
        Šis modulis dar neįgyvendintas – žemiau pateikiamas planas ir paruošta architektūra. Jokios atkūrimo funkcijos kol kas neveikia.
      </div>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-400">Planuojamos funkcijos</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {RESTORATION_STEPS.map((s) => (
          <div key={s.id} className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-medium text-neutral-100">{s.name}</h3>
              <span className="rounded bg-neutral-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-neutral-400">Planuojama</span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-neutral-400">{s.description}</p>
          </div>
        ))}
      </div>

      <h2 className="mb-3 mt-10 text-sm font-semibold uppercase tracking-wider text-neutral-400">Architektūra</h2>
      <ul className="space-y-2 text-sm leading-relaxed text-neutral-300">
        <li>• Kiekvienas atkūrimo žingsnis aprašomas sąsaja <code className="rounded bg-neutral-800 px-1 text-amber-300">RestorationStep</code> (<code className="rounded bg-neutral-800 px-1">src/modules/restoration/pipeline.ts</code>) ir registruojamas bendrame sąraše.</li>
        <li>• Vaizdų įkėlimas (JPG, PNG, TIFF, HEIC), pilnos raiškos dekodavimas ir PNG / JPG eksportas bus naudojami iš bendro kodo kartu su koliažų ir fono šalinimo moduliais.</li>
        <li>• Sunkūs skaičiavimai vykdomi Web Worker, o AI modeliai jungiami per tiekėjų (provider) sąsają – kaip fono šalinimo modulyje, todėl modelį vėliau bus galima pakeisti nekeičiant redaktoriaus.</li>
        <li>• Originalūs failai niekada neperrašomi; rezultatai saugomi kaip nauji failai.</li>
      </ul>

      <div className="mt-10 flex gap-3">
        <Link href="/collage" className="rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-neutral-950 hover:bg-amber-400">Koliažų kūrimas</Link>
        <Link href="/background-removal" className="rounded-md bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-100 hover:bg-neutral-700">Fono šalinimas</Link>
      </div>
    </div>
  );
}
