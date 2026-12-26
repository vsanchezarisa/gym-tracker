# Gym Tracker

Aplicación web instalable para registrar entrenamientos de fuerza y cardio desde el móvil, con una mano y sin depender de la cobertura del gimnasio. Nació para sustituir mi bloc de notas.

**[Probar la demo](https://prfit-ten.vercel.app/?demo)**: sin registro y con datos ficticios.

![Pantallas de la app: rutinas, sesión en curso, avisos y tonelaje semanal](docs/capturas.png)

## Qué hace

- **Apuntar una serie en segundos.** Cada ejercicio se abre con el peso y las repeticiones de la última vez. Repetir una serie son dos toques: el RIR (repeticiones en reserva) y "Serie hecha".
- **Rutinas flexibles.** Se pueden añadir o quitar ejercicios solo por hoy, sin tocar la plantilla, y crear ejercicios nuevos a mitad del entreno.
- **Duración y peso total** de cada sesión, calculados mientras entrenas.
- **Analítica.** Tonelaje semanal por grupo muscular, 1RM estimado por ejercicio y avisos de fatiga, bajada de rendimiento, estancamiento o margen para subir peso.
- **Funciona sin conexión.** Los entrenos se guardan en el móvil y se suben al recuperar la red.
- **Exportación** a CSV y JSON, lista para Pandas.

## Tecnología

React, TypeScript, Vite, Tailwind CSS y Supabase (PostgreSQL y autenticación), desplegado en Vercel. Las gráficas son SVG propio, sin librería.

## Decisiones de diseño

- **La seguridad está en la base de datos.** Row Level Security limita cada fila a su dueño. Además, las claves ajenas incluyen `user_id`, así que una serie no puede apuntar al ejercicio de otra persona.
- **Sin conexión y sin duplicados.** Lo terminado entra en una cola local. Los identificadores se generan en el móvil y el guardado es una única transacción idempotente, por lo que reenviar un entreno no lo repite.
- **La demo está aislada.** La interfaz habla con los datos a través de `Repo`, que tiene dos implementaciones. La de la demo genera los datos en el navegador y no hace ninguna petición a Supabase.
- **La migración se prueba de verdad.** Los tests ejecutan el SQL en un PostgreSQL embebido y comprueban que un usuario no puede leer, modificar ni sobrescribir los datos de otro.

## Cómo se calculan las métricas

- **Tonelaje:** peso × repeticiones, sin el calentamiento. El peso corporal se apunta como 0 kg, así que no suma.
- **1RM estimado:** fórmula de Epley sobre repeticiones + RIR. Sin RIR apuntado se asume 0.
- **Avisos**, según las 3 últimas sesiones de cada ejercicio:

| Aviso | Cuándo aparece |
| --- | --- |
| Posible fatiga | Mismo peso y repeticiones, y el RIR baja |
| Rendimiento a la baja | El 1RM estimado cae en cada sesión, al menos un 2 % en total |
| Estancado | Ninguna de las 3 mejora más de un 1 % la sesión anterior a ellas |
| Listo para subir | Mismo peso y repeticiones, y el RIR sube |

## Ejecutarlo en local

Hace falta Node 22 o superior.

```bash
git clone https://github.com/vsanchezarisa/gym-tracker.git
cd gym-tracker
npm install
npm run dev
```

La demo funciona sin configurar nada, en `http://localhost:5173/?demo`. Los tests se ejecutan con `npm test`.

### Con tu propia base de datos

1. Crea un proyecto en [Supabase](https://supabase.com).
2. En **SQL Editor**, ejecuta en orden los dos archivos de `supabase/migrations/`.
3. En **Authentication > Users**, crea tu usuario y desactiva los registros nuevos en **Sign In / Providers**.
4. Copia `.env.example` como `.env.local` y rellena la URL y la clave pública (`anon` o `publishable`). Nunca uses la `service_role`.

La primera vez que entra cada usuario se cargan las rutinas y ejercicios de `src/data/catalog.ts`.

Para desplegarlo en Vercel, importa el repositorio y añade esas dos variables de entorno.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `supabase/migrations/` | Tablas, políticas RLS y funciones de guardado |
| `src/lib/` | Lógica sin interfaz: analítica, borrador, cola de envío y exportación |
| `src/data/` | Acceso a datos (Supabase y demo) y catálogo inicial |
| `src/screens/`, `src/components/` | Interfaz |
| `tests/` | Tests de analítica, sesión, sincronización, exportación y base de datos |
| [`docs/especificacion.md`](docs/especificacion.md) | Documento inicial del que partió el proyecto |

## Análisis con Pandas

El CSV tiene una fila por serie. Los datos del entreno (duración, cardio y notas) se repiten en cada fila, así que hay que quedarse con una por `workout_id` antes de sumarlos.

```python
import pandas as pd

df = pd.read_csv("entrenos-2026-01-31.csv", parse_dates=["date"])

work = df[df.set_type == "working"]
tonelaje = work.groupby([pd.Grouper(key="date", freq="W"), "muscle_group"]).volume_kg.sum().unstack()

minutos = df.drop_duplicates("workout_id").duration_minutes.sum()
```
