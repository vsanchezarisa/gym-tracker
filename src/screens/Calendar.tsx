import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { IconButton, Sheet, Title } from '../components/ui'
import { WorkoutDetail } from '../components/workout'
import { useGym } from '../data/store'
import { byNewest } from '../lib/analytics'
import { routineColors } from '../lib/colors'
import { addMonths, longDate, monthGrid, monthName, today } from '../lib/dates'
import type { Workout } from '../lib/types'
import { splitName } from './Train'

const WEEKDAYS = [['L', 'lunes'], ['M', 'martes'], ['X', 'miércoles'], ['J', 'jueves'], ['V', 'viernes'], ['S', 'sábado'], ['D', 'domingo']] as const
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function CalendarScreen() {
  const { data } = useGym()
  const now = today()
  const [month, setMonth] = useState(now.slice(0, 7))
  const [day, setDay] = useState<string | null>(null)
  const names = useMemo(() => new Map([...data.exercises, ...data.routines].map((x) => [x.id, x.name])), [data])
  const byDay = useMemo(() => Map.groupBy([...data.workouts].sort(byNewest), (w) => w.date), [data.workouts])
  const first = useMemo(() => data.workouts.reduce((m, w) => (w.date < m ? w.date : m), now).slice(0, 7), [data.workouts, now])
  // El mismo color de disco que tiene cada rutina en Entrenar.
  const colors = useMemo(() => routineColors(data.routines), [data.routines])

  const routineName = (w: Workout) => {
    const name = w.routine_id && names.get(w.routine_id)
    return name ? splitName(name)[0] : 'Entreno libre'
  }
  const color = (w: Workout) => (w.routine_id && colors.get(w.routine_id)) || 'var(--color-steel)'

  const cells = monthGrid(month)
  const trained = cells.filter((d) => d && byDay.has(d)).length
  const legend = new Map(cells.flatMap((d) => (d && byDay.get(d)) || []).map((w) => [routineName(w), color(w)]))

  return (
    <>
      <Title>Calendario</Title>
      <div className="mt-4 flex items-center justify-between">
        <IconButton label="Mes anterior" disabled={month <= first} onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></IconButton>
        <h2 aria-live="polite" className="text-lg font-semibold">{capital(monthName(`${month}-01`))}</h2>
        <IconButton label="Mes siguiente" disabled={month >= now.slice(0, 7)} onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></IconButton>
      </div>

      <div className="mt-2 grid grid-cols-7 gap-y-1 text-center tabular-nums">
        {WEEKDAYS.map(([letter, name]) => <abbr key={name} title={name} className="pb-1 text-sm text-dust no-underline">{letter}</abbr>)}
        {cells.map((d, i) => {
          if (!d) return <span key={`hueco-${i}`} />
          const list = byDay.get(d)
          const ring = d === now ? 'ring-2 ring-chalk ring-offset-2 ring-offset-mat' : ''
          const n = Number(d.slice(8))
          if (!list) return <span key={d} aria-current={d === now ? 'date' : undefined} className={`mx-auto grid size-11 place-items-center rounded-full text-dust ${ring}`}>{n}</span>
          return (
            <button key={d} aria-current={d === now ? 'date' : undefined} aria-label={`${longDate(d)}: ${list.map(routineName).join(', ')}`} onClick={() => setDay(d)}
              style={{ background: color(list[0]!) }} className={`mx-auto grid size-11 cursor-pointer place-items-center rounded-full transition-transform active:scale-90 ${ring}`}>
              {/* El centro oscuro del disco: el número se lee igual sobre cualquier color. */}
              <span className="grid size-8 place-items-center rounded-full bg-mat font-semibold">{n}</span>
            </button>
          )
        })}
      </div>

      <p className="mt-6"><span className="wide text-4xl tabular-nums">{trained}</span> <span className="text-dust">{trained === 1 ? 'día entrenado' : 'días entrenados'} este mes</span></p>
      {legend.size > 0 && (
        <>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {[...legend].map(([name, c]) => (
              <li key={name} className="flex items-center gap-2"><span aria-hidden style={{ background: c }} className="size-3 rounded-full" />{name}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-dust">Toca un día para ver lo que hiciste.</p>
        </>
      )}

      {day && (
        <Sheet title={capital(longDate(day))} onClose={() => setDay(null)}>
          {byDay.get(day)?.map((w) => (
            <section key={w.id} className="mb-5 last:mb-0">
              <h3 className="text-lg font-semibold">{routineName(w)}</h3>
              <WorkoutDetail workout={w} names={names} />
            </section>
          ))}
        </Sheet>
      )}
    </>
  )
}
