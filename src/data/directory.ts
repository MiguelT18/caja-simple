// Buscar negocios (/app/buscar) y pedidos para unirse (Empleados). Nada de esto va a la caché: cambia con cada pedido.
import type { Promo } from "@/lib/promos";
import type { BusinessKind } from "./types";
import { fail } from "./mappers";
import { imageUrls } from "./shared";

/** Qué es la persona en cada negocio encontrado: decide el botón de la tarjeta. */
export type DirectoryRelation = "dueño" | "equipo" | "invitado" | "pendiente" | null;

export interface DirectoryBusiness {
  id: string;
  slug: string;
  name: string;
  kind: BusinessKind;
  description: string;
  logo?: string;
  branches: { id: string; name: string; address: string }[];
  relation: DirectoryRelation;
  /** Tiene lugar en su equipo según su plan: si no, no recibe pedidos (private.accepts_join). */
  acceptsRequests: boolean;
}

export const DIRECTORY_PAGE_SIZE = 12;

export async function searchBusinesses(locals: App.Locals, { q, kind, page }: { q: string; kind: BusinessKind | null; page: number }) {
  const sb = locals.supabase;
  const { data, error } = await sb.rpc("search_businesses", { p_query: q, p_kind: kind ?? undefined, p_page: page });
  fail(error);
  const rows = data ?? [];
  const logos = await imageUrls(sb, rows.map((r) => r.image_path), "branch-images");
  return {
    total: Number(rows[0]?.total ?? 0),
    businesses: rows.map(
      (r): DirectoryBusiness => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        kind: r.kind,
        description: r.description,
        logo: r.image_path ? logos.get(r.image_path) : undefined,
        branches: r.branches as DirectoryBusiness["branches"],
        relation: r.relation as DirectoryRelation,
        acceptsRequests: r.accepts_requests,
      }),
    ),
  };
}

/** Ficha pública de un negocio en Buscar: lo que vería un cliente en el mostrador. Nunca stock, ventas, caja ni equipo. */
export interface DirectoryProfile {
  business: Omit<DirectoryBusiness, "branches">;
  branches: { id: string; name: string; address: string; image?: string; shifts: { name: string; start: string; end: string; weekdays: number[] | null }[] }[];
  /** Precio menor y mayor entre sucursales: si cambian, la ficha dice «desde». */
  products: { id: string; name: string; category: string | null; image?: string; min: number; max: number }[];
  /** Cuántos productos tiene en total (la ficha muestra hasta 500). */
  productTotal: number;
  promotions: (Promo & { name: string; branchNames: string[] | null; productNames: string[] })[];
}

interface ProfileRow {
  business: { id: string; slug: string; name: string; kind: BusinessKind; description: string; image_path: string | null; relation: string | null; accepts_requests: boolean };
  branches: { id: string; name: string; address: string; image_path: string | null; shifts: { name: string; start: string; end: string; weekdays: number[] | null }[] }[];
  products: { id: string; name: string; category: string | null; image_path: string | null; min: number; max: number }[];
  product_total: number;
  promotions: {
    name: string;
    kind: Promo["kind"];
    percent: number | null;
    price: number | null;
    buy: number | null;
    pay: number | null;
    weekdays: number[] | null;
    starts_on: string | null;
    ends_on: string | null;
    branches: string[] | null;
    products: string[];
  }[];
}

/** La ficha de un negocio de Buscar por su slug; null si no existe o no está en la lista. Sin caché: cambia con su equipo y promociones. */
export async function directoryBusiness(locals: App.Locals, slug: string): Promise<DirectoryProfile | null> {
  const sb = locals.supabase;
  const { data, error } = await sb.rpc("directory_business", { p_slug: slug });
  fail(error);
  if (!data) return null;
  const row = data as unknown as ProfileRow;
  const b = row.business;
  const [logos, photos] = await Promise.all([
    imageUrls(sb, [b.image_path, ...row.branches.map((br) => br.image_path)], "branch-images"),
    imageUrls(sb, row.products.map((p) => p.image_path)),
  ]);
  const hhmm = (t: string) => t.slice(0, 5);
  return {
    business: {
      id: b.id,
      slug: b.slug,
      name: b.name,
      kind: b.kind,
      description: b.description,
      logo: b.image_path ? logos.get(b.image_path) : undefined,
      relation: b.relation as DirectoryRelation,
      acceptsRequests: b.accepts_requests,
    },
    branches: row.branches.map((br) => ({
      id: br.id,
      name: br.name,
      address: br.address,
      image: br.image_path ? logos.get(br.image_path) : undefined,
      shifts: br.shifts.map((s) => ({ name: s.name, start: hhmm(s.start), end: hhmm(s.end), weekdays: s.weekdays })),
    })),
    products: row.products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      image: p.image_path ? photos.get(p.image_path) : undefined,
      min: Number(p.min),
      max: Number(p.max),
    })),
    productTotal: row.product_total,
    promotions: row.promotions.map((p) => ({
      name: p.name,
      kind: p.kind,
      percent: p.percent === null ? null : Number(p.percent),
      price: p.price === null ? null : Number(p.price),
      buy: p.buy,
      pay: p.pay,
      branchIds: null,
      weekdays: p.weekdays,
      startsOn: p.starts_on,
      endsOn: p.ends_on,
      active: true,
      branchNames: p.branches,
      productNames: p.products,
    })),
  };
}

export interface JoinRequest {
  id: string;
  personName: string;
  personEmail: string;
  branchId?: string;
  message?: string;
  createdAt: string;
}

/** Pedidos para unirse que esperan respuesta de la dueña (RLS deja verlos solo a ella). */
export async function joinRequests(locals: App.Locals, businessId: string): Promise<JoinRequest[]> {
  const { data, error } = await locals.supabase
    .from("join_requests")
    .select("id, person_name, person_email, branch_id, message, created_at")
    .eq("business_id", businessId)
    .eq("status", "pendiente")
    .order("created_at");
  fail(error);
  return (data ?? []).map((r) => ({
    id: r.id,
    personName: r.person_name,
    personEmail: r.person_email,
    branchId: r.branch_id ?? undefined,
    message: r.message ?? undefined,
    createdAt: r.created_at,
  }));
}
