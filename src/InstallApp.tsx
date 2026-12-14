import { useState, useSyncExternalStore } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// The browser may offer installation before the user navigates to Settings.
let promptEvent: InstallPrompt | null = null;
let installed = false;
const displayMode = window.matchMedia?.("(display-mode: standalone)");
const subscribers = new Set<() => void>();
const notify = () => subscribers.forEach((listener) => listener());

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  promptEvent = event as InstallPrompt;
  notify();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  promptEvent = null;
  notify();
});
displayMode?.addEventListener("change", notify);

function subscribe(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}

function installState() {
  if (installed || displayMode?.matches || (navigator as Navigator & { standalone?: boolean }).standalone)
    return "installed";
  return promptEvent ? "ready" : "manual";
}

function instructions() {
  if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
    return "In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.";
  if (/Android/.test(navigator.userAgent))
    return "Open the browser menu and choose Install app or Add to Home screen.";
  if (/Mac/.test(navigator.platform) && /Safari\//.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent))
    return "In Safari, choose File, then Add to Dock.";
  return "Look for Install in the address bar or browser menu. If it is unavailable, open this page in Chrome or Edge.";
}

export default function InstallApp() {
  const state = useSyncExternalStore(subscribe, installState);
  const [showHelp, setShowHelp] = useState(false);
  const [busy, setBusy] = useState(false);

  async function install() {
    const event = promptEvent;
    if (!event) { setShowHelp(true); return; }
    setShowHelp(false);
    setBusy(true);
    promptEvent = null;
    notify();
    try {
      await event.prompt();
      await event.userChoice;
    } catch {
      setShowHelp(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article>
      <div>
        <strong>Calendar web app</strong>
        <small role="status">{state === "installed" ? "Installed on this device." :
          showHelp ? instructions() : "Open your agenda directly from your device."}</small>
      </div>
      {state !== "installed" && <button className="primary" disabled={busy} onClick={install}>
        Add to home screen
      </button>}
    </article>
  );
}
