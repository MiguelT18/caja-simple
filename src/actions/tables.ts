// Mesas y cocina: lo que configura quien es titular. RLS y los triggers de la base deciden (plan pago, mesa ocupada).
import { ActionError, defineAction } from "astro:actions";
import { z } from "astro/zod";
import { renderSVG } from "uqr";
import { payment, saleInvoice } from "./sales";
import { check, count, db, extension, imageFile, name, uploadLimit, uuid } from "./shared";

const orderId = z.object({ orderId: uuid });
const run = async (result: PromiseLike<{ error: { code?: string; message: string } | null }>) => {
  check((await result).error);
  return { ok: true };
};

export const tables = {
  /** Abre la cuenta de una mesa (si ya la tiene, devuelve esa) o una sin mesa, por nombre. */
  openTab: defineAction({
    accept: "form",
    input: z.object({ id: uuid, branchId: uuid, tableId: uuid.optional(), label: z.string().trim().max(40).nullish() }),
    handler: async ({ id, branchId, tableId, label }, context) => {
      const { data, error } = await db(context).rpc("open_tab", { p_id: id, p_branch: branchId, p_table: tableId, p_label: label ?? undefined });
      check(error);
      return { id: data! };
    },
  }),

  /** Envía a cocina lo anotado. `ticketId` lo pone quien envía: reintentar no duplica la comanda. */
  sendTicket: defineAction({
    input: z.object({
      ticketId: uuid,
      orderId: uuid,
      items: z
        .array(z.object({ productId: uuid, qty: z.number().int().min(1).max(99), note: z.string().trim().max(120).optional(), price: z.number().positive().max(9_999_999).optional() }))
        .min(1, "La comanda no tiene platos")
        .max(100),
    }),
    handler: async ({ ticketId, orderId, items }, context) => run(db(context).rpc("send_ticket", { p_ticket: ticketId, p_order: orderId, p_items: items })),
  }),

  requestBill: defineAction({ input: orderId, handler: async ({ orderId }, context) => run(db(context).rpc("request_bill", { p_order: orderId })) }),

  /** Sin `itemId`: entrega todo lo que está listo. */
  deliverItems: defineAction({
    input: orderId.extend({ itemId: uuid.optional() }),
    handler: async ({ orderId, itemId }, context) => run(db(context).rpc("deliver_items", { p_order: orderId, p_item: itemId })),
  }),

  moveTab: defineAction({
    input: orderId.extend({ tableId: uuid }),
    handler: async ({ orderId, tableId }, context) => run(db(context).rpc("move_tab", { p_order: orderId, p_table: tableId })),
  }),

  addTabTable: defineAction({
    input: orderId.extend({ tableId: uuid }),
    handler: async ({ orderId, tableId }, context) => run(db(context).rpc("add_tab_table", { p_order: orderId, p_table: tableId })),
  }),

  mergeTabs: defineAction({
    input: orderId.extend({ intoId: uuid }),
    handler: async ({ orderId, intoId }, context) => run(db(context).rpc("merge_tabs", { p_from: orderId, p_into: intoId })),
  }),

  /**
   * Cobra la cuenta en el turno abierto y la convierte en venta. `saleId` lo pone quien envía: reintentar no cobra dos
   * veces. `cashPart`: con QR o transferencia, lo que además se pagó en efectivo.
   */
  chargeTab: defineAction({
    input: z.object({ orderId: uuid, saleId: uuid, shiftId: uuid, payment, cashPart: z.number().positive().max(9_999_999).optional(), invoice: saleInvoice.optional() }),
    handler: async ({ orderId, saleId, shiftId, payment, cashPart, invoice }, context) =>
      run(db(context).rpc("charge_tab", { p_order: orderId, p_sale: saleId, p_shift: shiftId, p_payment: payment, p_cash_part: cashPart, p_invoice: invoice })),
  }),

  /** Quien atiende avisa que el cliente pagó con el QR: la caja lo confirma al cobrar. */
  claimPaid: defineAction({ input: orderId, handler: async ({ orderId }, context) => run(db(context).rpc("claim_paid", { p_order: orderId })) }),

  /** Quien atiende pide anular un plato enviado; lo decide la caja o quien administra. */
  requestVoid: defineAction({
    input: z.object({ itemId: uuid, reason: name(120, "Elige el motivo") }),
    handler: async ({ itemId, reason }, context) => run(db(context).rpc("request_void", { p_item: itemId, p_reason: reason })),
  }),

  voidItem: defineAction({
    input: z.object({ itemId: uuid, qty: z.number().int().min(1).max(99).optional(), reason: name(120, "Elige el motivo").optional() }),
    handler: async ({ itemId, qty, reason }, context) => run(db(context).rpc("void_item", { p_item: itemId, p_qty: qty, p_reason: reason })),
  }),

  rejectVoid: defineAction({ input: z.object({ itemId: uuid }), handler: async ({ itemId }, context) => run(db(context).rpc("reject_void", { p_item: itemId })) }),

  voidTab: defineAction({
    input: z.object({ orderId: uuid, reason: name(120, "Elige el motivo").optional() }),
    handler: async ({ orderId, reason }, context) => run(db(context).rpc("void_tab", { p_order: orderId, p_reason: reason })),
  }),

  /** Pasa las cuentas abiertas de una persona a otra (fin de turno). */
  reassignTabs: defineAction({
    accept: "form",
    input: z.object({ branchId: uuid, fromId: uuid, toId: uuid }),
    handler: async ({ branchId, fromId, toId }, context) => {
      if (fromId === toId) throw new ActionError({ code: "BAD_REQUEST", message: "Elige a otra persona." });
      // Sin p_order: todas las de esa persona.
      return run(db(context).rpc("reassign_tabs", { p_branch: branchId, p_from: fromId, p_to: toId }));
    },
  }),

  /** Agrega mesas numeradas a continuación de la mayor («Mesa 8», «Mesa 9»…). */
  addTables: defineAction({
    accept: "form",
    input: z.object({ businessId: uuid, branchId: uuid, quantity: count.min(1, "Al menos una").max(40, "Hasta 40 por vez") }),
    handler: async ({ businessId, branchId, quantity }, context) => {
      const sb = db(context);
      const { data, error } = await sb.from("dining_tables").select("name, sort").eq("branch_id", branchId);
      check(error);
      const last = Math.max(0, ...(data ?? []).map((t) => Number(t.name.match(/^Mesa (\d+)$/)?.[1] ?? 0)));
      const sort = Math.max(0, ...(data ?? []).map((t) => t.sort));
      const rows = Array.from({ length: quantity }, (_, i) => ({ business_id: businessId, branch_id: branchId, name: `Mesa ${last + i + 1}`, sort: sort + i + 1 }));
      check((await sb.from("dining_tables").insert(rows)).error);
      return { toast: { message: quantity === 1 ? `Agregamos la ${rows[0].name}.` : `Agregamos ${quantity} mesas.`, tone: "success" as const } };
    },
  }),

  saveTable: defineAction({
    accept: "form",
    input: z.object({ id: uuid, name: name(30, "Ponle un nombre"), active: z.boolean() }),
    handler: async ({ id, ...row }, context) => {
      check((await db(context).from("dining_tables").update(row).eq("id", id).select("id").single()).error);
      return { ok: true };
    },
  }),

  deleteTable: defineAction({
    accept: "form",
    input: z.object({ id: uuid }),
    handler: async ({ id }, context) => {
      check((await db(context).from("dining_tables").delete().eq("id", id)).error);
      return { ok: true };
    },
  }),

  /** Crea una estación (sin `id`) o le cambia el nombre. */
  saveStation: defineAction({
    accept: "form",
    input: z.object({ businessId: uuid, id: uuid.optional(), name: name(30, "Ponle un nombre") }),
    handler: async ({ businessId, id, name }, context) => {
      const sb = db(context);
      const result = id
        ? await sb.from("stations").update({ name }).eq("id", id).select("id").single()
        : await sb.from("stations").insert({ business_id: businessId, name, sort: Math.floor(Date.now() / 1000) });
      check(result.error);
      return { ok: true };
    },
  }),

  deleteStation: defineAction({
    accept: "form",
    input: z.object({ id: uuid }),
    handler: async ({ id }, context) => {
      check((await db(context).from("stations").delete().eq("id", id)).error);
      return { ok: true };
    },
  }),

  /** Un código de un solo uso para vincular una pantalla a una estación de esta sucursal, con su QR. */
  createStationCode: defineAction({
    accept: "form",
    input: z.object({ stationId: uuid, branchId: uuid }),
    handler: async ({ stationId, branchId }, context) => {
      const { data, error } = await db(context).rpc("create_station_code", { p_station: stationId, p_branch: branchId });
      check(error);
      const url = new URL(`/pantalla/vincular?c=${data}`, context.url).href;
      return { code: data!, url, qr: renderSVG(url) };
    },
  }),

  revokeStationDevice: defineAction({
    accept: "form",
    input: z.object({ id: uuid }),
    handler: async ({ id }, context) => {
      check((await db(context).rpc("revoke_station_device", { p_device: id })).error);
      return { ok: true };
    },
  }),

  /** Qué estación prepara cada plato: un campo `station-<producto>` por plato, con la estación o «ninguna». */
  assignStations: defineAction({
    accept: "form",
    handler: async (form: FormData, context) => {
      const sb = db(context);
      const byStation = new Map<string, string[]>();
      for (const [key, value] of form) {
        if (!key.startsWith("station-")) continue;
        const product = uuid.safeParse(key.slice("station-".length));
        const station = z.union([uuid, z.literal("ninguna")]).safeParse(value);
        if (!product.success || !station.success) throw new ActionError({ code: "BAD_REQUEST", message: "Recarga la página y vuelve a intentarlo." });
        byStation.set(station.data, [...(byStation.get(station.data) ?? []), product.data]);
      }
      // Una escritura por estación, no una por plato.
      for (const [station, ids] of byStation) {
        const { error } = await sb.from("products").update({ station_id: station === "ninguna" ? null : station }).in("id", ids);
        check(error);
      }
      return { ok: true };
    },
  }),

  /** Aviso de demora de la cocina (por sucursal) y el QR de cobro del negocio. */
  saveSalonSettings: defineAction({
    accept: "form",
    input: z.object({
      businessId: uuid,
      branchId: uuid,
      alertMin: count.min(1, "Desde 1 minuto").max(120, "Hasta 120 minutos"),
      image: imageFile,
      removeImage: z.boolean(),
    }),
    handler: async ({ businessId, branchId, alertMin, image, removeImage }, context) => {
      const sb = db(context);
      await uploadLimit(context, image);
      check((await sb.from("branches").update({ kitchen_alert_min: alertMin }).eq("id", branchId).select("id").single()).error);

      const upload = image && image.size > 0 ? image : undefined;
      if (!upload && !removeImage) return { ok: true };
      const { data: business, error } = await sb.from("businesses").select("pay_qr_path").eq("id", businessId).single();
      check(error);
      const bucket = sb.storage.from("branch-images");
      // Nombre nuevo en cada cambio, como las demás fotos (storeImage).
      const path = upload ? `${businessId}/pago-qr-${Date.now()}.${extension(upload.type)}` : null;
      if (upload) {
        const result = await bucket.upload(path!, upload, { contentType: upload.type, cacheControl: "31536000" });
        if (result.error) throw new ActionError({ code: "BAD_REQUEST", message: "No se pudo subir el QR. Intenta de nuevo." });
      }
      check((await sb.from("businesses").update({ pay_qr_path: path }).eq("id", businessId).select("id").single()).error);
      if (business!.pay_qr_path) await bucket.remove([business!.pay_qr_path]);
      return { ok: true };
    },
  }),
};
