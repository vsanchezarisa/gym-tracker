import { totalVolume } from '../lib/analytics'
import { groupSets } from '../lib/draft'
import { duration, int, setLabel } from '../lib/format'
import type { Workout } from '../lib/types'

/** Todo lo apuntado en un entreno, solo lectura. `names` traduce el id de cada ejercicio. */
export function WorkoutDetail({ workout: w, names }: { workout: Workout; names: Map<string, string> }) {
  return (
    <>
      <dl className="mt-2 grid grid-cols-2 gap-3">
        <div><dt className="text-sm text-dust">Duración</dt><dd className="wide text-xl">{w.duration_minutes ? duration(w.duration_minutes) : 'Sin apuntar'}</dd></div>
        <div><dt className="text-sm text-dust">Peso total</dt><dd className="wide text-xl">{int(totalVolume(w.sets))} kg</dd></div>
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
    </>
  )
}
