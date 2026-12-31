'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { scroller } from '@/lib/scroll';

/** Native modal dialog: focus trap, Escape and inert background come for free. */
export function Sheet({ label, side, onClose, children }: { label: string; side?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    scroller.lenis?.stop();
    document.documentElement.classList.add('locked');
    return () => {
      d.close();
      scroller.lenis?.start();
      document.documentElement.classList.remove('locked');
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={side ? 'sheet side' : 'sheet'}
      data-lenis-prevent
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-body">
        <button type="button" className="close" onClick={onClose}>Close</button>
        {children}
      </div>
    </dialog>
  );
}
