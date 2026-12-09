import type { Workspace } from "./data";
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("uems-calendar", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("agenda");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
let generation = 0;
export async function clearAgenda() {
  ++generation;
  localStorage.removeItem("offline-user");
  sessionStorage.removeItem("offline-user");
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction("agenda", "readwrite");
    t.objectStore("agenda").clear();
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
  db.close();
}
export async function cacheAgenda(w: Workspace) {
  const user = w.me.id,
    mins = w.org.offline_minutes;
  if (!mins || localStorage.getItem("offline-opt/" + user) !== "yes") {
    await clearAgenda();
    return;
  }
  const revision = ++generation;
  const db = await database();
  if (revision !== generation) {
    db.close();
    return;
  }
  const t = db.transaction("agenda", "readwrite"),
    store = t.objectStore("agenda");
  store.clear();
  store.put(
    {
      until: Date.now() + mins * 60000,
      synced: Date.now(),
      zone: w.org.timezone,
      entries: w.events
        .filter(
          (e) =>
            e.offline_allowed &&
            e.visibility === "Organization" &&
            !e.archived &&
            e.status !== "Cancelled",
        )
        .map((e) => ({ title: e.title, start: e.starts })),
    },
    user,
  );
  await new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
  db.close();
  if (revision !== generation) return;
  (localStorage.getItem("remember") === "yes"
    ? localStorage
    : sessionStorage
  ).setItem("offline-user", user);
}
