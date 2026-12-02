Read the invoice below and return its fields as one JSON object, and nothing else: no words before it, no words after it, and no code fence.

The object has exactly these eight fields:

- `number`: the invoice number, as printed, such as INV-8301.
- `vendorId`: Brightline's own number for the vendor, as the invoice gives it, such as V001.
- `invoiceDate`: the invoice's date, written YYYY-MM-DD.
- `terms`: the payment terms.
- `poNumber`: the purchase order number, such as PO-7001, or null when the invoice names none.
- `subtotalCents`: the amount before tax, in whole cents. $4,488.37 is 448837.
- `taxCents`: the tax, in whole cents. Use 0 when the invoice shows no tax.
- `amountCents`: the total, including tax, in whole cents.

Copy every value from the invoice. Never work one out, and never guess one.
