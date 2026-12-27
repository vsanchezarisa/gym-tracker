import { Check, ChevronUp, GripVertical, Minus, Plus, Trash2, X } from 'lucide-react'
import { type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { go } from '../App'
import { ExercisePicker } from '../components/exercises'
import { ROW, useReorder } from '../components/reorder'
import { Confirm, Field, IconButton, Sheet, useAction, useToast } from '../components/ui'
import { useGym } from '../data/store'
import { lastPerformance, totalVolume } from '../lib/analytics'
import { daysAgo, today } from '../lib/dates'
import { cardioMinutes, completeSet, type Draft, draftExercise, type DraftExercise, type DraftSet, draftToWorkout, emptySet, moveItem, suggestedDuration, validSet } from '../lib/draft'
import { duration, int, kg, parseNum, rirLabel, setLabel } from '../lib/format'
import { splitName } from './Train'

type Pos = [exercise: number, set: number]

function nextPending(d: Draft, from = 0): Pos | null {
  const n = d.exercises.length
  for (let k = 0; k < n; k++) {
    const e = (from + k) % n
    const s = d.exercises[e]!.sets.findIndex((x) => !x.done)
    if (s >= 0) return [e, s]
  }
  return null
}

export function Session({ draft, setDraft }: { draft: Draft; setDraft: (d: Draft | null) => void }) {
  const { data, saveWorkout, isDemo } = useGym()
  const toast = useToast()
  const { busy, run } = useAction()
  const [pos, setPos] = useState<Pos | null>(() => nextPending(draft))
  const [sheet, setSheet] = useState<'pick' | 'finish' | 'discard' | 'removeSet' | { remove: number } | null>(null)
  const [dockOpen, setDockOpen] = useState(true)
  const selectedRow = useRef<HTMLButtonElement>(null)
  const scroller = useRef<HTMLElement>(null)
  const current = pos && draft.exercises[pos[0]]?.sets[pos[1]]

  const exercises = useMemo(() => new Map(data.exercises.map((e) => [e.id, e])), [data.exercises])
  const ids = draft.exercises.map((e) => e.exercise_id)
  const idKey = ids.join()
  const last = useMemo(
    () => new Map(idKey.split(',').filter(Boolean).map((id) => [id, lastPerformance(data.workouts, id, { id: draft.id, date: draft.date })])),
    [data.workouts, idKey, draft.id, draft.date],
  )

  const showSelected = () => selectedRow.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  // Con el panel escondido se está mirando el entreno: no se mueve la lista.
  useEffect(() => { if (dockOpen) showSelected() }, [current?.id, dockOpen])
  /** Elegir una serie a mano es querer apuntarla, así que saca el panel. */
  const select = (p: Pos) => {
    setPos(p)
    setDockOpen(true)
  }

  const patch = (p: Partial<Draft>) => setDraft({ ...draft, ...p })
  const setExercise = (i: number, ex: DraftExercise) => patch({ exercises: draft.exercises.map((e, k) => (k === i ? ex : e)) })
  const editSet = ([e, s]: Pos, p: Partial<DraftSet>) => {
    const ex = draft.exercises[e]!
    setExercise(e, { ...ex, sets: ex.sets.map((x, k) => (k === s ? { ...x, ...p } : x)) })
  }

  const complete = ([e, s]: Pos) => {
    const ex = draft.exercises[e]!
    const updated = completeSet(ex, s, last.get(ex.exercise_id)?.sets ?? [])
    const next = { ...draft, last_set_at: Date.now(), exercises: draft.exercises.map((x, k) => (k === e ? updated : x)) }
    setDraft(next)
    setPos(nextPending(next, e))
  }
  const addSet = (e: number) => {
    const ex = draft.exercises[e]!
    const prev = ex.sets[ex.sets.length - 1]
    setExercise(e, { ...ex, sets: [...ex.sets, { ...emptySet(), weight: prev?.weight ?? '', reps: prev?.reps ?? '' }] })
    select([e, ex.sets.length])
  }
  const removeSet = ([e, s]: Pos) => {
    const ex = draft.exercises[e]!
    const next = { ...draft, exercises: draft.exercises.map((x, k) => (k === e ? { ...ex, sets: ex.sets.filter((_, j) => j !== s) } : x)) }
    setDraft(next)
    setPos(nextPending(next, e))
    setSheet(null)
  }
  const removeExercise = (e: number) => {
    const next = { ...draft, exercises: draft.exercises.filter((_, k) => k !== e) }
    setDraft(next)
    setPos(nextPending(next, Math.min(e, Math.max(0, next.exercises.length - 1))))
    setSheet(null)
  }
  const moveExercise = (from: number, to: number) => {
    const order = moveItem(draft.exercises.map((_, i) => i), from, to)
    patch({ exercises: order.map((i) => draft.exercises[i]!) })
    // La serie seleccionada sigue siendo la misma aunque su ejercicio cambie de sitio.
    if (pos) setPos([order.indexOf(pos[0]), pos[1]])
  }
  const { dragging, draggedIndex, handleProps, offset } = useReorder(draft.exercises.length, scroller, moveExercise)
  const pick = (id: string) => {
    setDraft({ ...draft, exercises: [...draft.exercises, draftExercise(data, id, draft)] })
    select([draft.exercises.length, 0])
    setSheet(null)
  }

  const all = draft.exercises.flatMap((e) => e.sets)
  const done = all.filter((s) => s.done).length
  const canFinish = done > 0 || cardioMinutes(draft) !== null

  const volume = totalVolume(draftToWorkout(draft).sets)

  const save = (duration_minutes: string) => run(async () => {
    if (!isDemo) await saveWorkout(draftToWorkout({ ...draft, duration_minutes }))
    setDraft(null)
    go(isDemo ? 'entrenar' : 'historial')
    toast(isDemo ? 'Entreno terminado. En la demo no se guarda' : draft.editing ? 'Cambios guardados' : 'Entreno guardado')
  })
  const finish = () => {
    if (!canFinish) toast('Marca alguna serie como hecha o apunta minutos de cardio')
    else setSheet('finish')
  }

  const routine = data.routines.find((r) => r.id === draft.routine_id)
  const title = routine ? splitName(routine.name)[0] : 'Entreno libre'

  return (
    <>
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-steel px-4 py-2">
        <h1 className="wide min-w-0 truncate text-2xl leading-tight">{title}</h1>
        <button className="btn btn-soft min-h-11 shrink-0 px-3 text-sm" aria-label="Añadir ejercicio" onClick={() => setSheet('pick')}><Plus size={18} />Ejercicio</button>
      </header>
      <main ref={scroller} className={`min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-6 ${dragging ? 'select-none [overflow-anchor:none]' : ''}`}>
        {/* Hueco de sobra para que, al plegarse la lista, el bloque pueda quedarse bajo el dedo. */}
        {dragging && <div className="h-dvh" />}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-dust">{done} de {all.length} series hechas</p>
            <p className="mt-1 font-semibold tabular-nums">{!draft.editing && <><Elapsed draft={draft} />, </>}{int(volume)} kg levantados</p>
          </div>
          <button className="btn shrink-0 border border-steel px-3 text-sm text-bad" disabled={busy} onClick={() => setSheet('discard')}>{draft.editing ? 'Descartar cambios' : 'Descartar entreno'}</button>
        </div>

        {draft.exercises.map((ex, e) => {
          const info = exercises.get(ex.exercise_id)
          const ref = last.get(ex.exercise_id)
          return (
            <section key={ex.exercise_id} data-reorder
              style={dragging ? { height: ROW, transform: `translateY(${offset(e)}px)` } : undefined}
              className={!dragging ? 'mt-6' : draggedIndex === e ? 'relative z-10 overflow-hidden rounded-lg bg-steel shadow-lg' : 'overflow-hidden transition-transform duration-150'}>
              <div className={`flex items-center justify-between ${dragging ? 'h-full' : ''}`}>
                {draft.exercises.length > 1 && (
                  <button type="button" aria-label={`Mover ${info?.name ?? 'ejercicio'}: arrastra o usa las flechas arriba y abajo`} {...handleProps(e)} onContextMenu={(ev) => ev.preventDefault()}
                    className="-ml-3 grid size-11 shrink-0 cursor-grab touch-none! place-items-center rounded-lg text-dust select-none active:cursor-grabbing"><GripVertical size={20} /></button>
                )}
                <h2 className={`min-w-0 flex-1 text-lg leading-tight font-semibold ${dragging ? 'truncate' : ''}`}>{info?.name ?? 'Ejercicio'}</h2>
                <IconButton label={`Quitar ${info?.name ?? 'ejercicio'} de hoy`} onClick={() => setSheet({ remove: e })}><X size={20} /></IconButton>
              </div>
              <div hidden={dragging}>
                {info?.notes && <p className="mb-1 text-sm">{info.notes}</p>}
                <p className="mb-2 text-sm text-dust">{ref ? `A la derecha, lo que hiciste ${daysAgo(ref.date, draft.date)}` : 'Primera vez que lo registras'}</p>
                <ol className="overflow-hidden rounded-lg bg-rack">
                  {ex.sets.map((s, i) => {
                    const on = pos?.[0] === e && pos[1] === i
                    const v = validSet(s)
                    const prev = ref?.sets[i]
                    const n = ex.sets.slice(0, i + 1).filter((x) => x.type === 'working').length
                    return (
                      <li key={s.id} className="border-b border-mat last:border-0">
                        <button ref={on ? selectedRow : undefined} aria-pressed={on} onClick={() => select([e, i])}
                          className={`flex min-h-12 w-full cursor-pointer items-center gap-3 border-l-4 px-3 text-left tabular-nums ${on ? 'border-plate bg-steel' : 'border-transparent'}`}>
                          <span className="w-5 text-sm text-dust">{s.type === 'warmup' ? <abbr title="Calentamiento" className="no-underline">C</abbr> : n}</span>
                          <span className={`flex-1 ${s.done ? 'font-semibold' : 'text-dust'}`}>{v ? setLabel({ ...v, rir: s.rir }) : 'Sin rellenar'}</span>
                          <span className="text-sm text-dust">{prev ? setLabel(prev) : ''}</span>
                          <span className="w-5">{s.done && <Check size={20} aria-label="Hecha" className="text-good" />}</span>
                        </button>
                      </li>
                    )
                  })}
                </ol>
                <button className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-semibold text-plate" onClick={() => addSet(e)}><Plus size={18} />Añadir serie</button>
              </div>
            </section>
          )
        })}

        <button className="btn btn-soft mt-5 w-full" onClick={() => setSheet('pick')}><Plus size={20} />Añadir ejercicio</button>

        <section className="mt-8 grid gap-3">
          <h2 className="text-lg font-semibold">Cardio y notas</h2>
          <div className="grid grid-cols-[7rem_1fr] gap-3">
            <Field label="Minutos"><input className="field" inputMode="numeric" value={draft.cardio_minutes} onChange={(e) => patch({ cardio_minutes: e.target.value })} /></Field>
            <Field label="Qué cardio"><input className="field" value={draft.cardio_notes} placeholder="Cinta, bici…" onChange={(e) => patch({ cardio_notes: e.target.value })} /></Field>
          </div>
          <Field label="Notas del entreno"><textarea className="field py-2" rows={2} value={draft.general_notes} onChange={(e) => patch({ general_notes: e.target.value })} /></Field>
          <Field label="Fecha"><input className="field" type="date" max={today()} value={draft.date} onChange={(e) => e.target.value && patch({ date: e.target.value })} /></Field>
          <button className="btn text-bad" onClick={() => setSheet('discard')}>{draft.editing ? 'Descartar cambios' : 'Descartar entreno'}</button>
        </section>
        {dragging && <div className="h-dvh" />}
      </main>

      {pos && current && (
        <SetDock key={current.id} set={current} label={current.type === 'warmup' ? 'Calentamiento' : `Serie ${draft.exercises[pos[0]]!.sets.slice(0, pos[1] + 1).filter((x) => x.type === 'working').length}`} open={dockOpen} onOpen={setDockOpen} onOpened={showSelected} name={exercises.get(draft.exercises[pos[0]]!.exercise_id)?.name ?? ''}
          onChange={(p) => editSet(pos, p)} onDone={() => complete(pos)} onRemove={() => setSheet('removeSet')}
          finishLabel={draft.editing ? 'Guardar' : 'Terminar'} busy={busy} onFinish={finish} />
      )}
      {!pos && (
        <div className="shrink-0 border-t border-steel bg-rack p-3">
          <button className="btn btn-good min-h-14 w-full text-lg" disabled={busy} onClick={finish}>{draft.editing ? 'Guardar cambios' : 'Terminar entreno'}</button>
        </div>
      )}

      {sheet === 'pick' && <ExercisePicker exclude={ids} onPick={pick} onClose={() => setSheet(null)} />}
      {sheet === 'finish' && (
        <FinishSheet draft={draft} volume={volume} done={done} left={all.length - done} busy={busy}
          onClose={() => setSheet(null)} onSave={(min) => void save(min)} />
      )}
      {sheet === 'discard' && (
        <Confirm title={draft.editing ? 'Descartar cambios' : 'Descartar entreno'} text={draft.editing ? 'El entreno se queda como estaba.' : 'Se borrará lo que has apuntado en esta sesión.'}
          action="Descartar" onClose={() => setSheet(null)} onConfirm={() => { setDraft(null); go('entrenar') }} />
      )}
      {sheet === 'removeSet' && pos && current && (
        <Confirm title="Borrar serie" text={`Se borrará la serie ${pos[1] + 1} de ${exercises.get(draft.exercises[pos[0]]!.exercise_id)?.name ?? 'este ejercicio'}. El resto de series se queda igual.`}
          action="Borrar" onClose={() => setSheet(null)} onConfirm={() => removeSet(pos)} />
      )}
      {typeof sheet === 'object' && sheet && (
        <Confirm title="Quitar ejercicio" text={`Se quitará ${exercises.get(draft.exercises[sheet.remove]?.exercise_id ?? '')?.name ?? 'este ejercicio'} con todas sus series${draft.exercises[sheet.remove]?.sets.some((s) => s.done) ? ', también las que ya has hecho' : ''}. Tu rutina no cambia.`} action="Quitar" onClose={() => setSheet(null)} onConfirm={() => removeExercise(sheet.remove)} />
      )}
    </>
  )
}

/** Reloj de la sesión. Sale de la hora de inicio, así que sigue bien aunque se cierre la app. */
function Elapsed({ draft }: { draft: Draft }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 15_000)
    return () => clearInterval(t)
  }, [])
  const min = suggestedDuration(draft)
  return min ? duration(Number(min)) : 'Otro día'
}

function FinishSheet({ draft, volume, done, left, busy, onClose, onSave }: {
  draft: Draft; volume: number; done: number; left: number; busy: boolean; onClose: () => void; onSave: (minutes: string) => void
}) {
  const [minutes, setMinutes] = useState(() => suggestedDuration(draft))
  return (
    <Sheet title={draft.editing ? 'Guardar cambios' : 'Resumen del entreno'} onClose={onClose}>
      <p><span className="wide text-4xl tabular-nums">{int(volume)} kg</span> <span className="text-dust">levantados en total</span></p>
      <p className="mt-1 mb-4 text-sm text-dust">{done} {done === 1 ? 'serie hecha' : 'series hechas'}. El calentamiento no suma peso.</p>
      <Field label="Duración en minutos (puedes corregirla)">
        <input className="field" inputMode="numeric" value={minutes} placeholder="Sin apuntar" onChange={(e) => setMinutes(e.target.value)} />
      </Field>
      {left > 0 && <p className="mt-4 text-sm text-warn">{left === 1 ? 'Queda 1 serie sin marcar y se descartará.' : `Quedan ${left} series sin marcar y se descartarán.`}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button className="btn btn-soft" onClick={onClose}>Seguir</button>
        <button className="btn btn-main" disabled={busy} onClick={() => onSave(minutes)}>Guardar</button>
      </div>
    </Sheet>
  )
}

/** Lo que hay que arrastrar el panel, en px, para que se esconda o salga al soltarlo. */
const SWIPE = 40

/**
 * Esconder o sacar el panel arrastrándolo desde cualquier punto. `shown` son los px visibles
 * mientras dura el gesto y null el resto del tiempo; `full`, el alto del contenido entero.
 */
function useDockSwipe(open: boolean, onOpen: (open: boolean) => void) {
  const [shown, setShown] = useState<number | null>(null)
  const [full, setFull] = useState<number>()
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => setFull(content.current?.offsetHeight), [])
  const gesture = useRef<{ id: number; y0: number; active: boolean } | null>(null)
  const swiped = useRef(false)

  const end = (e: PointerEvent, commit: boolean) => {
    const g = gesture.current
    if (g?.id !== e.pointerId) return
    gesture.current = null
    if (!g.active) return
    setShown(null)
    const down = e.clientY - g.y0
    if (commit && (open ? down : -down) > SWIPE) onOpen(!open)
  }
  const props = {
    onPointerDown: (e: PointerEvent) => {
      swiped.current = false
      // Con ratón, arrastrar sobre un campo es seleccionar su texto.
      if (gesture.current || e.button !== 0 || (e.pointerType === 'mouse' && e.target instanceof HTMLInputElement)) return
      gesture.current = { id: e.pointerId, y0: e.clientY, active: false }
    },
    onPointerMove: (e: PointerEvent) => {
      const g = gesture.current
      if (g?.id !== e.pointerId) return
      const down = e.clientY - g.y0
      if (!g.active) {
        if (Math.abs(down) < 8) return
        g.active = true
        swiped.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      const max = full ?? 0
      setShown(Math.min(max, Math.max(0, (open ? max : 0) - down)))
    },
    onPointerUp: (e: PointerEvent) => end(e, true),
    onPointerCancel: (e: PointerEvent) => end(e, false),
    // Al soltar encima de un botón, el arrastre no debe contar como pulsación.
    onClickCapture: (e: { stopPropagation(): void; preventDefault(): void }) => {
      if (!swiped.current) return
      swiped.current = false
      e.stopPropagation()
      e.preventDefault()
    },
  }
  return { shown, full, content, props }
}

/** Panel fijo en la zona del pulgar: todo lo que hace falta para apuntar la serie actual. */
function SetDock({ set, label, name, open, onOpen, onOpened, onChange, onDone, onRemove, finishLabel, busy, onFinish }: {
  set: DraftSet; label: string; name: string; open: boolean; onOpen: (open: boolean) => void; onOpened: () => void
  onChange: (p: Partial<DraftSet>) => void; onDone: () => void; onRemove: () => void
  finishLabel: string; busy: boolean; onFinish: () => void
}) {
  const warmup = set.type === 'warmup'
  const v = validSet(set)
  const { shown, full, content, props } = useDockSwipe(open, onOpen)
  return (
    <section aria-label={`Serie actual: ${name}`} {...props} className="shrink-0 touch-none border-t border-steel bg-rack px-3 select-none">
      <button type="button" aria-expanded={open} aria-label={open ? 'Esconder el panel' : `Mostrar el panel: ${name}, ${label}`} onClick={() => onOpen(!open)} className="block w-full cursor-pointer text-left">
        <span className="mx-auto block h-5 w-10 pt-2"><span className="block h-1 rounded-full bg-dust" /></span>
        {!open && (
          <span className="flex min-h-11 items-center gap-3 pb-1">
            <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
            <span className="shrink-0 text-sm text-dust tabular-nums">{label}{v && `: ${setLabel({ ...v, rir: set.rir })}`}</span>
            <ChevronUp size={20} className="shrink-0 text-plate" />
          </span>
        )}
      </button>
      {open && (
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 flex-1 truncate font-semibold">{name}</p>
          <button aria-pressed={warmup} onClick={() => onChange({ type: warmup ? 'working' : 'warmup' })}
            className={`min-h-11 cursor-pointer rounded-lg px-3 text-sm font-medium ${warmup ? 'bg-chalk text-mat' : 'bg-steel text-chalk'}`}>Calentamiento</button>
          <IconButton label="Borrar serie" onClick={onRemove}><Trash2 size={18} /></IconButton>
        </div>
      )}
      <div inert={!open} style={{ height: shown ?? (open ? full : 0) }}
        onTransitionEnd={(e) => { if (open && e.target === e.currentTarget) onOpened() }}
        className={`overflow-hidden ${shown === null ? 'transition-[height] duration-200' : ''}`}>
        <div ref={content}>
          <div className="grid grid-cols-2 gap-3">
            <Stepper label="Peso (kg)" mode="decimal" step={2.5} min={0} value={set.weight} onChange={(weight) => onChange({ weight })} />
            <Stepper label="Reps" mode="numeric" step={1} min={1} value={set.reps} onChange={(reps) => onChange({ reps })} />
          </div>
          <div className="mt-2 flex items-center gap-2" role="group" aria-label="RIR, repeticiones en reserva">
            <span className="w-8 text-sm text-dust">RIR</span>
            {[0, 1, 2, 3, 4].map((r) => (
              <button key={r} aria-pressed={set.rir === r} onClick={() => onChange({ rir: set.rir === r ? null : r })}
                className={`h-12 flex-1 cursor-pointer rounded-lg text-lg font-semibold ${set.rir === r ? 'bg-chalk text-mat' : 'bg-steel'}`}>{rirLabel(r)}</button>
            ))}
          </div>
          <div className="mt-2 flex gap-2 pb-3">
            <button className="btn btn-good min-h-14 shrink-0" disabled={busy} onClick={onFinish}>{finishLabel}</button>
            <button className="btn btn-main min-h-14 flex-1 text-lg" disabled={!v} onClick={onDone}>
              <Check />{set.done ? 'Corregida' : 'Serie hecha'}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

function Stepper({ label, mode, step, min, value, onChange }: {
  label: string; mode: 'decimal' | 'numeric'; step: number; min: number; value: string; onChange: (v: string) => void
}) {
  const bump = (d: number) => onChange(kg(Math.max(min, (parseNum(value) ?? 0) + d)))
  const btn = 'grid h-14 w-11 shrink-0 cursor-pointer place-items-center active:bg-steel'
  return (
    <div>
      <span className="text-sm text-dust">{label}</span>
      <div className="flex overflow-hidden rounded-lg border border-steel bg-mat">
        <button className={btn} aria-label={`${label}: menos ${kg(step)}`} onClick={() => bump(-step)}><Minus size={20} /></button>
        <input aria-label={label} inputMode={mode} autoComplete="off" value={value} onFocus={(e) => e.target.select()} onChange={(e) => onChange(e.target.value)}
          style={{ fontSize: 24 }} className="wide w-full min-w-0 bg-transparent text-center tabular-nums" />
        <button className={btn} aria-label={`${label}: más ${kg(step)}`} onClick={() => bump(step)}><Plus size={20} /></button>
      </div>
    </div>
  )
}
