import { ArrowDown, ArrowUp, ChevronRight, Plus, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { ExerciseForm, ExercisePicker, newExercise } from '../components/exercises'
import { Confirm, Field, IconButton, Plate, Sheet, Title, useAction, useToast } from '../components/ui'
import { useGym } from '../data/store'
import { freeColor, PLATES, routineColors } from '../lib/colors'
import { type Exercise, MUSCLE_GROUPS, type Routine } from '../lib/types'

export function RoutinesScreen({ onSignOut }: { onSignOut?: () => void }) {
  const { data, pending } = useGym()
  const [routine, setRoutine] = useState<Routine | null>(null)
  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [leaving, setLeaving] = useState(false)
  const routines = data.routines.filter((r) => !r.archived).sort((a, b) => a.position - b.position)
  const colors = routineColors(routines)
  const active = data.exercises.filter((e) => !e.archived)
  const row = 'flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 border-b border-steel py-2 text-left font-medium'

  return (
    <>
      <Title>Rutinas</Title>
      <div className="mt-2">
        {routines.map((r) => (
          <button key={r.id} className={row} onClick={() => setRoutine(r)}>
            <Plate color={colors.get(r.id)!} className="size-8 shrink-0" />
            <span className="flex-1">{r.name}<span className="block text-sm font-normal text-dust">{r.exercise_ids.length} ejercicios</span></span>
            <ChevronRight size={20} className="shrink-0 text-dust" />
          </button>
        ))}
      </div>
      <button className="btn btn-soft mt-4 w-full" onClick={() => setRoutine({ id: crypto.randomUUID(), name: '', position: Math.max(-1, ...data.routines.map((r) => r.position)) + 1, color: freeColor(data.routines), archived: false, exercise_ids: [] })}><Plus size={20} />Nueva rutina</button>

      <h2 className="wide mt-10 text-xl">Ejercicios</h2>
      <button className="btn btn-soft mt-3 w-full" onClick={() => setExercise(newExercise())}><Plus size={20} />Nuevo ejercicio</button>
      {MUSCLE_GROUPS.map((g) => {
        const list = active.filter((e) => e.muscle_group === g).sort((a, b) => a.name.localeCompare(b.name))
        return list.length > 0 && (
          <section key={g} className="mt-5">
            <h3 className="text-sm text-dust">{g}</h3>
            {list.map((e) => <button key={e.id} className={row} onClick={() => setExercise(e)}>{e.name}<ChevronRight size={20} className="shrink-0 text-dust" /></button>)}
          </section>
        )
      })}
      {onSignOut && <button className="btn mt-8 w-full text-dust" onClick={() => (pending ? setLeaving(true) : onSignOut())}>Cerrar sesión</button>}

      {routine && <RoutineForm key={routine.id} initial={routine} onClose={() => setRoutine(null)} />}
      {exercise && <ExerciseForm key={exercise.id} initial={exercise} onClose={() => setExercise(null)} />}
      {leaving && <Confirm title="Hay cambios sin subir" text="Se quedan en este móvil y se subirán cuando vuelvas a entrar con esta cuenta." action="Cerrar sesión" onClose={() => setLeaving(false)} onConfirm={() => onSignOut?.()} />}
    </>
  )
}

function RoutineForm({ initial, onClose }: { initial: Routine; onClose: () => void }) {
  const { data, saveRoutine, archive } = useGym()
  const toast = useToast()
  const { busy, run } = useAction()
  const active = new Map(data.exercises.filter((e) => !e.archived).map((e) => [e.id, e.name]))
  const [name, setName] = useState(initial.name)
  const [color, setColor] = useState(() => routineColors(data.routines).get(initial.id) ?? initial.color ?? freeColor(data.routines))
  const [ids, setIds] = useState(() => initial.exercise_ids.filter((id) => active.has(id)))
  const [view, setView] = useState<'form' | 'pick' | 'delete'>('form')
  const exists = data.routines.some((r) => r.id === initial.id)
  const swap = (i: number, j: number) => setIds(ids.map((id, k) => (k === i ? ids[j]! : k === j ? ids[i]! : id)))

  if (view === 'pick') return <ExercisePicker exclude={ids} onClose={() => setView('form')} onPick={(id) => { setIds([...ids, id]); setView('form') }} />
  if (view === 'delete') {
    return <Confirm title="Eliminar rutina" text="Desaparece de Entrenar. Los entrenos que hiciste con ella se conservan." action="Eliminar" busy={busy} onClose={() => setView('form')}
      onConfirm={() => void run(async () => { await archive('routines', initial.id); toast('Rutina eliminada'); onClose() })} />
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => { await saveRoutine({ ...initial, name: name.trim(), color, exercise_ids: ids }); toast('Rutina guardada'); onClose() })
  }
  return (
    <Sheet title={exists ? 'Editar rutina' : 'Nueva rutina'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3">
        <Field label="Nombre"><input className="field" required maxLength={60} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <fieldset>
          <legend className="mb-1 text-sm text-dust">Color del disco (en Entrenar y en el calendario)</legend>
          <div className="grid grid-cols-5 justify-items-center gap-y-2">
            {PLATES.map((p) => (
              <label key={p.color} title={p.name} className="cursor-pointer rounded-full border-3 border-transparent p-0.5 has-checked:border-chalk has-focus-visible:outline-3 has-focus-visible:outline-plate">
                <input type="radio" name="color" aria-label={p.name} className="sr-only" checked={color === p.color} onChange={() => setColor(p.color)} />
                <Plate color={p.color} className="size-10" />
              </label>
            ))}
          </div>
        </fieldset>
        <ol>
          {ids.map((id, i) => (
            <li key={id} className="flex items-center border-b border-steel/60">
              <span className="flex-1 font-medium">{active.get(id)}</span>
              <IconButton label={`Subir ${active.get(id)}`} disabled={i === 0} onClick={() => swap(i, i - 1)}><ArrowUp size={18} /></IconButton>
              <IconButton label={`Bajar ${active.get(id)}`} disabled={i === ids.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown size={18} /></IconButton>
              <IconButton label={`Quitar ${active.get(id)}`} onClick={() => setIds(ids.filter((x) => x !== id))}><X size={18} /></IconButton>
            </li>
          ))}
        </ol>
        <button type="button" className="btn btn-soft" onClick={() => setView('pick')}><Plus size={20} />Añadir ejercicio</button>
        <button className="btn btn-main" disabled={busy}>Guardar rutina</button>
        {exists && <button type="button" className="btn text-bad" onClick={() => setView('delete')}>Eliminar rutina</button>}
      </form>
    </Sheet>
  )
}
