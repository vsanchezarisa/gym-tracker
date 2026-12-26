import { del, get, set } from 'idb-keyval'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Outbox, overlay } from '../lib/outbox'
import type { Exercise, GymData, Routine, Workout } from '../lib/types'
import { demoRepo } from './demoRepo'
import type { Repo } from './repo'

interface Store {
  data: GymData
  isDemo: boolean
  /** entrenos y ejercicios guardados en el móvil que aún no han llegado a Supabase */
  pending: number
  syncError: string | null
  sync(): Promise<void>
  saveWorkout(w: Workout): Promise<void>
  deleteWorkout(id: string): Promise<void>
  saveExercise(e: Exercise): Promise<void>
  saveRoutine(r: Routine): Promise<void>
  archive(kind: 'exercises' | 'routines', id: string): Promise<void>
}

const Ctx = createContext<Store | null>(null)

export function useGym(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useGym fuera de GymProvider')
  return s
}

const cacheKey = (owner: string) => `gym.data.${owner}`
export const clearCache = (owner: string) => del(cacheKey(owner))

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** `repo` y `owner` no cambian mientras está montado: App lo remonta con `key` al cambiar de usuario. */
export function GymProvider({ owner, repo, children }: { owner: string; repo: Repo; children: ReactNode }) {
  const isDemo = repo === demoRepo
  const [data, setData] = useState<GymData | null>(null)
  const [pending, setPending] = useState(0)
  const [syncError, setSyncError] = useState<string | null>(null)
  const outbox = useMemo(() => {
    const workouts = new Outbox<Workout>(localStorage, `gym.outbox.${owner}`, repo.saveWorkout)
    const exercises = new Outbox<Exercise>(localStorage, `gym.outbox.exercises.${owner}`, repo.saveExercise)
    return {
      workouts,
      exercises,
      size: () => workouts.list().length + exercises.list().length,
      /** Primero los ejercicios: un entreno puede usar uno recién creado. */
      async flush() {
        const error = await exercises.flush()
        return (await workouts.flush()) ?? error
      },
      over: (d: GymData): GymData => ({
        ...d,
        workouts: overlay(d.workouts, workouts.list()),
        exercises: overlay(d.exercises, exercises.list()),
      }),
    }
  }, [owner, repo])
  const mutations = useRef(0)
  const latest = useRef<GymData | null>(null)

  const commit = useCallback((next: GymData) => {
    latest.current = next
    setData(next)
    if (!isDemo) void set(cacheKey(owner), next).catch(() => {}) // la copia local es una comodidad, no un requisito
  }, [isDemo, owner])

  const change = (fn: (d: GymData) => GymData) => {
    mutations.current++
    if (latest.current) commit(fn(latest.current))
  }

  const sync = useCallback(async () => {
    let error = await outbox.flush()
    try {
      let seen: number
      let fresh: GymData
      // Si se guarda algo mientras se descarga, lo descargado ya está viejo: se repite.
      do {
        seen = mutations.current
        fresh = await repo.load()
      } while (seen !== mutations.current)
      commit(outbox.over(fresh))
    } catch (e) {
      error = message(e)
    }
    setPending(outbox.size())
    setSyncError(error)
  }, [commit, outbox, repo])

  useEffect(() => {
    let alive = true
    void (async () => {
      if (!isDemo) {
        const cached = await get<GymData>(cacheKey(owner)).catch(() => undefined)
        if (alive && cached && !latest.current) commit(outbox.over(cached))
      }
      if (alive) await sync()
    })()
    if (isDemo) return () => { alive = false }
    const retry = () => { if (document.visibilityState === 'visible' && outbox.size()) void sync() }
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', retry)
    return () => {
      alive = false
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', retry)
    }
  }, [commit, isDemo, outbox, owner, sync])

  if (!data) {
    return (
      <div className="grid h-dvh place-items-center p-6 text-center">
        {syncError ? (
          <div>
            <p className="mb-4">No se han podido cargar tus datos. {syncError}.</p>
            <button className="btn btn-main" onClick={() => void sync()}>Reintentar</button>
          </div>
        ) : <p className="text-dust">Cargando…</p>}
      </div>
    )
  }

  const flushSoon = () => {
    setPending(outbox.size())
    void outbox.flush().then((error) => {
      setPending(outbox.size())
      setSyncError(error)
    })
  }

  const store: Store = {
    data, isDemo, pending, syncError, sync,
    async saveWorkout(w) {
      if (isDemo) return repo.saveWorkout(w)
      outbox.workouts.add(w)
      change((d) => ({ ...d, workouts: upsert(d.workouts, w) }))
      flushSoon()
    },
    async deleteWorkout(id) {
      if (!isDemo) await outbox.flush() // que un envío a medias no lo resucite
      await repo.deleteWorkout(id)
      outbox.workouts.remove(id)
      change((d) => ({ ...d, workouts: d.workouts.filter((w) => w.id !== id) }))
      setPending(outbox.size())
    },
    async saveExercise(e) {
      const same = (x: Exercise) => !x.archived && x.id !== e.id && x.name.toLowerCase() === e.name.toLowerCase()
      if (data.exercises.some(same)) throw new Error('Ya existe un ejercicio con ese nombre')
      if (isDemo) return repo.saveExercise(e)
      outbox.exercises.add(e)
      change((d) => ({ ...d, exercises: upsert(d.exercises, e) }))
      flushSoon()
    },
    async saveRoutine(r) {
      if (!isDemo) await outbox.flush() // puede incluir un ejercicio recién creado
      await repo.saveRoutine(r)
      change((d) => ({ ...d, routines: upsert(d.routines, r) }))
    },
    async archive(kind, id) {
      if (!isDemo) await outbox.flush() // que un envío pendiente no lo recupere
      await repo.archive(kind, id)
      const mark = <T extends { id: string }>(l: T[]) => l.map((x) => (x.id === id ? { ...x, archived: true } : x))
      change((d) => (kind === 'exercises' ? { ...d, exercises: mark(d.exercises) } : { ...d, routines: mark(d.routines) }))
    },
  }
  return <Ctx value={store}>{children}</Ctx>
}
