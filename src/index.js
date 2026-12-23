export default {
  fetch() {
    return new Response("FashionIQ Worker is running.", {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  },
};
