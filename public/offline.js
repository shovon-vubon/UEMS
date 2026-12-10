const user =
  sessionStorage.getItem("offline-user") ||
  localStorage.getItem("offline-user");
function sessionExpiry() {
  try {
    const session = JSON.parse(
      localStorage.getItem("uems.auth") ||
        sessionStorage.getItem("uems.auth") ||
        "null",
    );
    const expiry = Number(session?.expires_at) * 1000;
    return session?.user?.id === user && Number.isFinite(expiry) ? expiry : 0;
  } catch {
    return 0;
  }
}
let snapshotExpiry = Infinity;
function hideExpired() {
  if (
    !user ||
    Date.now() >= Math.min(sessionExpiry(), snapshotExpiry) ||
    user !==
      (sessionStorage.getItem("offline-user") ||
        localStorage.getItem("offline-user"))
  ) {
    document.querySelector("ul").replaceChildren();
    document.querySelector("#synced").textContent = "";
    return true;
  }
  return false;
}
window.addEventListener("storage", hideExpired);
window.addEventListener("pageshow", hideExpired);
document.addEventListener("visibilitychange", hideExpired);
if (user && !hideExpired()) {
  const request = indexedDB.open("uems-calendar", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("agenda");
  request.onsuccess = () => {
    const db = request.result;
    const tx = db.transaction("agenda", "readwrite"),
      s = tx.objectStore("agenda"),
      r = s.get(user);
    r.onsuccess = () => {
      const snapshot = r.result;
      snapshotExpiry = Number.isFinite(snapshot?.until) ? snapshot.until : 0;
      if (hideExpired()) {
        s.delete(user);
        return;
      }
      const text = document.querySelector("#synced");
      text.textContent =
        "Last synchronized " + new Date(snapshot.synced).toLocaleString();
      for (const item of snapshot.entries) {
        const li = document.createElement("li");
        li.textContent =
          new Date(item.start).toLocaleString(undefined, {
            timeZone: snapshot.zone,
          }) +
          " · " +
          item.title;
        document.querySelector("ul").appendChild(li);
      }
      setTimeout(
        () => location.reload(),
        Math.min(
          86400000,
          Math.min(snapshot.until, sessionExpiry()) - Date.now(),
        ),
      );
    };
    tx.oncomplete = () => db.close();
  };
}
