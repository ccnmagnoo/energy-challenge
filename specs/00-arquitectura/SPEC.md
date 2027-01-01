# 00 · Arquitectura, datos y permisos

Depende de: [SPEC general](../../SPEC.md)

## 1. Decisión técnica

Mantener Astro y Firebase, que el proyecto ya usa, y agregar una zona de aplicación en el mismo sitio.

| Capa | Elección | Motivo |
| --- | --- | --- |
| Sitio público | Astro estático, como hoy | Ya funciona y es rápido |
| `/app` y `/admin` | Páginas Astro estáticas con componentes React y TypeScript | Son pantallas privadas y no necesitan renderizado en servidor |
| Sesión | Firebase Authentication: enlace por correo y Google | Los profesores ya reciben enlaces por correo; evita contraseñas |
| Datos | Cloud Firestore | Volumen bajo, reglas de acceso por documento |
| Archivos | Cloud Storage | Boletas y evidencias privadas |
| Lógica sensible | Cloud Functions (TypeScript) | Plazos, estados, cálculo y publicación no pueden depender del navegador |
| Tareas programadas | Cloud Scheduler | Recordatorios |

Alternativas descartadas: Astro con renderizado en servidor (agrega operación sin beneficio para pantallas privadas) y seguir con formularios externos conectados por API (mantiene el estado repartido).

### Consecuencias

- Se necesita el **plan Blaze** (pago por uso). Cloud Storage [lo exige](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024) y Cloud Functions también. Configurar una alerta de presupuesto antes de abrir E2.
- Sitio y datos viven en el proyecto `energychallenge-app` (D9). La dirección pasa a ser `energychallenge-app.web.app`; la anterior, `energychallenge.web.app`, pertenece a `myappt51` y queda como redirección.
- Ubicar Firestore, Storage y Functions en la misma región. Preferir Santiago (`southamerica-west1`) si los tres servicios la admiten al crear el proyecto. La ubicación de Firestore no se puede cambiar después. Excepción: Cloud Scheduler no existe en Santiago, así que los recordatorios se ejecutan en São Paulo (`southamerica-east1`), donde leen de paso el nombre del colegio y el correo del responsable. Jurídica debe considerarlo.

## 2. Estructura del repositorio

```text
src/pages/app/        pantallas del colegio y mentor
src/pages/admin/      pantallas de la organización
src/features/         pantallas por área (sesion, colegio, admin, bases…)
shared/dominio/       tipos, validaciones y cálculo; sin dependencias de Firebase
functions/            Cloud Functions; importa shared/dominio
firebase.json             sitio, funciones, reglas y emuladores
firebase.redireccion.json redirección desde la dirección anterior
firestore.rules, storage.rules
tests/                dominio y reglas
```

`shared/dominio` se usa en el navegador para dar respuesta inmediata y en el servidor para decidir. El resultado del servidor es el único oficial.

## 3. Modelo de datos

| Colección | Contenido | Identificador |
| --- | --- | --- |
| `ediciones` | Año, estado, hitos, premios, parámetros de cálculo | año |
| `ediciones/*/bases` | Versiones publicadas de las bases | `v1`, `v2`… |
| `ediciones/*/respuestas` | Consultas respondidas sobre las bases, sin datos de quien preguntó; lectura pública | el de la consulta |
| `ediciones/*/reservado` | Lista completa de premios y borrador de las bases; solo organización | `premios`, `bases` |
| `roles` | Personas con rol asignado | uid |
| `directorio` | Un solo documento con RBD, nombre y comuna de cada establecimiento | `actual` |
| `usuarios` | Nombre, correo, teléfono, preferencias | uid |
| `participaciones` | Edición, RBD, miembros, estados por etapa, prórrogas, mentor | `{año}_{rbd}` |
| `participaciones/*/privado` | Datos de la inscripción, autorización y contacto de dirección | `inscripcion`, `autorizacion` |
| `participaciones/*/servidor` | Código de firma vigente; nadie lo lee desde el navegador | `firma` |
| `participaciones/*/solicitudes` | Personas que piden acceso al colegio | uid |
| `firmas` | Enlaces de firma; solo servidor | hash del código |
| `correos` | Cola de envío; solo servidor | una clave por aviso, para no duplicar |
| `participaciones/*/plan` | Plan vigente y versiones entregadas | `actual`, `v1`, `v2`… |
| `participaciones/*/bitacora` | Registros de ejecución | automático |
| `participaciones/*/suministros` | Medidores del colegio | automático |
| `participaciones/*/boletas` | Una boleta por suministro y periodo | automático |
| `participaciones/*/lecturas` | Lecturas del medidor | automático |
| `participaciones/*/energia` | Potencias y estimaciones del plan, línea base, proyección y detalle del cálculo | fijo |
| `participaciones/*/observaciones` | Correcciones pedidas por la organización | automático |
| `historial` | Resultado de ediciones pasadas; por ahora se lee solo con `verHistorial` | `{año}_{rbd}` |
| `historial/*/privado` | Consumos, plan y cumplimiento de esa edición | `detalle` |
| `ediciones/*/cumplimiento` | Porcentajes por etapa, sin datos de energía | RBD |
| `ediciones/*/miembros` | A qué colegio pertenece cada persona en esa edición | uid |
| `capacitaciones` | Sesiones, material y asistencia | automático |
| `consultas` | Pregunta, autor y respuesta; las leen su autor y la organización | automático |
| `anuncios`, `practicas` | Comunicación | automático |
| `calculos` | Corridas del ranking, inmutables | automático |
| `publicaciones` | Resultado público de cada edición | año |
| `auditoria` | Cambios de estado y acciones de la organización | automático |

Reglas del modelo:

- **DAT-1** El identificador `{año}_{rbd}` impide dos participaciones del mismo colegio en una edición.
- **DAT-2** Los instantes se guardan como `Timestamp` UTC. Las fechas de lectura de boletas son fechas civiles `AAAA-MM-DD`, sin hora, para que el cambio de horario de septiembre no altere el conteo de días.
- **DAT-3** Los kWh se guardan como enteros.
- **DAT-4** El ahorro no se guarda en la participación. Vive en `calculos`, con las entradas usadas y el tipo de línea base (`directa` o `calculada`).
- **DAT-5** `publicaciones` contiene solo datos públicos: puesto, nombre, comuna, porcentaje de ahorro y premio. Nunca kWh, ni siquiera ocultos en la respuesta.
- **DAT-6** `ediciones` es de lectura pública. Los premios en `borrador` y el contenido de los premios `sorpresa` se guardan aparte, en `ediciones/*/reservado`, visible solo para la organización.
- **DAT-7** Firestore entrega documentos completos, sin ocultar campos. Por eso toda cifra de energía se guarda en documentos propios y no junto a datos que leen mentores u otros colegios.

## 4. Operaciones del servidor

Salvo el perfil propio, toda escritura pasa por funciones, incluidos los borradores:

| Función | Quién | Efecto |
| --- | --- | --- |
| `crearParticipacion`, `guardarInscripcion`, `descartarInscripcion`, `enviarInscripcion` | Profesor guía | Revisa plazo, admisibilidad y unicidad |
| `invitarColaborador` | Profesor guía | Envía invitación por correo |
| `solicitarAutorizacion`, `firmarAutorizacion` | Profesor guía; enlace de dirección | Emite y consume el enlace personal |
| `entregarPlan` | Profesor guía | Congela una versión |
| `enviarConsumos` | Profesor guía | Bloquea la edición y pide validación |
| `solicitarAcceso`, `resolverAcceso` | Docente; profesor guía u organización | Suma a otra persona al colegio |
| `importarDirectorio` | Administrador | Carga el CSV de establecimientos |
| `resolverInscripcion` | Organización | Admite, observa o rechaza con motivo |
| `cambiarBaja` | Profesor guía; organización | Retira; descalifica o reincorpora con motivo |
| `enviarConsulta` | Cualquier persona con sesión | Hasta 5 sin responder |
| `responderConsulta` | Organización | Publica las de bases y responde en privado las demás |
| `verHistorial` | Miembros del colegio y organización | Entrega el detalle privado solo tras la admisión |
| `otorgarProrroga` | Organización | Cambia el plazo de una etapa para un colegio |
| `calcularRanking` | Organización | Crea una corrida inmutable |
| `publicarRanking` | Administrador | Copia una corrida a `publicaciones` |
| `publicarBases` | Administrador | Congela una versión y avisa a los colegios |
| `asignarRol` | Administrador | Cambia permisos |

Toda función valida sesión, rol, pertenencia, plazo y estado previo; aplica el cambio en una transacción; escribe auditoría; y puede repetirse sin duplicar efectos.

## 5. Permisos

| Recurso | Visitante | Colegio propio | Otro colegio | Mentor asignado | Organización |
| --- | --- | --- | --- | --- | --- |
| Edición, publicaciones, anuncios públicos | Leer | Leer | Leer | Leer | Escribir |
| Inscripción | No | Leer y editar borrador | No | Leer nombre y comuna | Leer y resolver |
| Autorización | No | Ver estado | No | No | Leer |
| Plan y bitácora, sin cifras de energía | No | Leer y editar | No | Leer y comentar | Leer y comentar |
| Boletas | No | Leer y editar borrador | No | No | Leer y validar |
| Lecturas, línea base, proyección y cálculo | No | Leer; registrar lecturas | No | No | Leer |
| Cumplimiento de etapas | No | Leer | Leer | Leer | Leer |
| Historial privado | No | Leer | No | No | Leer |
| Prácticas compartidas | No | Leer y publicar | Leer | Leer | Moderar |
| Auditoría | No | No | No | No | Leer |

- **SEG-1** Roles de organización, administrador y mentor en *custom claims*. La pertenencia al colegio está en la participación.
- **SEG-2** Negar por defecto en reglas de Firestore y Storage.
- **SEG-3** Archivos: PDF, JPG o PNG de hasta 10 MB. Se verifica el tipo real en el servidor. Descarga solo con sesión y permiso, sin enlaces públicos permanentes.
- **SEG-4** App Check en las funciones y límite de intentos en enlaces y formularios públicos.
- **SEG-5** Claves de servicios solo en Secret Manager. Nunca en el repositorio, el navegador ni documentos compartidos.
- **SEG-6** Las cuentas de organización y administrador usan segundo factor.

## 6. Privacidad

El concurso trabaja con colegios, por lo que la regla es no recolectar datos de menores.

- **PRI-1** El equipo escolar se registra por rol, curso y cantidad de integrantes. No se piden nombres, RUT, correos ni fotos de estudiantes.
- **PRI-2** Las evidencias fotográficas no deben mostrar personas. El formulario lo advierte y la organización puede eliminarlas.
- **PRI-3** De los adultos se piden solo nombre, cargo, correo y teléfono institucional. No se pide RUT.
- **PRI-4** Antes de enviar la inscripción se informa finalidad, responsable, plazo de conservación y cómo pedir acceso, corrección o eliminación.
- **PRI-5** Al vencer el plazo de conservación (D11) se eliminan boletas y contactos. Se conserva el histórico público.

Contexto legal, **por validar con el área jurídica**: la Ley 21.719 reforma la protección de datos personales. Según una [guía de consultora](https://orbixconsultor.cl/guias/vigencia-ley-21719), la Ley 21.855 movió su entrada en vigencia al 15 de octubre de 2027. Esa fecha caería dentro de la edición 2027, antes del cierre de reporte de boletas, así que conviene cumplirla desde el inicio. Un [análisis publicado](https://actualidadjuridica.doe.cl/con-permiso-de-los-padres-la-estrecha-base-de-licitud-para-tratar-datos-de-ninos-y-ninas-en-la-nueva-ley-de-proteccion-de-datos-personales/) indica que el consentimiento parental es la base principal para tratar datos de menores de 14 años, lo que refuerza PRI-1.

## 7. Calidad

- Pruebas unitarias de `shared/dominio`, con todos los casos de [05](../05-consumos-y-ahorro/SPEC.md) y [06](../06-ranking-y-premios/SPEC.md).
- Pruebas de reglas con el emulador: por cada fila de permisos, un acceso permitido y uno denegado.
- Una prueba de extremo a extremo: inscribir, firmar, entregar plan, enviar boletas, validar, calcular y publicar.
- Integración continua en cada pull request: tipos, pruebas y `npm run build`.
- Respaldo diario de Firestore y una restauración probada antes de `cierreConsumos`.
