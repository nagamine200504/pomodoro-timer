// ============================================================
// service-worker.js — オフライン対応の担当
//
// Service Worker は、ページとは別に裏で動くプログラム。
// 最初に開いたとき、アプリのファイルをキャッシュ（保存）しておき、
// 次からはネットがなくてもキャッシュから開けるようにする。
//
// ファイルを更新したら CACHE_NAME の数字を上げること。
// 古いキャッシュが消えて、新しいファイルが保存され直す。
// ============================================================

const CACHE_NAME = "pomodoro-v6";
const FILES_TO_CACHE = [
  ".",
  "index.html",
  "style.css",
  "app.js",
  "firebase-config.js",
  "manifest.webmanifest",
  "icons/icon-192-v2.png",
  "icons/icon-512-v2.png",
];

// インストール時: ファイルをまとめてキャッシュする
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES_TO_CACHE))
  );
  self.skipWaiting();
});

// 有効化時: 古いバージョンのキャッシュを消す
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

// 取得時: まずネットから取り、取れたらキャッシュも更新する。
// ネットが使えないときだけキャッシュを使う（network-first）。
// キャッシュ優先にすると、更新したのに古い画面が出続けることがあるため。
self.addEventListener("fetch", (event) => {
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
