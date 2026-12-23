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
import { CalendarDays, Plus, Moon, Sun, X } from "lucide-react";
export function AddButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="fab primary"
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={onClick}
    >
      <Plus />
    </button>
  );
}

function subscribeToTheme(update: () => void) {
  window.addEventListener("uems-theme", update);
  return () => window.removeEventListener("uems-theme", update);
}
export function ThemeSwitch() {
  const dark = useSyncExternalStore(
    subscribeToTheme,
    () => document.documentElement.dataset.theme === "dark",
  );
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      className="theme-switch"
      aria-label={label}
      title={label}
      onClick={() => {
        const theme = dark ? "light" : "dark";
        localStorage.setItem("theme", theme);
        window.dispatchEvent(new Event("uems-theme"));
      }}
    >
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
  compact = false,
  children,
}: {
  title: string;
  close: () => void;
  compact?: boolean;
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
    <dialog
      className={compact ? "compact" : undefined}
      ref={ref}
      onClick={(e) => {
        if (compact && e.target === e.currentTarget) close();
      }}
      onCancel={close}
      aria-labelledby={heading}
    >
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
