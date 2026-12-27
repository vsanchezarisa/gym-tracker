import { type FormEvent, useState } from 'react'
import { Field, Plate, useAction } from '../components/ui'
import { plateAt } from '../lib/colors'
import { supabase } from '../data/supabaseRepo'

export function Login({ onDemo }: { onDemo: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, run } = useAction()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      const { error } = await supabase!.auth.signInWithPassword({ email, password })
      if (!error) return
      if (error.code === 'invalid_credentials') throw new Error('Email o contraseña incorrectos')
      throw new Error(error.status ? error.message : 'Sin conexión con el servidor')
    })
  }

  return (
    <main className="flex h-full flex-col justify-end overflow-y-auto overflow-x-hidden px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <div className="relative min-h-40 flex-1">
        {[150, 75, 0].map((left, i) => (
          <div key={left} className="absolute inset-y-0" style={{ left }}><Plate color={plateAt(2 - i)} className="absolute top-1/2 w-52 max-w-none -translate-y-1/2" /></div>
        ))}
      </div>
      <h1 className="wide text-4xl leading-none">PRfit</h1>
      <p className="mt-2 mb-6 text-dust">Tus series, tu progreso y cuándo toca aflojar.</p>
      <button className={`btn mb-6 ${supabase ? 'btn-soft' : 'btn-main'}`} onClick={onDemo}>Probar el modo demo</button>
      {supabase ? (
        <form onSubmit={submit} className="grid gap-3">
          <Field label="Email"><input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Contraseña"><input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <button className="btn btn-main mt-1" disabled={busy}>Entrar</button>
        </form>
      ) : <p className="text-sm text-dust">Para entrar con tu cuenta, configura Supabase en el archivo .env.local (los pasos están en el README).</p>}
    </main>
  )
}
