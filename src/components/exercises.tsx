import { Plus } from 'lucide-react'
import { type FormEvent, useMemo, useState } from 'react'
import { useGym } from '../data/store'
import { type Exercise, MUSCLE_GROUPS, type MuscleGroup } from '../lib/types'
import { Confirm, Field, Sheet, useAction, useToast } from './ui'

export const newExercise = (name = '', muscle_group: MuscleGroup = 'Pecho'): Exercise =>
  ({ id: crypto.randomUUID(), name, muscle_group, notes: null, archived: false })

// ───────────── Selector de ejercicio ─────────────

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function ExercisePicker({ exclude, onPick, onClose }: { exclude: string[]; onPick: (id: string) => void; onClose: () => void }) {
  const { data } = useGym()
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  const groups = useMemo(() => {
    const hidden = new Set(exclude)
    const list = data.exercises.filter((e) => !e.archived && !hidden.has(e.id) && plain(`${e.name} ${e.muscle_group}`).includes(plain(q)))
    return MUSCLE_GROUPS.map((g) => [g, list.filter((e) => e.muscle_group === g)] as const).filter(([, l]) => l.length)
  }, [data.exercises, exclude, q])
  if (creating) {
    // Lo más probable es que sea del mismo músculo que el último de la lista.
    const near = data.exercises.find((e) => e.id === exclude[exclude.length - 1])
    return <ExerciseForm initial={newExercise(q.trim(), near?.muscle_group)} onClose={() => setCreating(false)} onSaved={onPick} />
  }
  return (
    <Sheet title="Añadir ejercicio" onClose={onClose}>
      <input className="field mb-3" type="search" placeholder="Buscar por nombre o músculo" aria-label="Buscar ejercicio" value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="btn btn-soft mb-3 w-full" onClick={() => setCreating(true)}>
        <Plus size={20} className="shrink-0" /><span className="truncate">{q.trim() ? `Crear "${q.trim()}"` : 'Crear ejercicio nuevo'}</span>
      </button>
      <div className="h-[50dvh] overflow-y-auto">
        {!groups.length && <p className="text-dust">No hay ejercicios que coincidan.</p>}
        {groups.map(([g, list]) => (
          <section key={g} className="mb-3">
            <h3 className="text-sm text-dust">{g}</h3>
            {list.map((e) => (
              <button key={e.id} className="block min-h-12 w-full cursor-pointer border-b border-steel/60 text-left font-medium active:bg-steel" onClick={() => onPick(e.id)}>
                {e.name}
              </button>
            ))}
          </section>
        ))}
      </div>
    </Sheet>
  )
}

export function ExerciseForm({ initial, onClose, onSaved }: {
  initial: Exercise; onClose: () => void; onSaved?: (id: string) => void
}) {
  const { data, saveExercise, archive } = useGym()
  const toast = useToast()
  const { busy, run } = useAction()
  const [name, setName] = useState(initial.name)
  const [group, setGroup] = useState<MuscleGroup>(initial.muscle_group)
  const [notes, setNotes] = useState(initial.notes ?? '')
  const [deleting, setDeleting] = useState(false)
  const exists = data.exercises.some((e) => e.id === initial.id)

  if (deleting) {
    return <Confirm title="Eliminar ejercicio" text="Se quita del catálogo y de tus rutinas. Tus series antiguas y su gráfica se conservan." action="Eliminar" busy={busy} onClose={() => setDeleting(false)}
      onConfirm={() => void run(async () => { await archive('exercises', initial.id); toast('Ejercicio eliminado'); onClose() })} />
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => { await saveExercise({ ...initial, name: name.trim(), muscle_group: group, notes: notes.trim() || null }); toast('Ejercicio guardado'); (onSaved ?? onClose)(initial.id) })
  }
  return (
    <Sheet title={exists ? 'Editar ejercicio' : 'Nuevo ejercicio'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3">
        <Field label="Nombre"><input className="field" required maxLength={80} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Grupo muscular">
          <select className="field" value={group} onChange={(e) => setGroup(e.target.value as MuscleGroup)}>{MUSCLE_GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
        </Field>
        <Field label="Notas (se ven al entrenar)"><textarea className="field py-2" rows={2} placeholder="Banco en el 4, agarre estrecho…" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <button className="btn btn-main" disabled={busy}>Guardar ejercicio</button>
        {exists && <button type="button" className="btn text-bad" onClick={() => setDeleting(true)}>Eliminar ejercicio</button>}
      </form>
    </Sheet>
  )
}
