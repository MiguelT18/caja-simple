// «Armar combo» e «Importar» sin el plan: el diálogo muestra cómo son, con datos de ejemplo y sin poder usarlos.
// La misma vista bloqueada que LockedPreview.astro (estilos .locked-* en styles/global.css).
import { FileUp, Lock } from "lucide-react";
import { sampleBranches, sampleCatalog } from "@/data/plan-preview";
import { planLabel } from "@/data/plans";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppDialog } from "../AppDialog";
import { ComboFields } from "./ComboFields";

export type PaidFeature = "combo" | "import";

const COPY = {
  combo: { title: "Armar combo", benefit: "Vende varios productos juntos a un precio. Al venderlo se descuenta el stock de cada uno." },
  import: { title: "Importar productos", benefit: "Carga todo tu catálogo de una vez, desde una planilla o pegando las filas." },
} satisfies Record<PaidFeature, { title: string; benefit: string }>;

function ImportSample() {
  return (
    <div className="grid gap-3">
      <Button type="button" variant="outline" className="h-11 justify-self-start">
        <FileUp />
        Subir CSV
      </Button>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2">
        {["Nombre", "Precio (Bs)", "Stock"].map((h) => (
          <span key={h} className="text-sm font-semibold">
            {h}
          </span>
        ))}
        {sampleCatalog.flatMap((p) =>
          [p.name, String(p.soldIn[0].price), String(p.soldIn[0].stock)].map((v, i) => <Input key={`${p.id}-${i}`} value={v} readOnly />),
        )}
      </div>
      <Button type="button" className="h-11 justify-self-end">
        Importar {sampleCatalog.length} productos
      </Button>
    </div>
  );
}

export function PaidPreview({ feature, planHref, onClose }: { feature: PaidFeature; planHref: string; onClose: () => void }) {
  const { title, benefit } = COPY[feature];
  return (
    <AppDialog title={title} description={benefit} size="lg" onClose={onClose}>
      <div className="locked tone-caja m-0">
        <div className="locked-overlay">
          <div className="locked-lockup">
            <span className="locked-icon" aria-hidden="true">
              <Lock className="size-6" strokeWidth={1.75} />
            </span>
            <p className="locked-plan">Disponible en el plan {planLabel.Negocio}</p>
            <Button asChild className="h-11">
              <a href={planHref}>Ver el plan {planLabel.Negocio}</a>
            </Button>
            <p className="locked-sample">
              <span className="chip chip-neutral">Ejemplo</span> Detrás, con datos inventados.
            </p>
          </div>
        </div>
        <div className="locked-content" inert aria-hidden="true">
          {feature === "combo" ? (
            <div className="grid gap-5">
              <ComboFields catalog={sampleCatalog} branches={sampleBranches} initial={["p1", "p2"]} errors={{}} />
            </div>
          ) : (
            <ImportSample />
          )}
        </div>
      </div>
    </AppDialog>
  );
}
