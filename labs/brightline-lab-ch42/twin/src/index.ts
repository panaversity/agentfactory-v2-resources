// The site twin's Worker (Lab 42). Empty until Task 2 builds it: every request is answered 501.
export default {
  async fetch(): Promise<Response> {
    return new Response("the site twin is not built yet (Lab 42, Task 2)", { status: 501 });
  },
};
