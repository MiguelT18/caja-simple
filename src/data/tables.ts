// Mesas y cocina de un restaurante (docs/modelo-de-datos.md › Mesas y cocina). Nunca va a la caché.
import type { Supabase } from "@/lib/supabase";
import { fail } from "./mappers";

export interface DiningTable {
  id: string;
  name: string;
  /** Fuera de servicio: no sale en el mapa. */
  active: boolean;
}

export interface Station {
  id: string;
  name: string;
}

/** Un plato del menú y la estación que lo prepara (null: nadie, lo sirve quien atiende). */
export interface Dish {
  id: string;
  name: string;
  category: string;
  stationId: string | null;
}

/** Lo que se configura en «Mesas y cocina» de una sucursal. */
export async function salonSetup(sb: Supabase, businessId: string, branchId: string) {
  const [tables, stations, products, branch, business] = await Promise.all([
    sb.from("dining_tables").select("id, name, active").eq("branch_id", branchId).order("sort").order("created_at"),
    sb.from("stations").select("id, name").eq("business_id", businessId).order("sort").order("created_at"),
    sb.from("products").select("id, name, station_id, categories(name), components:product_components!product_components_combo_id_business_id_fkey(component_id)").eq("business_id", businessId).order("name"),
    sb.from("branches").select("kitchen_alert_min").eq("id", branchId).single(),
    sb.from("businesses").select("pay_qr_path").eq("id", businessId).single(),
  ]);
  for (const r of [tables, stations, products, branch, business]) fail(r.error);
  const payQrPath = business.data!.pay_qr_path;
  const signed = payQrPath ? await sb.storage.from("branch-images").createSignedUrl(payQrPath, 3600) : undefined;
  return {
    tables: (tables.data ?? []) as DiningTable[],
    stations: (stations.data ?? []) as Station[],
    // Un combo se reparte solo entre las estaciones de sus productos: no se le asigna una.
    dishes: (products.data ?? [])
      .filter((p) => !p.components?.length)
      .map((p): Dish => ({ id: p.id, name: p.name, category: p.categories?.name ?? "Sin categoría", stationId: p.station_id })),
    combos: (products.data ?? []).filter((p) => p.components?.length).length,
    alertMin: branch.data!.kitchen_alert_min,
    payQr: signed?.data?.signedUrl,
  };
}
