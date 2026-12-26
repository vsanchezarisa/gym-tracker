/** Lo mínimo de `localStorage` que se usa aquí; permite probarlo sin navegador. */
export type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function readJSON<T>(kv: KV, key: string): T | null {
  try {
    return JSON.parse(kv.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

/** Cambios guardados en el móvil que aún no han llegado a Supabase. */
export class Outbox<T extends { id: string }> {
  private running: Promise<string | null> | null = null

  constructor(private kv: KV, private key: string, private send: (item: T) => Promise<void>) {}

  list(): T[] {
    return readJSON<T[]>(this.kv, this.key) ?? []
  }

  private write(items: T[]) {
    if (items.length) this.kv.setItem(this.key, JSON.stringify(items))
    else this.kv.removeItem(this.key)
  }

  add(w: T) {
    this.write([...this.list().filter((x) => x.id !== w.id), w])
  }

  remove(id: string) {
    this.write(this.list().filter((x) => x.id !== id))
  }

  /** Envía lo pendiente. Devuelve el último error, o null. Las llamadas simultáneas comparten el envío. */
  flush(): Promise<string | null> {
    this.running ??= this.run().finally(() => (this.running = null))
    return this.running
  }

  private async run(): Promise<string | null> {
    let error: string | null = null
    for (const w of this.list()) {
      try {
        await this.send(w)
        // Si se ha vuelto a editar mientras se enviaba, la versión nueva se queda en la cola.
        const now = this.list().find((x) => x.id === w.id)
        if (now && JSON.stringify(now) === JSON.stringify(w)) this.remove(w.id)
      } catch (e) {
        error = e instanceof Error ? e.message : String(e)
      }
    }
    return error
  }
}

/** Lo pendiente manda sobre lo descargado. */
export function overlay<T extends { id: string }>(server: T[], pending: T[]): T[] {
  const ids = new Set(pending.map((w) => w.id))
  return [...server.filter((w) => !ids.has(w.id)), ...pending]
}
