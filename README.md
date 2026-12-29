# PRfit

PRfit es una aplicación web para apuntar tus entrenamientos de fuerza desde el móvil y saber si estás progresando. El nombre viene de *Personal Record*, la mejor marca personal.

Nació para sustituir mi bloc de notas. Un bloc guarda lo que hiciste, pero no te dice cuánto levantaste la última vez, si llevas semanas estancado o si ya toca subir peso. PRfit sí, y está pensada para usarse entre serie y serie, con una mano y sin depender de la cobertura del gimnasio.

**[Probar la demo](https://prfit-ten.vercel.app/?demo)**: sin registro y con datos ficticios.

![Pantallas de la app: rutinas, sesión en curso con un drop set, historial, calendario, avisos y tonelaje semanal](docs/capturas.png)

## Qué hace

- **Recuerda tu última sesión.** Cada ejercicio se abre con los pesos y las repeticiones de la última vez.
- **Apunta drop sets.** Guarda el peso y las repeticiones de cada bajada dentro de la misma serie.
- **Se adapta al día.** Puedes añadir, quitar o reordenar ejercicios durante el entreno sin cambiar tu rutina. El panel para apuntar se esconde deslizándolo hacia abajo.
- **Enseña tu constancia.** Un calendario marca los días que has entrenado, con el color que elijas para cada rutina.
- **Te avisa.** Detecta posible fatiga, bajadas de rendimiento, estancamientos y ejercicios listos para subir peso.
- **Muestra tu progreso.** Gráficas del peso levantado cada semana por grupo muscular y del 1RM estimado de cada ejercicio, es decir, el peso máximo que podrías levantar una vez.
- **Funciona sin conexión.** Los entrenos se guardan en el móvil y se suben al recuperar la red.
- **Tus datos son tuyos.** Todo el historial se puede exportar a CSV y JSON.

## Cómo funciona

1. **Elige qué toca hoy.** Empieza una de tus rutinas, como «Pecho y Tríceps» o «Pierna», o un entreno libre. Cada rutina muestra cuándo la hiciste por última vez.
2. **Apunta cada serie.** Peso y repeticiones ya vienen rellenos. Si repites lo de la última vez, son dos toques: el RIR y «Serie hecha». Si cambias el peso, las siguientes series que iban igual se actualizan solas. Si has hecho un drop set, pulsa «Drop set» y apunta el peso y las repeticiones de cada bajada.
3. **Termina el entreno.** Verás la duración y el peso total levantado. También puedes añadir cardio y notas.
4. **Revisa tu progreso.** En Historial puedes consultar y corregir cualquier entreno. En Calendario ves qué días has ido. En Analítica están los avisos y las gráficas.

El **RIR** (repeticiones en reserva) es cuántas repeticiones más podrías haber hecho antes de fallar. Un RIR de 2 significa que te quedaban dos. Apuntarlo permite distinguir entre repetir una marca con margen y repetirla al límite.

## Tecnología

React, TypeScript, Vite, Tailwind CSS y Supabase (PostgreSQL y autenticación), desplegado en Vercel. Las gráficas son SVG propio, sin librería.

## Decisiones de diseño

- **La seguridad está en la base de datos.** Row Level Security limita cada fila a su dueño. Además, las claves ajenas incluyen `user_id`, así que una serie no puede apuntar al ejercicio de otra persona.
- **Sin conexión y sin duplicados.** Lo terminado entra en una cola local. Los identificadores se generan en el móvil y el guardado es una única transacción idempotente, por lo que reenviar un entreno no lo repite.
- **La demo está aislada.** La interfaz habla con los datos a través de `Repo`, que tiene dos implementaciones. La de la demo genera los datos en el navegador y no hace ninguna petición a Supabase.
- **La migración se prueba de verdad.** Los tests ejecutan el SQL en un PostgreSQL embebido y comprueban que un usuario no puede leer, modificar ni sobrescribir los datos de otro.

## Cómo se calculan las métricas

- **Tonelaje:** peso × repeticiones, con todas las bajadas de los drop sets. El peso corporal se apunta como 0 kg, así que no suma.
- **1RM estimado:** fórmula de Epley sobre repeticiones + RIR. Sin RIR apuntado se asume 0. De un drop set solo cuenta el peso inicial, sin RIR porque se da por hecho que llega al fallo.
- **Avisos**, según las 3 últimas sesiones de cada ejercicio:

| Aviso | Cuándo aparece |
| --- | --- |
| Posible fatiga | Mismo peso y repeticiones, y el RIR baja |
| Rendimiento a la baja | El 1RM estimado cae en cada sesión, al menos un 2 % en total |
| Estancado | Ninguna de las 3 mejora más de un 1 % la sesión anterior a ellas |
| Listo para subir | Mismo peso y repeticiones, y el RIR sube |
