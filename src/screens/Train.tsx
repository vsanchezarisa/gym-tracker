import { Play, Plus } from 'lucide-react'
import { go } from '../App'
import { SignOut } from '../components/SignOut'
import { Plate, Title } from '../components/ui'
import { useGym } from '../data/store'
import { routineColors } from '../lib/colors'
import { daysAgo } from '../lib/dates'
import { type Draft, lastWorkoutOf, newDraft } from '../lib/draft'
import type { Routine } from '../lib/types'

/** "Brazo (Bíceps y Tríceps)" → título y detalle */
export function splitName(name: string): [string, string | null] {
  const m = /^(.+?)\s*\((.+)\)$/.exec(name)
  return m ? [m[1]!, m[2]!] : [name, null]
}

export function Train({ draft, setDraft, onSignOut }: { draft: Draft | null; setDraft: (d: Draft) => void; onSignOut?: () => void }) {
  const { data } = useGym()
  const routines = data.routines.filter((r) => !r.archived).sort((a, b) => a.position - b.position)
  const colors = routineColors(routines)
  const start = (r: Routine | null) => {
    setDraft(newDraft(data, r))
    go('sesion')
  }
  const current = draft && data.routines.find((r) => r.id === draft.routine_id)

  return (
    <div className="flex min-h-full flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <Title>¿Qué toca hoy?</Title>
        {onSignOut && <SignOut label="Salir" className="-mt-1 -mr-4 min-h-11 shrink-0 cursor-pointer px-4 text-sm font-semibold text-plate" onSignOut={onSignOut} />}
      </div>
      {draft && (
        <button className="btn btn-main min-h-16 justify-start text-left" onClick={() => go('sesion')}>
          <Play fill="currentColor" className="shrink-0" />
          <span>
            {draft.editing ? 'Seguir corrigiendo' : 'Continuar'}: {current ? splitName(current.name)[0] : 'Entreno libre'}
            <span className="block text-sm font-medium">Termínalo o descártalo para empezar otro</span>
          </span>
        </button>
      )}
      {routines.map((r) => {
        const [name, detail] = splitName(r.name)
        const last = lastWorkoutOf(data.workouts, r.id)
        return (
          <button key={r.id} disabled={!!draft} onClick={() => start(r)}
            className="relative min-h-24 flex-1 cursor-pointer overflow-hidden rounded-xl bg-rack py-3 pr-28 pl-4 text-left transition-transform active:scale-[.98] disabled:cursor-default disabled:opacity-45">
            <Plate color={colors.get(r.id)!} className="absolute top-1/2 -right-12 w-36 -translate-y-1/2" />
            <span className="wide block text-xl leading-tight">{name}</span>
            {detail && <span className="block text-sm">{detail}</span>}
            <span className="mt-0.5 block text-sm text-dust">{last ? `Última vez ${daysAgo(last.date)}` : 'Aún sin entrenar'}</span>
          </button>
        )
      })}
      {!routines.length && <p className="text-dust">No tienes rutinas. Crea una en la pestaña Rutinas o empieza un entreno libre.</p>}
      <button className="btn btn-soft" disabled={!!draft} onClick={() => start(null)}><Plus size={20} />Entreno libre o solo cardio</button>
    </div>
  )
}
