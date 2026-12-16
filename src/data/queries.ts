// Única entrada a los datos para las páginas de /app. Ver docs/modelo-de-datos.md.
// Todas las consultas usan el cliente de Supabase de la persona: RLS decide qué filas ve.
// Cada módulo tiene una sola tarea; aquí solo se re-exportan.
export * from "./session"; // sesión, negocios y rol de la persona
export * from "./routes"; // rutas de /app y color de sucursal
export * from "./branch"; // página de sucursal y barra del turno
export * from "./business"; // páginas del negocio
export { exportMyData } from "./account"; // descargar tus datos
export { byPeriod, expensesByCategory, isLowStock, sum, totalsBy } from "./cash"; // cuentas puras
export { branchImages, businessImages, headerBackdrop, closesBetween, CLOSES_PAGE_SIZE, movements, openOrders, orderLabels, receiptUrls, saleInvoices, saleLines, stockDeliveries, stockMoves, stockRequests } from "./shared";
export { currentQuote, founderPromo, ownedBusinesses, type FounderPromo, paymentDetails, planCharges, referralClaimable, referralFreeMonthAt, referralInvite, referralPerks, trialOffer } from "./billing"; // cobro de planes
export { affiliateSummary, commissionsByPeriod, referralStatus, type Commission } from "./affiliate"; // programa de afiliados
export { branchOvertime, OVERTIME_STATUSES, type Overtime } from "./overtime"; // horas extra de la sucursal
export { pendingOrders, type PendingOrder } from "./orders"; // pedidos pendientes: encargos y envíos
export { DIRECTORY_PAGE_SIZE, directoryBusiness, joinRequests, searchBusinesses, type DirectoryBusiness, type DirectoryProfile, type JoinRequest } from "./directory"; // Buscar y pedidos para unirse
export { aiIdeas, businessStats, statsPeriods, statsRange, type AiIdea, type BusinessStats } from "./stats"; // estadísticas del Resumen
export { daysSince, hourSpan, peakHour, trend, weekdayName, weekdayRange } from "./insights";
export { today } from "@/lib/dates";
export { expenseCategories, fixedChanges, paidSince, payables, type ExpenseCategory, type FixedChange, type FixedExpense, type OutsidePayment, type Payable } from "./payables"; // gastos fijos y pendientes
export { businessPromotions, promotionsToday, type Promotion } from "./promotions"; // promociones con descuento
export { myNews, NEWS_SEEN_COOKIE } from "./news"; // novedades de la app
export { INBOX_PAGE_SIZE, inboxCounts, inboxPage, type InboxFilters } from "./inbox"; // Bandeja de avisos
export { whatsappState, type WaConversation, type WhatsappState } from "./whatsapp"; // asistente de WhatsApp
export { salonReport, voidsBy, prepByStation, type SalonReport, type Void, salonSetup, floor, tabById, tabMenu, tabDiscount, payQrUrl, type DiningTable, type Dish, type Station, type Tab, type TabItem, type ItemState, type FloorTable, type MenuDish } from "./tables"; // mesas y cocina
export { isWaiter } from "./routes";
export { payoutQrUrl } from "./account"; // QR de cobro del afiliado
