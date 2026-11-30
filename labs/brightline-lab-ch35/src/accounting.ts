// The accounting systems, read-only. The lab ships this file.
// fixtures/invoices.json is Brightline's own (Labs 33 and 34); fixtures/platform/invoices.json
// holds the two client companies' invoices (Lab 35), each with its tenant.
import invoices from "../fixtures/invoices.json";
import tenantInvoices from "../fixtures/platform/invoices.json";

export type Invoice = { id: string; supplier: string; amount: string; po: string; poAmount: string; tenant?: string; note?: string };
const all: Invoice[] = [...(invoices as Invoice[]).map((i) => ({ ...i, tenant: "brightline" })), ...(tenantInvoices as Invoice[])];
const byId = new Map(all.map((i) => [i.id, i]));

export const accounting = {
  invoice: (id: string) => byId.get(id),
  /** Lab 35: a tenant's own invoices only. The tenant comes from trusted code, never from a model. */
  search: (tenant: string, q: string) => all.filter((i) => i.tenant === tenant && (i.id.includes(q) || i.supplier.includes(q))).map((i) => i.id),
  purchaseOrder: (po: string) => {
    const i = all.find((x) => x.po === po);
    return i ? { po: i.po, amount: i.poAmount, supplier: i.supplier, open: true } : undefined;
  },
};
