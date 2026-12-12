// Lab 38: Pi Durable's signal for an approval answer. Only the Pi adapter knows this shape.
import { defineSignal } from "@earendil-works/pi-durable";
import { bool, obj, str } from "@earendil-works/pi-schema";

export const Approval = defineSignal({
  name: "app.approval", version: 1,
  schema: obj({ approved: bool(), by: str(), reason: str() }),
});
