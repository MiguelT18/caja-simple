// Envía las ventas hechas sin conexión (src/scripts/sale-queue.ts) desde cualquier pantalla: la usan Vender y la barra de conexión.
import { actions } from "astro:actions";
import { sendQueued, type QueuedSale, type SendResult } from "./sale-queue";

/** Evento de `window` cuando una petición falla por falta de red (navigator.onLine no siempre se entera). */
export const OFFLINE_EVENT = "caja:sin-red";
export const reportOffline = () => window.dispatchEvent(new Event(OFFLINE_EVENT));

/** Envía una venta. Sin respuesta del servidor es «offline» (queda en la cola); un rechazo trae su mensaje. */
export async function sendSale({ saleId, branchId, shiftId, payment, items, at, invoice }: QueuedSale): Promise<SendResult> {
  try {
    const { error } = await actions.registerSale({ saleId, branchId, shiftId, payment, items, soldAt: new Date(at).toISOString(), invoice });
    return error ? { error: error.message } : "ok";
  } catch {
    reportOffline();
    return "offline";
  }
}

export const syncSales = () => sendQueued(sendSale);
