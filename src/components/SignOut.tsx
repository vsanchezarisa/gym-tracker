import { useState } from 'react'
import { useGym } from '../data/store'
import { Confirm } from './ui'

/** Cierra la sesión; si quedan cambios sin subir, avisa antes. */
export function SignOut({ label, className, onSignOut }: { label: string; className: string; onSignOut: () => void }) {
  const { pending } = useGym()
  const [leaving, setLeaving] = useState(false)
  return (
    <>
      <button className={className} onClick={() => (pending ? setLeaving(true) : onSignOut())}>{label}</button>
      {leaving && <Confirm title="Hay cambios sin subir" text="Se quedan en este móvil y se subirán cuando vuelvas a entrar con esta cuenta." action="Cerrar sesión" onClose={() => setLeaving(false)} onConfirm={onSignOut} />}
    </>
  )
}
