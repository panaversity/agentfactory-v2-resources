// Brightline's accounting system, read-only, from fixtures/invoices.json. The lab ships this file.
import invoices from "../fixtures/invoices.json";

export type Invoice = { id: string; supplier: string; amount: string; po: string; poAmount: string };
const byId = new Map((invoices as Invoice[]).map((i) => [i.id, i]));

export const accounting = {
  invoice: (id: string) => byId.get(id),
  purchaseOrder: (po: string) => {
    const i = (invoices as Invoice[]).find((x) => x.po === po);
    return i ? { po: i.po, amount: i.poAmount, supplier: i.supplier, open: true } : undefined;
  },
};
