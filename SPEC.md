# EnergyChallenge App: especificación general

Estado: borrador para revisión · Edición objetivo: #ec27 · Zona horaria: `America/Santiago`

## 1. Objetivo

Convertir la web promocional estática de #EnergyChallenge en una aplicación que acompañe a cada colegio de la Región de Valparaíso durante todo el concurso: inscripción, capacitación, diseño del plan de acción, ejecución, reporte de boletas y premiación.

Hoy ese recorrido ocurre en formularios externos (`tinyurl.com/ec-inscripcion`, `ec-autorizacion`, `ec-plan`, `ec-ahorros`), correos, y un ranking que se edita a mano en `src/data/ranking.toml`. La app reemplaza esos formularios por un solo lugar con sesión, estado y plazos.

### La app tiene éxito si

1. Un profesor guía completa el concurso entero sin usar un formulario externo ni pedir un enlace por correo.
2. Cada colegio sabe en todo momento en qué etapa está, qué le falta y cuándo vence.
3. El ranking sale de boletas validadas y cualquier persona de la organización puede reconstruir cada porcentaje.
4. Abrir una nueva edición, o actualizar sus bases, plazos y premios, no requiere modificar código.

### Periodicidad

El concurso se realiza una vez al año, en el segundo semestre, según los auspiciadores y los requerimientos de la autoridad. La app debe seguir siendo útil entre ediciones (promoción, información educativa, ranking e historial) y admitir que un año se postergue o no se realice.

### Escala

El historial registra entre 7 y 10 colegios por edición (2022 a 2025) y el ranking 2026 publica 9. Se diseña para 100 colegios inscritos. Por eso la validación de boletas es humana y no se construyen lectura automática de boletas (OCR), colas ni microservicios.

## 2. Mapa de documentos

| Documento | Cubre |
| --- | --- |
| [00 Arquitectura](specs/00-arquitectura/SPEC.md) | Tecnología, modelo de datos, permisos, privacidad |
| [01 Inscripción](specs/01-inscripcion/SPEC.md) | Registro del colegio, admisibilidad, autorización de dirección |
| [02 Capacitación](specs/02-capacitacion/SPEC.md) | Sesiones, materiales, asistencia |
| [03 Plan de acción](specs/03-plan-de-accion/SPEC.md) | Equipo, diagnóstico energético, medidas |
| [04 Ejecución](specs/04-ejecucion/SPEC.md) | Avance de medidas, bitácora, lecturas del medidor |
| [05 Consumos y ahorro](specs/05-consumos-y-ahorro/SPEC.md) | Boletas, validación, fórmula oficial |
| [06 Ranking y premios](specs/06-ranking-y-premios/SPEC.md) | Orden, desempate, 1.º a 5.º lugar, bono territorial, publicación |
| [07 Administración](specs/07-administracion/SPEC.md) | Ediciones, plazos, revisión, histórico |
| [08 Comunicación](specs/08-comunicacion/SPEC.md) | Anuncios, consultas, avisos, coordinación entre colegios |
| [09 Cumplimiento e historial](specs/09-cumplimiento-e-historial/SPEC.md) | Comparación de avance entre colegios, participaciones anteriores |
| [10 Diseño visual](specs/10-diseno/SPEC.md) | Referencia visual de toda la app: concepto, colores, componentes y estado por sección |

Este documento manda sobre los demás en roles, etapas y glosario. El documento 05 manda en todo cálculo.

## 3. Roles

| Rol | Quién es | Qué puede hacer |
| --- | --- | --- |
| Visitante | Público general | Ver promoción, bases, información educativa, consultas publicadas, ranking e histórico |
| Profesor guía | Docente responsable del colegio | Gestionar toda la participación de su colegio |
| Colaborador | Otro adulto del colegio, invitado por el profesor guía | Editar plan y bitácora; no envía etapas ni boletas |
| Director(a) | Dirección del establecimiento | Firmar la autorización con un enlace personal, sin crear cuenta |
| Mentor | Apoyo de auspiciadores u organización | Ver los colegios asignados y comentar su plan y bitácora; no ve datos de energía, boletas ni documentos |
| Organización | Equipo de la Seremi de Energía | Revisar, validar, comunicar, proponer ranking |
| Administrador | Responsable del concurso | Lo anterior, más configurar ediciones, asignar roles y publicar resultados |

Los estudiantes **no tienen cuenta** en la primera versión y no se guardan sus nombres (ver privacidad en [00](specs/00-arquitectura/SPEC.md#6-privacidad)).

## 4. Recorrido del concurso

```mermaid
flowchart LR
  A[Inscripción] --> B[Autorización de dirección]
  A --> C[Capacitación]
  B --> D[Plan de acción]
  C --> D
  D --> E[Ejecución]
  E --> F[Reporte de boletas]
  F --> G[Validación y ranking]
  G --> H[Premiación]
```

Las fechas siguientes son las de las bases 2026 publicadas en `/rules/2026`. Sirven como plantilla; las de 2027 las define la organización en [07](specs/07-administracion/SPEC.md).

| Hito (`clave`) | Referencia 2026 | Bloquea al vencer |
| --- | --- | --- |
| `lanzamiento` | 8 jun, 10:00 | Abre la inscripción |
| `cierreConsultas` | 29 jun, 18:00 | Nuevas consultas formales |
| `cierreInscripcion` | 17 jul, 10:00 | Nuevas inscripciones |
| `capacitacion` | 24 jul, 10:00 | Nada |
| `cierreAutorizacion` | 31 jul, 23:59 | Firma de dirección |
| `cierrePlan` | 31 jul, 23:59 | Entrega del plan |
| `inicioCompetencia` / `finCompetencia` | 1 ago a 30 sep | Nada; delimitan la ejecución |
| `cierreConsumos` | 31 oct, 23:59 | Envío de boletas |
| `publicacionRanking` | 4 nov | Nada; la publicación es un acto manual |
| `premiacion` | 11 a 13 nov, 12:00 | Nada |

### Estado de una participación

Cada etapa tiene su propio estado. No existe un único estado global que haya que mantener sincronizado.

| Etapa | Estados |
| --- | --- |
| Inscripción | `borrador` → `enviada` → `admitida`, `observada` o `rechazada`. `observada` vuelve a `enviada` |
| Autorización | `pendiente` → `solicitada` → `firmada` |
| Plan | `borrador` → `entregado` |
| Consumos | `borrador` → `enviado` → `validado` u `observado`. `observado` vuelve a `enviado` |

Además, una participación puede quedar `retirada` (la pide el colegio) o `descalificada` (la decide la organización, con motivo escrito).

Dos condiciones se **calculan**, no se guardan:

- **Habilitada para competir**: inscripción `admitida`, autorización `firmada` y plan `entregado`, sin retiro ni descalificación.
- **Candidata a premio**: habilitada, consumos `validado` y ahorro mayor que 0.

## 5. Panel del colegio

Es la pantalla de inicio del profesor guía y el centro de la app.

- **Siguiente paso**: una sola acción destacada, con su plazo ("Entrega tu plan de acción, quedan 6 días").
- **Línea de etapas**: las seis etapas con su estado: pendiente, en curso, en revisión, requiere corrección, lista o vencida.
- **Observaciones abiertas** de la organización, con enlace al campo que hay que corregir.
- **Anuncios** recientes y próxima capacitación.
- **Cumplimiento** propio y comparación con los demás colegios ([09](specs/09-cumplimiento-e-historial/SPEC.md)).
- **Mi energía**: línea base, consumo y ahorro, visibles solo para el establecimiento.
- **Historial** de participaciones anteriores.

Prioridad del siguiente paso: primero las observaciones abiertas, luego la etapa pendiente con el plazo más cercano, luego lo opcional.

## 6. Requisitos transversales

| ID | Requisito |
| --- | --- |
| GEN-1 | Todo plazo se evalúa con la hora del servidor. Un envío posterior se rechaza aunque el formulario estuviera abierto. |
| GEN-2 | La organización puede otorgar una prórroga a un colegio y etapa, con motivo y nueva fecha. Queda en auditoría. |
| GEN-3 | Los formularios largos guardan borrador automáticamente y se pueden retomar en otro dispositivo. |
| GEN-4 | La app funciona en un teléfono de 360 px de ancho y se puede operar completa con teclado. Meta: WCAG 2.2 AA. |
| GEN-5 | Textos en español de Chile; números con coma decimal; fechas en `America/Santiago`. |
| GEN-6 | Cada cambio de estado registra quién, cuándo, antes y después. |
| GEN-7 | Un error nunca borra lo escrito. El mensaje dice qué pasó y qué hacer. |
| GEN-8 | Las zonas de trabajo no reproducen audio ni video de fondo. La identidad visual (logo, gatitos, color) se mantiene. |
| GEN-9 | Los datos de energía de un colegio (consumos, línea base, lecturas, boletas, proyección y ahorro sin publicar) los ven solo ese colegio y la organización, que los necesita para validar. Hacia los demás solo sale el porcentaje de ahorro del ranking publicado. |
| GEN-10 | Toda la app, incluidas las páginas públicas y las etapas por construir, sigue el diseño de [10](specs/10-diseno/SPEC.md): espacio, neón y un color por etapa. |

## 7. Qué pasa con la web actual

| Ruta | Destino |
| --- | --- |
| `/`, `/fullcolor` | Se mantienen. El botón principal cambia según la etapa: inscribirse, entrar o ver resultados |
| `/plan` | Se mantiene como guía pública y se enlaza desde el editor del plan |
| `/rules/2026` | Se conserva como archivo. Desde 2027, `/rules/{año}` muestra las bases que la organización edita en la app |
| `/ranking` | Lee el resultado publicado. `ranking.toml` queda solo como fuente de migración |
| `/records` | Lee el histórico migrado. `records.json` queda solo como fuente de migración |
| `/app/*` | Nueva zona con sesión para colegios y mentores |
| `/admin/*` | Nueva zona para la organización |

## 8. Orden de construcción

Cada entrega debe estar en producción antes del hito que la usa.

| Entrega | Contenido | Necesaria antes de |
| --- | --- | --- |
| E1 Base | Proyecto de datos, sesión, roles, ediciones y bases dinámicas | E2 |
| E2 Inscripción | 01, panel del colegio, historial y cumplimiento de 09, carga del histórico, revisión, correos y consultas de 08 | `lanzamiento` |
| E3 Preparación | 02, 03, anuncios de 08 | `cierreInscripcion` |
| E4 Ejecución | 04, mentores, muro de buenas prácticas | `inicioCompetencia` |
| E5 Resultados | 05, 06 | `finCompetencia` |

Si el tiempo no alcanza, E4 es la entrega que se puede recortar: no interviene en el ranking. Los formularios actuales quedan como respaldo hasta cerrar cada etapa en la app.

## 9. Fuera de alcance de la primera versión

Cuentas para estudiantes, app nativa, lectura automática de boletas, conexión con distribuidoras, medición en tiempo real, pagos, y otros energéticos (gas, leña) en el cálculo del ahorro. El diagnóstico del plan sí los registra.

## 10. Decisiones pendientes

La construcción puede avanzar con el valor propuesto. Las marcadas con ⚖️ cambian las reglas del concurso y deben quedar escritas en las bases 2027.

| # | Pregunta | Valor propuesto |
| --- | --- | --- |
| D2 ⚖️ | ¿Se calcula también por promedio diario la boleta **evaluada** cuando no cubre justo el periodo? | No, igual que en las bases 2026. Es una opción de cada edición |
| D3 ⚖️ | ¿Cómo se trata un colegio con varios medidores? | Declararlos todos y sumar sus kWh |
| D4 ⚖️ | ¿Cómo se trata un colegio con paneles solares u obras grandes entre ambos periodos? | Declaración obligatoria y revisión caso a caso |
| D5 ⚖️ | ¿La capacitación es requisito para competir? | No, igual que en las bases 2026 |
| D6 ⚖️ | ¿Qué ocurre con un empate matemáticamente exacto? | Comparten lugar y la organización resuelve por acta |
| D7 ⚖️ | ¿Hasta qué año atrás puede ir la base de un participante antiguo? | Sin límite, con boleta de respaldo |
| D8 | ¿Se publican los colegios con ahorro negativo? | Sí, como en 2026; configurable |
| D9 | ¿Se usa un proyecto Firebase propio, separado de `myappt51`? | **Decidido:** sí, `energychallenge-app`, para los datos y el sitio |
| D10 | ¿Qué servicio y remitente envían los correos? | Dominio institucional, por definir con informática |
| D11 | ¿Cuánto tiempo se guardan boletas y datos de contacto? | 24 meses tras la premiación, por validar con jurídica |

**Histórico en pausa.** La organización está revisando la documentación de ediciones anteriores, porque la forma de evaluación no es clara. No se carga ningún resultado hasta tener su confirmación. Antes de abrir la inscripción se necesitan, como mínimo, los primeros lugares (regla INS-3) y los años en que cada colegio implementó un plan (INS-5).

### Decisiones tomadas

| Tema | Decisión |
| --- | --- |
| Bases | Son dinámicas: cada edición tiene las suyas y se pueden actualizar año a año ([07](specs/07-administracion/SPEC.md#3-bases-dinámicas)) |
| Línea base | Si la boleta cubre más de un periodo, se usa una **línea base calculada** por promedio diario, y se informa así al postulante ([05](specs/05-consumos-y-ahorro/SPEC.md#4-línea-base-calculada)) |
| Premios | 1.er lugar fijo; 2.º y 3.º opcionales antes de la inscripción; 4.º y 5.º se pueden sumar durante el concurso, también como sorpresa o por confirmar ([06](specs/06-ranking-y-premios/SPEC.md#3-premios)) |
| Privacidad de la energía | El ranking muestra solo porcentaje de ahorro. Los consumos son visibles para el propio establecimiento, nunca para los demás (GEN-9) |
| Comparación | Los colegios comparan su porcentaje de cumplimiento de etapas, no su energía ([09](specs/09-cumplimiento-e-historial/SPEC.md)) |

## 11. Inconsistencias detectadas en las fuentes

Conviene resolverlas antes de migrar o de publicar bases nuevas.

1. **Ganadores 2022.** `ranking.toml` da el primer lugar a Escuela Básica La Pampilla (65,27 %). `records.json` se lo da a Escuela E-298 España. Importa porque el primer lugar no puede volver a concursar.
2. **Ganadores 2023.** Están en `records.json`, pero no en `ranking.toml`.
3. **Ganadores 2024.** `ranking.toml` repite el segundo lugar (Escuela Teniente Ignacio Serrano Montaner).
4. **Edición 2026.** Está en `ranking.toml`, pero aún no en `records.json`.
5. **Fechas en código.** `ChallengeContext.ts` calcula un lanzamiento el 5 de junio y una premiación en diciembre de 2025; la página de bases dice 8 de junio y noviembre de 2026.
6. **Duración.** La portada dice 30 días; las bases dicen 31 días y también un mes.

## 12. Glosario

- **Edición**: una versión anual del concurso (#ec27).
- **RBD**: rol de base de datos, identificador oficial de cada establecimiento en Chile.
- **Participación**: un establecimiento dentro de una edición.
- **Energía base**: kWh del periodo de referencia. También, línea base.
- **Línea base calculada**: energía base estimada a partir del consumo promedio diario de una boleta que cubre más días que el periodo del concurso.
- **Energía evaluada**: kWh del periodo de competencia.
- **Cumplimiento**: porcentaje de avance en las etapas del concurso. No mide ahorro.
- **Periodo de lectura**: días entre dos lecturas del medidor. No es la fecha de facturación.
- **Suministro**: un medidor o número de cliente del colegio.
