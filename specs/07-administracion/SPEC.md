# 07 · Administración del concurso

Reemplaza: edición de código y planillas · Entregas: E1 a E5, según etapa

## 1. Propósito

Que la organización opere una edición completa desde la app, sin tocar código.

## 2. Ediciones

Estados: `preparación` → `activa` → `cerrada`. Solo una puede estar activa.

- **ADM-1** Una edición se crea copiando la anterior. Los hitos, premios y parámetros quedan por confirmar.
- **ADM-2** Para activar se exigen todos los hitos en orden, premios del 1.º al 3.º, parámetros de cálculo y bases publicadas.
- **ADM-3** Si un hito cae en fin de semana o feriado, la app propone el siguiente día hábil a la misma hora, como indican las bases. La fecha guardada es siempre la definitiva.
- **ADM-4** Cambiar un hito de una edición activa exige motivo y avisa a los colegios afectados.
- **ADM-5** Los parámetros de cálculo no se pueden modificar desde `inicioCompetencia`.
- **ADM-6** Las bases se versionan. Una versión nueva muestra qué cambió y pide a los colegios tomar conocimiento. Según las bases 2026, se pueden modificar hasta antes de la competencia de ahorro.
- **ADM-7** La web pública obtiene año, plazos, premios y auspiciadores de la edición. Así desaparecen los años escritos a mano que enumera `AGENTS.md`.

## 3. Bandeja de trabajo

Inicio de la organización. Muestra lo que espera una acción, de más antiguo a más nuevo: inscripciones por revisar, consumos por validar, consultas sin respuesta y solicitudes de acceso.

Incluye un embudo de la edición: inscritos, admitidos, autorizados, con plan, con boletas y validados. Cada número abre la lista correspondiente, con filtros por comuna, etapa y mentor, y exportación a CSV.

**Ficha del colegio**: todo su expediente en una página, con prórrogas, observaciones, mentor y auditoría.

## 4. Revisión

- **REV-1** Una observación indica el campo, el motivo y el plazo de respuesta.
- **REV-2** Rechazar o descalificar exige motivo escrito, que el colegio recibe.
- **REV-3** Si dos personas abren el mismo caso, la segunda ve quién lo está revisando. Si ambas resuelven, vale la primera y la segunda recibe un aviso.
- **REV-4** La organización puede ver la app como un colegio, en modo solo lectura y con registro en auditoría.

## 5. Directorio de establecimientos

Se importa por CSV desde el directorio oficial del Mineduc, filtrado por la Región de Valparaíso. La importación muestra altas, cambios y errores antes de aplicar, y nunca borra un establecimiento con participaciones. Si falta un colegio, la organización puede crearlo a mano.

## 6. Migración del histórico

Fuentes: `src/assets/records.json` (2022 a 2025), `src/data/ranking.toml` (2022, 2024, 2025 y 2026) y la base de concursantes que mantiene la organización.

1. Unir registros por año y nombre normalizado.
2. Asignar el RBD con una propuesta automática que **confirma una persona**. Hay nombres escritos de varias formas ("Eleuterio Ramírez Molina", "Colegio Eleuterio Ramirez Molina").
3. Resolver los conflictos de la [sección 11 de la SPEC general](../../SPEC.md#11-inconsistencias-detectadas-en-las-fuentes).
4. Registrar por cada fila: año, RBD, puesto, ahorro si existe y si implementó plan. Según `/records`, todos los del listado lo implementaron.
5. Cargar solo cuando no queden conflictos en primeros lugares, porque definen la admisibilidad.

Los datos de contacto de ediciones anteriores no se migran.

## 7. Criterios de aceptación

- Dada una edición con `cierrePlan` anterior a `cierreInscripcion`, entonces no se puede activar y se indica el error.
- Dado un cambio de `cierreConsumos`, entonces la página de bases y los paneles muestran la nueva fecha sin desplegar el sitio.
- Dado un conflicto sin resolver en el primer lugar de 2022, entonces la migración no se completa.
- Dada una prórroga para un colegio, entonces solo ese colegio puede enviar fuera de plazo y el caso queda en auditoría.
