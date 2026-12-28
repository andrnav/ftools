// Senų nuotraukų atkūrimo modulio architektūra. Kol kas realizacijų NĖRA – tik sutartis (interface),
// pagal kurią vėliau bus jungiami žingsniai (vietiniai algoritmai arba AI modeliai).

export type RestorationStatus = "planned";

export interface RestorationInput {
  /** Darbinis vaizdas (pilna raiška gaunama per bendrą @/lib/images/import) */
  image: HTMLCanvasElement;
  /** Pasirenkama sritis (pvz. įbrėžimų kaukė), alfa kanalas */
  mask?: HTMLCanvasElement;
}

export interface RestorationResult {
  image: HTMLCanvasElement;
  notes?: string;
}

export interface RestorationStep {
  id: string;
  name: string;
  description: string;
  status: RestorationStatus;
  /** Būsimas įgyvendinimas: vykdoma Web Worker / AI tiekėjo viduje, kaip ir fono šalinimo modulyje. */
  run?: (input: RestorationInput, params: Record<string, number | string | boolean>) => Promise<RestorationResult>;
}

export const RESTORATION_STEPS: RestorationStep[] = [
  { id: "scratches", name: "Įbrėžimų šalinimas", description: "Linijinių defektų aptikimas ir užtaisymas (inpainting) pagal aplinkinius taškus.", status: "planned" },
  { id: "dust", name: "Dulkių ir dėmių šalinimas", description: "Mažų taškinių defektų aptikimas ir automatinis pašalinimas išsaugant faktūrą.", status: "planned" },
  { id: "damage", name: "Pažeistų vietų atkūrimas", description: "Trūkstamų, įplyšusių ar išblukusių sričių užpildymas rankiniu būdu pažymėtose vietose.", status: "planned" },
  { id: "colorize", name: "Senų nuotraukų spalvinimas", description: "Nespalvotų nuotraukų spalvinimas neuroniniu tinklu su galimybe koreguoti spalvas.", status: "planned" },
  { id: "upscale", name: "Raiškos didinimas", description: "Realių detalių rekonstrukcija (super-resolution) su aiškiu žymėjimu, kad tai – sintezuota raiška.", status: "planned" },
  { id: "faces", name: "Veidų detalių atkūrimas", description: "Veido detalių (akių, plaukų, odos) atkūrimas specializuotais modeliais.", status: "planned" },
];
