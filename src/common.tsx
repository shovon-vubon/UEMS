import {
  useEffect,
  useRef,
  useId,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { CalendarDays, X } from "lucide-react";
export function Mark() {
  return (
    <span className="mark">
      <CalendarDays size={25} />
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
