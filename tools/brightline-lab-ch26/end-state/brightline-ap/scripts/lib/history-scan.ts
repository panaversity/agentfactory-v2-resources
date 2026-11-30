// Lab 23, Task 9, step 5: no sign-in token may appear anywhere in a session's history (23.10).
// An event is flagged if it contains the word "Bearer", or a string shaped like a signed token:
// three dot-separated parts, the first starting "eyJ". Only event ids are ever reported.
const BEARER = /\bBearer\b/;
const SIGNED_TOKEN = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/;

export function flaggedEvents(events: readonly { id?: string }[]): string[] {
  const out: string[] = [];
  events.forEach((e, i) => {
    const text = JSON.stringify(e);
    if (BEARER.test(text) || SIGNED_TOKEN.test(text)) out.push(e.id ?? `event ${i + 1} (no id)`);
  });
  return out;
}
