const CACHE = "todasaude-paciente-shell-v1";
const PRECACHE = [
  "/",
  "/entrar",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
  for (const pagina of ["/", "/entrar"]) {
    try {
      const resposta = await fetch(pagina, { cache: "reload" });
      if (!resposta.ok) continue;
      await cache.put(pagina, resposta.clone());
      const html = await resposta.text();
      const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s>]+/g) ?? [])].filter((url) =>
        /\.(?:js|css|woff2?|png|svg)(?:\?|$)/.test(url),
      );
      await Promise.allSettled(assets.map((url) => cache.add(url)));
    } catch {
      // a próxima navegação online completa o cache
    }
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((chaves) =>
        Promise.all(
          chaves
            .filter((chave) => chave.startsWith("todasaude-paciente-shell-") && chave !== CACHE)
            .map((chave) => caches.delete(chave)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js") return;
  if (url.pathname.startsWith("/_next/webpack-hmr")) return;
  if (request.headers.has("range")) return;
  event.respondWith(tratar(request));
});

async function tratar(request) {
  const cache = await caches.open(CACHE);
  try {
    const resposta = await fetch(request);
    if (resposta && resposta.ok) {
      await cache.put(request, resposta.clone()).catch(() => undefined);
    }
    return resposta;
  } catch {
    const salva = await cache.match(request);
    if (salva) return salva;
    if (request.mode === "navigate") {
      const shell = await cache.match("/");
      if (shell) return shell;
    }
    return new Response("Sem conexão.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}
