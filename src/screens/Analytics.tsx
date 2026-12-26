import { ArrowUp, Equal, Flame, TrendingDown } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { BarChart, LineChart } from '../components/charts'
import { Title } from '../components/ui'
import { useGym } from '../data/store'
import { type AlertKind, allAlerts, exerciseSessions, weeklyVolume } from '../lib/analytics'
import { addDays, shortDate, today, weekStart } from '../lib/dates'
import { dec1, int, setLabel, tonnage } from '../lib/format'
import { MUSCLE_GROUPS, type MuscleGroup } from '../lib/types'

const ALERTS: Record<AlertKind, { label: string; color: string; Icon: typeof Flame }> = {
  decline: { label: 'Rendimiento a la baja', color: 'text-bad', Icon: TrendingDown },
  fatigue: { label: 'Posible fatiga', color: 'text-warn', Icon: Flame },
  stall: { label: 'Estancado', color: 'text-dust', Icon: Equal },
  ready: { label: 'Listo para subir', color: 'text-good', Icon: ArrowUp },
}
const RANGES = [8, 12, 26] as const

export function AnalyticsScreen() {
  const { data } = useGym()
  const [weeks, setWeeks] = useState<number>(12)
  if (!data.workouts.some((w) => w.sets.length)) {
    return <><Title>Analítica</Title><p className="mt-4 text-dust">Guarda tu primer entreno para ver aquí tu volumen y tu progreso. Los avisos necesitan tres sesiones del mismo ejercicio.</p></>
  }
  return <Content weeks={weeks} setWeeks={setWeeks} />
}

function Content({ weeks, setWeeks }: { weeks: number; setWeeks: (n: number) => void }) {
  const { data } = useGym()
  const now = today()
  const alerts = useMemo(() => allAlerts(data.workouts, data.exercises, now), [data, now])
  const names = useMemo(() => new Map(data.exercises.map((e) => [e.id, e.name])), [data.exercises])
  const trained = useMemo(() => {
    const count = new Map<string, number>()
    for (const w of data.workouts) for (const id of new Set(w.sets.filter((s) => s.set_type === 'working').map((s) => s.exercise_id))) count.set(id, (count.get(id) ?? 0) + 1)
    return data.exercises.filter((e) => count.has(e.id)).sort((a, b) => count.get(b.id)! - count.get(a.id)! || a.name.localeCompare(b.name))
  }, [data])
  const [exercise, setExercise] = useState<string | null>(null)
  const progress = useRef<HTMLElement>(null)
  const selected = exercise ?? trained[0]?.id

  return (
    <>
      <Title>Analítica</Title>
      <section className="mt-4">
        <h2 className="text-lg font-semibold">Avisos</h2>
        {!alerts.length && <p className="text-dust">Nada que revisar en tus últimos entrenos.</p>}
        <ul>
          {alerts.map((a) => {
            const { label, color, Icon } = ALERTS[a.kind]
            return (
              <li key={a.exerciseId} className="border-b border-steel">
                <button className="flex w-full cursor-pointer gap-3 py-3 text-left" onClick={() => { setExercise(a.exerciseId); progress.current?.scrollIntoView({ behavior: 'smooth' }) }}>
                  <Icon size={22} className={`mt-0.5 shrink-0 ${color}`} />
                  <span>
                    <span className="block font-semibold">{names.get(a.exerciseId)}: {label.toLowerCase()}</span>
                    <span className="block text-sm text-dust">{a.detail}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="mt-8 grid grid-cols-3 gap-1 rounded-lg bg-rack p-1" role="group" aria-label="Periodo de las gráficas">
        {RANGES.map((r) => (
          <button key={r} aria-pressed={weeks === r} onClick={() => setWeeks(r)} className={`min-h-11 cursor-pointer rounded-md text-sm font-semibold ${weeks === r ? 'bg-chalk text-mat' : 'text-dust'}`}>{r} semanas</button>
        ))}
      </div>
      <Volume key={weeks} weeks={weeks} />

      <section ref={progress} className="mt-8 scroll-mt-4">
        <h2 className="mb-2 text-lg font-semibold">1RM estimado</h2>
        <select aria-label="Ejercicio" className="field mb-3" value={selected} onChange={(e) => setExercise(e.target.value)}>
          {trained.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        {selected && <Progress key={`${selected}-${weeks}`} id={selected} weeks={weeks} />}
      </section>
    </>
  )
}

function Volume({ weeks }: { weeks: number }) {
  const { data } = useGym()
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null)
  const [index, setIndex] = useState(weeks - 1)
  const volume = useMemo(() => weeklyVolume(data.workouts, data.exercises, weeks, today()), [data, weeks])
  const value = (i: number) => { const w = volume[i]; return w ? (muscle ? (w.byMuscle[muscle] ?? 0) : w.total) : 0 }
  const week = volume[index]!
  const groups = MUSCLE_GROUPS.map((g) => [g, week.byMuscle[g] ?? 0] as const).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  const top = groups[0]?.[1] ?? 1

  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold">Tonelaje semanal</h2>
      <select aria-label="Grupo muscular" className="field mt-2 mb-3" value={muscle ?? ''} onChange={(e) => setMuscle((e.target.value || null) as MuscleGroup | null)}>
        <option value="">Todos los músculos</option>
        {MUSCLE_GROUPS.map((g) => <option key={g}>{g}</option>)}
      </select>
      <p aria-live="polite"><span className="wide text-2xl">{tonnage(value(index))}</span>{' '}
        <span className="text-sm text-dust">{index === weeks - 1 ? 'esta semana, en curso' : `semana del ${shortDate(week.week)}`}</span></p>
      <BarChart points={volume.map((w, i) => ({ date: w.week, value: value(i) }))} selected={index} onSelect={setIndex} format={(n) => (n >= 1000 ? `${dec1(n / 1000)} t` : int(n))} label="Tonelaje por semana" />
      <h3 className="mt-4 mb-1 font-semibold">Reparto {index === weeks - 1 ? 'de esta semana' : `de la semana del ${shortDate(week.week)}`}</h3>
      {!groups.length && <p className="text-sm text-dust">Sin series esa semana. Toca otra barra para ver su reparto.</p>}
      <dl className="grid gap-2">
        {groups.map(([g, v]) => (
          <div key={g} className="grid grid-cols-[6rem_1fr_4rem] items-center gap-2 text-sm">
            <dt>{g}</dt>
            <span aria-hidden className="h-3 rounded-r bg-mark" style={{ width: `${(v / top) * 100}%` }} />
            <dd className="text-right tabular-nums">{tonnage(v)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Progress({ id, weeks }: { id: string; weeks: number }) {
  const { data } = useGym()
  const all = useMemo(() => exerciseSessions(data.workouts, id), [data.workouts, id])
  const since = addDays(weekStart(today()), -7 * (weeks - 1))
  const sessions = all.filter((s) => s.date >= since)
  const [index, setIndex] = useState(sessions.length - 1)
  const cur = sessions[index]
  if (!cur) return <p className="text-dust">Sin sesiones en este periodo. Prueba con uno más largo.</p>
  if (all.every((s) => s.e1rm === 0)) return <p className="text-dust">Lo registras con 0 kg de peso, así que no se puede estimar un 1RM.</p>
  const best = all.reduce((a, b) => (b.e1rm > a.e1rm ? b : a))
  return (
    <>
      <p aria-live="polite"><span className="wide text-2xl">{dec1(cur.e1rm)} kg</span>{' '}
        <span className="text-sm text-dust">el {shortDate(cur.date)}, con {setLabel(cur.best)}</span></p>
      <LineChart points={sessions.map((s) => ({ date: s.date, value: s.e1rm }))} selected={index} onSelect={setIndex} format={dec1} label="1RM estimado por sesión" />
      <p className="mt-1 text-sm">Tu mejor marca: {dec1(best.e1rm)} kg, el {shortDate(best.date)} con {setLabel(best.best)}.</p>
      <details className="mt-2 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-plate">Ver en tabla</summary>
        <table className="w-full tabular-nums">
          <thead><tr className="text-left text-dust"><th className="font-medium">Fecha</th><th className="font-medium">Mejor serie</th><th className="text-right font-medium">1RM est.</th></tr></thead>
          <tbody>{[...sessions].reverse().map((s) => <tr key={s.workoutId} className="border-t border-steel"><td className="py-1.5">{shortDate(s.date)}</td><td>{setLabel(s.best)}</td><td className="text-right">{dec1(s.e1rm)} kg</td></tr>)}</tbody>
        </table>
      </details>
      <p className="mt-2 text-sm text-dust">Fórmula de Epley contando las repeticiones en reserva (@ es el RIR). Por encima de unas 12 repeticiones es solo orientativo.</p>
    </>
  )
}
