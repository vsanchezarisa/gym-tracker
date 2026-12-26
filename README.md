# Gym Tracker

PWA para registrar entrenamientos de fuerza y cardio con una mano, con analítica y exportación para Pandas.
React, TypeScript, Vite, Tailwind y Supabase.

## Probarla ya, sin configurar nada

```bash
npm install
npm run dev
```

Pulsa "Probar el modo demo", o entra directamente en `http://localhost:5173/?demo`. Ese `?demo` es el enlace para el portafolio.

## Conectar Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecuta, en este orden, `supabase/migrations/0001_init.sql` y `0002_duracion_y_musculos.sql`.
3. En **Authentication > Users**, crea tu usuario con email y contraseña.
4. En **Authentication > Sign In / Providers**, desactiva los registros nuevos. RLS ya aísla a cada usuario, pero así nadie más puede crear cuenta.
5. Copia `.env.example` como `.env.local` y rellena la URL y la clave pública (`anon` o `publishable`). Nunca la `service_role`.

La primera vez que entres se cargan tus 5 rutinas y un catálogo de ejercicios.

## Desplegar en Vercel

Importa el repositorio y añade `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` como variables de entorno. Vercel detecta Vite solo.
Para instalarla en el iPhone: Safari > Compartir > Añadir a pantalla de inicio.

## Cómo está organizado

| Ruta | Qué hay |
| --- | --- |
| `supabase/migrations/` | Tablas, RLS y funciones de guardado |
| `src/lib/` | Lógica sin interfaz: analítica, borrador, cola de envío, exportación |
| `src/data/` | `Repo`, la frontera con los datos, y sus dos versiones: Supabase y demo |
| `src/screens/`, `src/components/` | Interfaz |
| `tests/` | `npm test`. `schema.test.ts` ejecuta la migración en un PostgreSQL embebido y comprueba RLS |

**Sin cobertura.** El borrador se escribe en `localStorage` con cada cambio. Al terminar, el entreno entra en una cola local y se envía al recuperar la red; reenviarlo no lo duplica. Crear o editar ejercicios funciona igual. Las rutinas, y borrar cualquier cosa, sí necesitan conexión.

## Métricas

- **Tonelaje:** peso × reps de las series efectivas, por semana de lunes a domingo. El peso corporal se apunta como 0 kg, así que no suma.
- **1RM estimado:** Epley sobre reps + RIR. Sin RIR apuntado se asume 0.
- **Avisos**, sobre las 3 últimas sesiones de cada ejercicio:
  - Posible fatiga: mismo peso y reps, y el RIR baja.
  - Rendimiento a la baja: el 1RM estimado cae cada sesión, al menos un 2 % en total.
  - Estancado: ninguna de las 3 mejora más de un 1 % la sesión anterior a ellas.
  - Listo para subir: mismo peso y reps, y el RIR sube.

## Pandas

El CSV trae una fila por serie. Un entreno solo de cardio ocupa una fila sin datos de serie. Los datos del entreno (duración, cardio y notas) se repiten en cada fila: agrupa por `workout_id` antes de sumar minutos.

```python
df = pd.read_csv("entrenos-2026-01-31.csv", parse_dates=["date"])
work = df[df.set_type == "working"]
work.groupby([pd.Grouper(key="date", freq="W"), "muscle_group"]).volume_kg.sum().unstack()
cardio = df.drop_duplicates("workout_id").cardio_minutes.sum()
```
