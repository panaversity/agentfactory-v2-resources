// Lab 38, Task 5: measure quiet. Precision: of the alerts sent, how many mattered. Recall: of the events that mattered, how many were alerted.
// With nothing sent, or nothing that mattered, the measure is undefined: a quiet day says nothing about precision, and it is not zero.
type Evt = { id: string; material?: boolean };
type Sent = { eventId: string };

export function score(events: Evt[], sent: Sent[]) {
  const material = new Set(events.filter((e) => e.material).map((e) => e.id));
  const hits = sent.filter((n) => material.has(n.eventId)).length;
  const caught = [...material].filter((id) => sent.some((n) => n.eventId === id)).length;
  return {
    precision: sent.length ? hits / sent.length : ("undefined" as const),
    recall: material.size ? caught / material.size : ("undefined" as const),
  };
}
