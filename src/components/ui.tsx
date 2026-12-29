import { X } from 'lucide-react'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'

// ───────────── Avisos ─────────────

const ToastCtx = createContext<(text: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null)
  const show = useCallback((text: string) => setToast((t) => ({ text, n: (t?.n ?? 0) + 1 })), [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])
  return (
    <ToastCtx value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-50 mx-auto max-w-[430px] px-4">
        {toast && <p className="rounded-lg bg-chalk px-4 py-3 font-medium text-mat">{toast.text}</p>}
      </div>
    </ToastCtx>
  )
}

/** Ejecuta una acción que puede fallar: enseña el error y evita dobles pulsaciones. */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}

// ───────────── Hoja inferior ─────────────

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === ref.current) onClose() }}
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-[430px] overflow-y-auto rounded-t-2xl bg-rack text-chalk"
    >
      <div className="p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="wide text-xl">{title}</h2>
          <IconButton label="Cerrar" onClick={onClose}><X /></IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, text, action, busy, onConfirm, onClose }: {
  title: string; text: string; action: string; busy?: boolean; onConfirm: () => void; onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="mb-5 text-dust">{text}</p>
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-soft" onClick={onClose}>Cancelar</button>
        <button className="btn btn-main" disabled={busy} onClick={onConfirm}>{action}</button>
      </div>
    </Sheet>
  )
}

export function IconButton({ label, children, ...rest }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button {...rest} type="button" aria-label={label} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-dust active:bg-steel disabled:opacity-30">
      {children}
    </button>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1 block text-sm text-dust">{label}</span>{children}</label>
}

export const Title = ({ children }: { children: ReactNode }) => <h1 className="wide text-[28px] leading-tight">{children}</h1>

// ───────────── Disco ─────────────

/** Disco con el día del mes. El centro oscuro hace que el número se lea igual sobre cualquier color. */
export function DayPlate({ color, day }: { color: string; day: number }) {
  return (
    <span style={{ background: color }} className="grid size-11 shrink-0 place-items-center rounded-full">
      <span className="grid size-8 place-items-center rounded-full bg-mat font-semibold tabular-nums">{day}</span>
    </span>
  )
}

export function Plate({ color, className }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <circle cx="50" cy="50" r="50" fill={color} />
      <circle cx="50" cy="50" r="39" fill="none" stroke="#17212b" strokeOpacity=".35" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="18" fill="#c9d3da" />
      <circle cx="50" cy="50" r="8" fill="#17212b" />
    </svg>
  )
}
