# 07 · Administración del concurso

Reemplaza: edición de código y planillas · Entregas: E1 a E5, según etapa

## 1. Propósito

Que la organización opere una edición completa desde la app, sin tocar código.

## 2. Ediciones

Estados: `preparación` → `activa` → `cerrada`. Solo una puede estar activa. Una edición también puede quedar `revocada`, con motivo y comunicado público; las bases 2026 lo permiten hasta 120 días después del lanzamiento. Las inscripciones se conservan en el historial privado y nadie obtiene puesto. Sin edición activa, la web muestra la última cerrada y anuncia la próxima solo si tiene fecha.

- **ADM-1** Una edición se crea copiando la anterior: bases, hitos, premios y parámetros quedan como punto de partida editable y por confirmar.
- **ADM-2** Para activar se exigen todos los hitos en orden, el premio del 1.er lugar confirmado, parámetros de cálculo y bases publicadas.
- **ADM-3** Si un hito cae en fin de semana o feriado, la app propone el siguiente día hábil a la misma hora, como indican las bases. La fecha guardada es siempre la definitiva.
- **ADM-4** Cambiar un hito de una edición activa exige motivo y avisa a los colegios afectados.
- **ADM-5** Los parámetros de cálculo quedan fijos desde `inicioCompetencia` (ver BAS-4).
- **ADM-6** La web pública obtiene año, plazos, premios y auspiciadores de la edición. Así desaparecen los años escritos a mano que enumera `AGENTS.md`.
- **ADM-7** Los plazos se editan en un cronograma a escala. Cada barra muestra los días desde la etapa anterior, en el orden de las etapas; si una queda antes que la previa, se indica cuántos días.
- **ADM-8** Una fecha se cambia arrastrando su punto, eligiéndola en el calendario, por número de días o escribiéndola. Todo se puede hacer también con teclado. Mover por días conserva la hora local.
- **ADM-9** Se puede mover una etapa junto con todas las siguientes. Nada se guarda hasta confirmar, y mientras tanto se ve la fecha guardada y se puede volver a ella.

## 3. Bases dinámicas

Cada edición tiene sus propias bases, que el administrador edita y publica desde la app. Hay dos tipos de contenido:

**Texto**, organizado en secciones que se pueden agregar, ordenar o quitar: convocatoria, requisitos, periodos, premios, derechos, difusión.

**Reglas configurables**, que la app además aplica:

| Regla | Valor de partida (2026) |
| --- | --- |
| Plazos de cada etapa | Los de `/rules/2026` |
| Meses y días del periodo evaluado | Agosto a septiembre, 31 días |
| Ajuste por días | Solo la boleta base |
| Años base admisibles para participantes antiguos | Año anterior o posterior a la implementación, sin límite de antigüedad |
| Excluir ganadores anteriores del 1.er lugar | Sí |
| Capacitación como requisito | No |
| Premios, comunas y distribuidora del bono | Según [06](../06-ranking-y-premios/SPEC.md#3-premios) |
| Publicar ahorros negativos | Sí |
| Plantilla del plan de acción | Tres capítulos de [03](../03-plan-de-accion/SPEC.md) |

- **BAS-1** El texto inserta las reglas como variables (por ejemplo, `{cierreInscripcion}`), para que lo publicado y lo que aplica la app no se contradigan.
- **BAS-2** Se trabaja en un borrador con vista previa. Publicar crea una versión numerada, con fecha y resumen de cambios. Las anteriores siguen visibles.
- **BAS-3** Si cambian con colegios inscritos, estos reciben un aviso con las diferencias y deben tomar conocimiento. No hacerlo no los descalifica, pero la organización ve quién falta.
- **BAS-4** Las reglas de cálculo y admisibilidad quedan fijas desde `inicioCompetencia`, porque las bases 2026 permiten modificaciones solo antes de esa fase. Los premios siguen su propia regla en [06](../06-ranking-y-premios/SPEC.md#3-premios) y los plazos, ADM-4.
- **BAS-5** Editar una edición nunca cambia las bases ni los resultados de años anteriores.
- **BAS-6** Una regla que no está en la tabla se puede publicar como texto, pero la app no la aplica sola. El editor lo advierte.

## 4. Bandeja de trabajo

Inicio de la organización. Muestra lo que espera una acción, de más antiguo a más nuevo: inscripciones por revisar, consumos por validar, consultas sin respuesta y solicitudes de acceso.

Incluye un embudo de la edición: inscritos, admitidos, autorizados, con plan, con boletas y validados. Cada número abre la lista correspondiente, con filtros por comuna, etapa y mentor, y exportación a CSV. La exportación general no incluye energía; la de energía es aparte y queda en auditoría.

**Ficha del colegio**: todo su expediente en una página, con prórrogas, observaciones, mentor y auditoría.

## 5. Revisión

- **REV-1** Una observación indica el campo, el motivo y el plazo de respuesta.
- **REV-2** Rechazar o descalificar exige motivo escrito, que el colegio recibe.
- **REV-3** Si dos personas abren el mismo caso, la segunda ve quién lo está revisando. Si ambas resuelven, vale la primera y la segunda recibe un aviso.
- **REV-4** La organización puede ver la app como un colegio, en modo solo lectura y con registro en auditoría.

## 6. Directorio de establecimientos

Se importa por CSV desde el directorio oficial del Mineduc, filtrado por la Región de Valparaíso. La importación muestra altas, cambios y errores antes de aplicar, y nunca borra un establecimiento con participaciones. Si falta un colegio, la organización puede crearlo a mano.

## 7. Migración del histórico

Fuentes: `src/assets/records.json` (2022 a 2025), `src/data/ranking.toml` (2022, 2024, 2025 y 2026) y la base de concursantes que mantiene la organización.

1. Unir registros por año y nombre normalizado.
2. Asignar el RBD con una propuesta automática que **confirma una persona**. Hay nombres escritos de varias formas ("Eleuterio Ramírez Molina", "Colegio Eleuterio Ramirez Molina").
3. Resolver los conflictos de la [sección 11 de la SPEC general](../../SPEC.md#11-inconsistencias-detectadas-en-las-fuentes).
4. Registrar por cada fila: año, RBD, puesto, ahorro si existe y si implementó plan. Según `/records`, todos los del listado lo implementaron.
5. Cargar solo cuando no queden conflictos en primeros lugares, porque definen la admisibilidad.

Los datos de contacto de ediciones anteriores no se migran.

Esta carga está **en pausa** hasta que la organización confirme los resultados (ver [decisiones pendientes](../../SPEC.md#10-decisiones-pendientes)).

## 8. Criterios de aceptación

- Dada una edición con `cierrePlan` anterior a `cierreInscripcion`, entonces no se puede activar y se indica el error.
- Dado un cambio de `cierreConsumos`, entonces la página de bases y los paneles muestran la nueva fecha sin desplegar el sitio.
- Dado un conflicto sin resolver en el primer lugar de 2022, entonces la migración no se completa.
- Dada una prórroga para un colegio, entonces solo ese colegio puede enviar fuera de plazo y el caso queda en auditoría.
- Dada la edición 2028 creada desde la 2027, cuando se cambia una regla en 2028, entonces 2027 no cambia.
- Dado un cambio de bases con colegios inscritos, entonces cada uno ve qué cambió y la organización ve quién tomó conocimiento.
