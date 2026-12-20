"use client";
// Small accessible modal used by the payment approval and rejection dialogs.
import { useEffect, useRef, type ReactNode } from "react";

export default function Dialog({ title, description, onClose, children, busy }: { title: string; description?: string; onClose: () => void; children: ReactNode; busy?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);

  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("textarea, input, button")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busyRef.current) closeRef.current();
      if (event.key === "Tab" && panel.current) {
        const focusable = [...panel.current.querySelectorAll<HTMLElement>("button, textarea, input, select, a[href]")].filter((el) => !el.hasAttribute("disabled"));
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#173b34]/40 p-0 sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title" className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:max-w-lg sm:rounded-2xl">
        <h2 id="payment-dialog-title" className="text-lg font-semibold text-[#173b34]">{title}</h2>
        {description && <p className="mt-1 text-sm leading-6 text-[#77857d]">{description}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
