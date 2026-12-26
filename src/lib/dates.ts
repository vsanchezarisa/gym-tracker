// Las fechas de entreno son días locales (YYYY-MM-DD). Nunca usar toISOString() para obtenerlas:
// convierte a UTC y un entreno de madrugada acabaría en el día anterior.

export function toISODate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const today = () => toISODate(new Date())

/** Mediodía local: sumar o restar días es seguro aunque cambie la hora. */
export function parseDate(iso: string): Date {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** Lunes de la semana a la que pertenece la fecha. */
export function weekStart(iso: string): string {
  return addDays(iso, -((parseDate(iso).getDay() + 6) % 7))
}

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('es-ES', o)
  return (iso: string) => f.format(parseDate(iso))
}
export const shortDate = fmt({ day: 'numeric', month: 'short' })
export const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
export const monthName = fmt({ month: 'long', year: 'numeric' })

export function daysAgo(iso: string, from = today()): string {
  const n = Math.round((parseDate(from).getTime() - parseDate(iso).getTime()) / 86_400_000)
  if (n <= 0) return 'hoy'
  if (n === 1) return 'ayer'
  return `hace ${n} días`
}
