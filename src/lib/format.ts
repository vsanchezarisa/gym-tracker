import type { Drop } from './types'

const nf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2, useGrouping: false })
const n0 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' })
const n1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })

export const kg = (n: number) => nf.format(n)
export const int = (n: number) => n0.format(n)
export const dec1 = (n: number) => n1.format(n)
/** 14.250 kg → "14,3 t"; por debajo de una tonelada, en kg. */
export const tonnage = (n: number) => (n >= 1000 ? `${n1.format(n / 1000)} t` : `${n0.format(n)} kg`)

/** Acepta "82,5" y "82.5": el teclado decimal del iPhone en español escribe coma. */
export function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null
  return Number(t)
}

/** 65 → "1 h 5 min" */
export function duration(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ')
}

/** El 4 es el tope de la escala y significa "4 o más". */
export const rirLabel = (rir: number) => (rir >= 4 ? '4+' : String(rir))

/** "80 × 8 @2"; un drop set, "80 × 8 → 60 × 6". Solo puede partirse en dos líneas tras una flecha. */
export function setLabel(s: { weight_kg: number; reps: number; rir: number | null; drops?: Drop[] | null }): string {
  const main = `${kg(s.weight_kg)} × ${s.reps}${s.rir === null ? '' : ` @${rirLabel(s.rir)}`}`
  return [main, ...(s.drops ?? []).map((d) => `${kg(d.weight_kg)} × ${d.reps}`)].map((x) => x.replaceAll(' ', '\u00a0')).join('\u00a0→ ')
}
