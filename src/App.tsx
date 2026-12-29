import { CalendarDays, ChartLine, CloudOff, Dumbbell, History, ListChecks } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ToastProvider } from './components/ui'
import { demoRepo } from './data/demoRepo'
import { clearCache, GymProvider, useGym } from './data/store'
import { supabase, supabaseRepo } from './data/supabaseRepo'
import type { Draft } from './lib/draft'
import { readJSON } from './lib/outbox'
import { AnalyticsScreen } from './screens/Analytics'
import { CalendarScreen } from './screens/Calendar'
import { HistoryScreen } from './screens/History'
import { Login } from './screens/Login'
import { RoutinesScreen } from './screens/Routines'
import { Session } from './screens/Session'
import { Train } from './screens/Train'

const TABS = [
  ['entrenar', 'Entrenar', Dumbbell],
  ['historial', 'Historial', History],
  ['calendario', 'Calendario', CalendarDays],
  ['analitica', 'Analítica', ChartLine],
  ['rutinas', 'Rutinas', ListChecks],
] as const

export const go = (hash: string) => { window.location.hash = hash }

function useHash() {
  const read = () => window.location.hash.slice(1) || 'entrenar'
  const [hash, setHash] = useState(read)
  useEffect(() => {
    const on = () => setHash(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

const LAST_USER = 'gym.user'
const isDemoUrl = () => new URLSearchParams(window.location.search).has('demo')

export function App() {
  const [demo, setDemo] = useState(isDemoUrl)
  // Se arranca con el último usuario conocido: sin cobertura no se puede renovar la sesión,
  // pero hay que poder entrar y apuntar. Los datos del servidor siguen protegidos por RLS.
  const [user, setUser] = useState<string | null>(() => (supabase ? localStorage.getItem(LAST_USER) : null))

  useEffect(() => {
    if (!supabase) return
    const apply = (id: string | null) => {
      if (id) localStorage.setItem(LAST_USER, id)
      else localStorage.removeItem(LAST_USER)
      setUser(id)
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') apply(null)
      else if (session) apply(session.user.id)
    })
    // "Sin sesión" solo cuenta si no hay error: con error, lo que falla es la red.
    void supabase.auth.getSession().then(({ data: d, error }) => { if (!error && !d.session) apply(null) })
    return () => data.subscription.unsubscribe()
  }, [])

  const toggleDemo = (on: boolean) => {
    window.history.replaceState(null, '', on ? '/?demo' : '/')
    setDemo(on)
  }
  const signOut = async () => {
    if (user) await clearCache(user)
    await supabase?.auth.signOut({ scope: 'local' })
  }

  const owner = demo ? 'demo' : user
  return (
    <ToastProvider>
      <div className="mx-auto h-dvh max-w-[430px] bg-mat">
        {owner ? (
          <GymProvider key={owner} owner={owner} repo={demo ? demoRepo : supabaseRepo}>
            <Shell owner={owner} onExit={demo ? () => toggleDemo(false) : signOut} />
          </GymProvider>
        ) : <Login onDemo={() => toggleDemo(true)} />}
      </div>
    </ToastProvider>
  )
}

/** Cada cambio se escribe al momento en localStorage: cerrar la app a media serie no pierde nada. */
function useDraft(owner: string) {
  const key = `gym.draft.${owner}`
  const [draft, setState] = useState<Draft | null>(() => readJSON<Draft>(localStorage, key))
  const setDraft = useCallback((d: Draft | null) => {
    setState(d)
    try {
      if (d) localStorage.setItem(key, JSON.stringify(d))
      else localStorage.removeItem(key)
    } catch { /* almacenamiento lleno: la sesión sigue en memoria */ }
  }, [key])
  return [draft, setDraft] as const
}

function Shell({ owner, onExit }: { owner: string; onExit: () => void }) {
  const hash = useHash()
  const { isDemo, pending, syncError, sync } = useGym()
  const [draft, setDraft] = useDraft(owner)
  const inSession = hash === 'sesion' && draft
  const tab = hash === 'sesion' ? 'entrenar' : hash

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 pt-[env(safe-area-inset-top)]">
        {isDemo && (
          <div className="flex items-center justify-between bg-rack pl-4 text-sm">
            <span>Modo demo con datos ficticios</span>
            <button className="min-h-11 cursor-pointer px-4 font-semibold text-plate" onClick={onExit}>Salir</button>
          </div>
        )}
        {!isDemo && (pending > 0 || syncError) && (
          <button className="flex min-h-11 w-full cursor-pointer items-center gap-2 bg-rack px-4 py-2 text-left text-sm" onClick={() => void sync()}>
            <CloudOff size={18} className="shrink-0 text-warn" />
            <span>
              {pending > 0 ? `${pending} ${pending === 1 ? 'cambio guardado' : 'cambios guardados'} en el móvil, sin subir. ` : 'Viendo la copia del móvil. '}
              {syncError && `${syncError}. `}<b className="text-plate">Reintentar</b>
            </span>
          </button>
        )}
      </div>

      {inSession ? <Session draft={draft} setDraft={setDraft} /> : (
        <main key={tab} className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 pb-6">
          {tab === 'historial' ? <HistoryScreen draft={draft} setDraft={setDraft} />
            : tab === 'calendario' ? <CalendarScreen />
            : tab === 'analitica' ? <AnalyticsScreen />
            : tab === 'rutinas' ? <RoutinesScreen onSignOut={isDemo ? undefined : onExit} />
            : <Train draft={draft} setDraft={setDraft} onSignOut={isDemo ? undefined : onExit} />}
        </main>
      )}

      <nav aria-label="Principal" className="grid shrink-0 grid-cols-5 border-t border-steel bg-rack pb-[env(safe-area-inset-bottom)]">
        {TABS.map(([id, label, Icon]) => (
          <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}
            className={`flex min-h-15 flex-col items-center justify-center gap-1 text-xs font-medium ${tab === id ? 'text-plate' : 'text-dust'}`}>
            <Icon size={22} />{label}
          </a>
        ))}
      </nav>
    </div>
  )
}
