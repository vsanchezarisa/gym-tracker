import { ChevronDown, Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { go } from '../App'
import { Confirm, Title, useAction, useToast } from '../components/ui'
import { useGym } from '../data/store'
import { byNewest, totalVolume } from '../lib/analytics'
import { longDate, monthName, today } from '../lib/dates'
import { type Draft, draftFromWorkout, groupSets } from '../lib/draft'
import { download, toCSV, toJSON } from '../lib/export'
import { duration, int, setLabel } from '../lib/format'
import type { Workout } from '../lib/types'
import { splitName } from './Train'

const PAGE = 30

export function HistoryScreen({ draft, setDraft }: { draft: Draft | null; setDraft: (d: Draft) => void }) {
  const { data, deleteWorkout } = useGym()
  const toast = useToast()
  const { busy, run } = useAction()
  const [open, setOpen] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [deleting, setDeleting] = useState<Workout | null>(null)
  const names = useMemo(() => new Map([...data.exercises, ...data.routines].map((x) => [x.id, x.name])), [data])
  const sorted = useMemo(() => [...data.workouts].sort(byNewest), [data.workouts])
  const months = [...Map.groupBy(sorted.slice(0, limit), (w) => w.date.slice(0, 7))]

  const edit = (w: Workout) => {
    if (draft) return toast('Tienes una sesión a medias. Termínala o descártala antes')
    setDraft(draftFromWorkout(w))
    go('sesion')
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Title>Historial</Title>
        {sorted.length > 0 && (
          <div className="flex gap-2">
            <button className="btn btn-soft px-3" aria-label="Exportar a CSV" onClick={() => download(`entrenos-${today()}.csv`, toCSV(data), 'text/csv')}><Download size={18} />CSV</button>
            <button className="btn btn-soft px-3" aria-label="Exportar a JSON" onClick={() => download(`entrenos-${today()}.json`, toJSON(data), 'application/json')}><Download size={18} />JSON</button>
          </div>
        )}
      </div>
      {!sorted.length && <p className="mt-4 text-dust">Aquí aparecerán tus entrenos. Empieza el primero en Entrenar.</p>}

      {months.map(([month, list]) => (
        <section key={month} className="mt-6">
          <h2 className="mb-1 font-semibold first-letter:uppercase">{monthName(`${month}-01`)}</h2>
          {list.map((w) => {
            const isOpen = open === w.id
            const volume = totalVolume(w.sets)
            const facts = [
              w.duration_minutes ? duration(w.duration_minutes) : null,
              volume ? `${int(volume)} kg` : null,
              w.sets.length ? `${w.sets.length} ${w.sets.length === 1 ? 'serie' : 'series'}` : null,
            ].filter(Boolean).join(', ')
            const routine = w.routine_id && names.get(w.routine_id)
            return (
              <article key={w.id} className="border-b border-steel">
                <button aria-expanded={isOpen} className="flex min-h-16 w-full cursor-pointer items-center gap-3 py-2 text-left" onClick={() => setOpen(isOpen ? null : w.id)}>
                  <span className="wide w-9 text-center text-2xl tabular-nums">{Number(w.date.slice(8))}</span>
                  <span className="flex-1">
                    <span className="block font-semibold">{routine ? splitName(routine)[0] : 'Entreno libre'}</span>
                    <span className="block text-sm text-dust">{facts}</span>
                  </span>
                  <ChevronDown size={20} className={`text-dust transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="pb-4 pl-12">
                    <p className="text-sm text-dust first-letter:uppercase">{longDate(w.date)}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-3">
                      <div><dt className="text-sm text-dust">Duración</dt><dd className="wide text-xl">{w.duration_minutes ? duration(w.duration_minutes) : 'Sin apuntar'}</dd></div>
                      <div><dt className="text-sm text-dust">Peso total</dt><dd className="wide text-xl">{int(volume)} kg</dd></div>
                    </dl>
                    {groupSets(w).map((g) => (
                      <div key={g.exercise_id} className="mt-2">
                        <h3 className="text-sm font-semibold">{names.get(g.exercise_id)}</h3>
                        <ul className="flex flex-wrap gap-x-4 text-sm tabular-nums">
                          {g.sets.map((s) => <li key={s.id} className={s.set_type === 'warmup' ? 'text-dust' : ''}>{setLabel(s)}{s.set_type === 'warmup' && ' (cal.)'}</li>)}
                        </ul>
                      </div>
                    ))}
                    {(w.cardio_minutes || w.cardio_notes) && <p className="mt-2 text-sm">Cardio: {[w.cardio_minutes && `${w.cardio_minutes} min`, w.cardio_notes].filter(Boolean).join(', ')}</p>}
                    {w.general_notes && <p className="mt-2 text-sm">{w.general_notes}</p>}
                    <div className="mt-3 flex gap-2">
                      <button className="btn btn-soft" onClick={() => edit(w)}>Corregir</button>
                      <button className="btn text-bad" onClick={() => setDeleting(w)}>Borrar</button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </section>
      ))}
      {sorted.length > limit && <button className="btn btn-soft mt-5 w-full" onClick={() => setLimit(limit + PAGE)}>Ver más</button>}
      {deleting && (
        <Confirm title="Borrar entreno" text={`Se borrará el entreno del ${longDate(deleting.date)}. No se puede deshacer.`} action="Borrar" busy={busy}
          onClose={() => setDeleting(null)} onConfirm={() => void run(async () => {
            const { id } = deleting
            setDeleting(null)
            await deleteWorkout(id)
            toast('Entreno borrado')
          })} />
      )}
    </>
  )
}
