// Keeps a copy of the app itself on the phone, so the Home Screen app opens straight away.
// Your data is never saved here: anything under /api/ always goes to the network.

const SHELL = "yoku-shell-v1";
const NETWORK_WAIT_MS = 3500;

self.addEventListener("install", (event) => {
  event.waitUntil(saveAppShell().catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Other sites (fonts, Google sign-in) and the API are left alone
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  let handled;
  if (request.mode === "navigate") {
    handled = networkFirst(request, "/", (response) => pruneOldAssets(response.clone()));
  } else if (url.pathname.startsWith("/assets/")) {
    // Built files have a fingerprint in their name, so a saved copy never goes stale
    handled = cacheFirst(request);
  } else {
    // Icons, the manifest and other files in public/
    handled = networkFirst(request, url.pathname);
  }
  // If the device won't let us use its storage, just use the network
  event.respondWith(handled.catch(() => fetch(request)));
});

async function saveAppShell() {
  const response = await fetch("/", { cache: "no-store" });
  if (!response.ok) return;
  const cache = await caches.open(SHELL);
  await cache.put("/", response.clone());
  await cache.addAll(assetPaths(await response.text()));
}

function assetPaths(html) {
  return [...new Set(html.match(/\/assets\/[^"'\s)]+/g) || [])];
}

// After a new version is published, drops built files the new page no longer uses
async function pruneOldAssets(response) {
  const keep = new Set(assetPaths(await response.text()));
  if (!keep.size) return;
  const cache = await caches.open(SHELL);
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/assets/") && !keep.has(path)) await cache.delete(request);
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

// Uses the network when it answers in time; otherwise the saved copy, while the network
// carries on in the background to refresh it for next time
async function networkFirst(request, key, afterSave) {
  const cache = await caches.open(SHELL);
  const fromNetwork = fetch(request).then(async (response) => {
    if (response.ok) {
      try {
        await cache.put(key, response.clone());
        if (afterSave) await afterSave(response);
      } catch {}
    }
    return response;
  });
  const saved = await cache.match(key);
  if (!saved) return fromNetwork;
  fromNetwork.catch(() => {});
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_WAIT_MS));
  try {
    return (await Promise.race([fromNetwork, timeout])) || saved;
  } catch {
    return saved;
  }
}
