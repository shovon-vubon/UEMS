import {
  useEffect,
  useSyncExternalStore,
  useRef,
  useId,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { CalendarDays, Moon, Sun, X } from "lucide-react";
function subscribeToTheme(update: () => void) {
  window.addEventListener("uems-theme", update);
  return () => window.removeEventListener("uems-theme", update);
}
export function ThemeSwitch() {
  const dark = useSyncExternalStore(subscribeToTheme, () => document.documentElement.dataset.theme === "dark");
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  const Icon = dark ? Sun : Moon;
  return (
    <button type="button" aria-label={label} title={label} onClick={() => {
      const theme = dark ? "light" : "dark";
      localStorage.setItem("theme", theme);
      window.dispatchEvent(new Event("uems-theme"));
    }}>
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}
export function Mark() {
  return (
    <span className="mark">
      <img src="/logo.png" alt="" width={44} height={44} />
    </span>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-labelledby={heading}>
      <header>
        <h2 id={heading}>{title}</h2>
        <button className="icon" onClick={close} aria-label="Close">
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Field({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <label className="field">
      <span id={id}>{name}</span>
      {isValidElement(children) &&
      ["input", "select", "textarea"].includes(String(children.type))
        ? cloneElement(
            children as ReactElement<{ "aria-labelledby"?: string }>,
            { "aria-labelledby": id },
          )
        : children}
    </label>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <CalendarDays size={28} />
      <p>{children}</p>
    </div>
  );
}
