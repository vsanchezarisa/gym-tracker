# Proyecto: App Personal de Registro y Analítica de Entrenamiento (Gym Tracker PWA)

## 1. Contexto y objetivo
Quiero desarrollar una aplicación web progresiva (PWA) enfocada a móvil para sustituir mi bloc de notas actual (donde solo apunto PRs aislados) por un registro diario estructurado de mis entrenamientos de fuerza y cardio.
- **Uso principal:** Herramienta personal real para usar en el gimnasio con una mano.
- **Uso secundario (Portafolio):** Debe poder enlazarse en mi portafolio web con un **Modo Demo** (datos ficticios en solo lectura) para que cualquier reclutador pueda probar la interfaz y ver las métricas sin acceder a mis datos privados.

## 2. Stack tecnológico
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + Lucide React (configurado como PWA instalable desde Safari/Chrome).
- **Backend y Base de Datos:** Supabase (PostgreSQL + Supabase Auth).
- **Despliegue:** Vercel.

## 3. Requisitos de diseño y UX (Mobile-First)
- **Enfoque móvil estricto:** Diseñar para pantalla de smartphone (`390px` de ancho), centrado como contenedor estrecho en escritorio, en tema oscuro.
- **Navegación inferior:** Barra de navegación fija abajo tipo app nativa (`Entrenar`, `Historial`, `Analítica`, `Rutinas`).
- **Selector rápido de sesión (Pantalla principal `Entrenar`):**
  - Mostrar por defecto **5 botones grandes** correspondientes a mis divisiones habituales:
    1. `Pecho y Tríceps`
    2. `Espalda y Bíceps`
    3. `Pierna`
    4. `Hombro`
    5. `Brazo (Bíceps, Tríceps y Antebrazo)`
  - Permitir crear nuevas rutinas o eliminar/editar las existentes desde la pestaña `Rutinas`.
  - Al pulsar uno de esos botones, se abre la sesión filtrando directamente los ejercicios asociados a esa rutina, pero permitiendo añadir ejercicios extra del catálogo o quitar alguno solo para ese día sin romper la plantilla base.
- **Fricción mínima al entrenar (regla de los 3 segundos por serie):**
  - Mostrar en texto tenue los datos exactos de la última vez que hice cada ejercicio (peso, repeticiones y RIR) como referencia rápida.
  - Usar `inputMode="decimal"` en inputs de peso y botones grandes fáciles de pulsar entre series.
- **Resiliencia en el gimnasio:** Guardar borrador de la sesión activa en `localStorage` por si falla la cobertura de datos antes de sincronizar con Supabase.

## 4. Arquitectura de datos (Tablas en PostgreSQL / Supabase)
1. `exercises`: `id`, `name`, `muscle_group` (Pecho, Espalda, Cuádriceps, Isquios, Hombro, Bíceps, Tríceps, Antebrazo, Core), `notes`.
2. `routines` y `routine_exercises`: Mis divisiones de entrenamiento configurables (precargadas con mis 5 bloques principales) y la relación de qué ejercicios habituales pertenecen a cada bloque y en qué orden.
3. `workouts`: `id`, `date`, `routine_id` (opcional, por si algún día hago un entreno libre sin plantilla), `cardio_minutes`, `cardio_notes`, `general_notes`.
4. `workout_sets`: `id`, `workout_id`, `exercise_id`, `set_number`, `set_type` (`warmup` | `working`), `weight_kg`, `reps`, `rir` (0–4).

## 5. Hoja de ruta por fases
- **Fase 1 (MVP funcional):**
  - Autenticación con Supabase (mi usuario real con permisos de escritura + botón "Modo Demo" con datos de prueba).
  - CRUD básico de ejercicios y plantillas de rutina.
  - Pantalla de entrenamiento activo para registrar series, reps, RIR y cardio.
- **Fase 2 (Analítica deportiva dentro de la app):**
  - Cálculo automático de tonelaje (volumen total) por grupo muscular y semana.
  - Estimación de 1RM (e1RM) por ejercicio y gráfica de progresión temporal.
  - Detección de estancamientos o fatiga (alertas visuales cuando se mantiene peso/reps subiendo el RIR o cae el rendimiento varias sesiones seguidas).
- **Fase 3 (Exportación para Data Science):**
  - Exportación en un clic del historial completo a **CSV** y **JSON** limpios para realizar análisis avanzados externos en Python (Pandas).

## 6. Instrucción para empezar
Actúa como mi arquitecto de software y mentor técnico. Vamos a construir este proyecto paso a paso, sin sobreingeniería y manteniendo un código limpio en TypeScript. Empieza proponiendo el esquema SQL exacto para crear las tablas y políticas de seguridad (RLS) en Supabase junto con sus interfaces en TypeScript.