/* Bimaristan service worker.
 *
 * Deliberately small and safe:
 *  - It NEVER stores pages, API answers or anything that belongs to a signed-in
 *    person. Those always come fresh from the network.
 *  - It only keeps the app's own static files (scripts, styles, fonts, icons,
 *    avatars) so the app opens faster and the icon/shell load on a weak connection.
 *  - If a page cannot be reached at all, it shows a friendly offline page.
 *  - It keeps the "offline books" (/offline-books) and "offline MCQs" (/offline-qcm) pages so books saved on the phone open
 *    without internet. That page holds no personal data: the saved books live encrypted in
 *    the app's own storage, not in this cache.
 * Change CACHE when you want phones to drop the old static files.
 */
const CACHE = "bimaristan-static-v4";
const OFFLINE_URL = "/offline.html";
const OFFLINE_BOOKS = "/offline-books";
const OFFLINE_PAGES = [OFFLINE_BOOKS, "/offline-qcm"];
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/avatars/")
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch Supabase, payments, fonts CDN...
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  // Pages: always the network; offline page only if the network is unreachable.
  if (req.mode === "navigate") {
    if (OFFLINE_PAGES.includes(url.pathname)) {
      const page = url.pathname;
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(page, copy));
            }
            return res;
          })
          .catch(() => caches.match(page).then((hit) => hit || caches.match(OFFLINE_URL)))
      );
      return;
    }
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // Static files: serve the saved copy, refresh it in the background.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const refresh = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || refresh;
      })
    );
  }
});
