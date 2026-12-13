// Escrituras de /app. Ver docs/modelo-de-datos.md.
// RLS es la autorización real: las acciones validan la entrada y traducen los errores. Un archivo por dominio.
import { account } from "./account";
import { billing } from "./billing";
import { businesses } from "./businesses";
import { employees } from "./employees";
import { orders } from "./orders";
import { payables } from "./payables";
import { products } from "./products";
import { promotions } from "./promotions";
import { sales } from "./sales";
import { screen } from "./screen";
import { shifts } from "./shifts";
import { stats } from "./stats";
import { tables } from "./tables";
import { whatsapp } from "./whatsapp";

export const server = {
    ...businesses,
    ...billing,
    ...shifts,
    ...sales,
    ...payables,
    ...orders,
    ...products,
    ...promotions,
    ...employees,
    ...account,
    ...whatsapp,
    ...stats,
    ...tables,
    ...screen
};
