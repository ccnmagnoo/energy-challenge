# 10 · Diseño visual

Aplica a: `/app/`, `/admin/`, `/firma/` y `/rules/` · Referencias: portada (`/`) y [`/ranking/`](../../src/pages/ranking/index.astro)

## 1. Propósito

Que la app se sienta parte del mismo concurso que la web: colorida, espacial y con luces de neón, atractiva para estudiantes y docentes. El color entusiasma y orienta, pero nunca estorba al llenar un formulario o revisar una lista.

## 2. Qué se toma de la web original

| Elemento de la web | Uso en la app |
| --- | --- |
| Galaxia de fondo y destellos violeta y turquesa | Fondo fijo de todas las pantallas, como imagen liviana y sin video |
| Anillo de seis colores del logo | Un color por etapa y el **anillo de cumplimiento** |
| Portada de `/ranking/`: etiqueta, título con degradado, datos e ilustración | `Portada`, en el panel del colegio y en Inscripciones |
| Tarjetas del podio con borde luminoso | Tarjetas de etapas y paneles con borde en degradado |
| Barras de ahorro con degradado | Medidores de la comparación de cumplimiento |
| Gatitos del concurso | Una escena por situación del colegio |

### Mejoras sobre el original

- Titulares en **Fredoka**, redondeada como el logotipo. Se sirve desde el sitio. La web actual usa la fuente de cada equipo.
- Texto siempre sobre superficies casi opacas: la galaxia nunca queda detrás de un párrafo ni de un formulario.
- Colores de texto revisados para leerse sobre fondo oscuro.
- Sin video ni música: la app se usa para trabajar, a menudo con datos móviles.

## 3. Color

Fondo `--noche` `#0b0717`, paneles `--superficie` `#120c24` y superficies internas `--superficie-alta` `#1d1438`. Texto `--tinta` `#f4f0ff` y secundario `--tinta-suave` `#bdb5d6`.

**Cada etapa tiene un solo color en toda la app**: tarjeta, anillo y columna de la comparación.

| Etapa o componente | Variable | Color |
| --- | --- | --- |
| Inscripción | `--t-inscripcion` | `#38c6ff` |
| Autorización de dirección | `--t-autorizacion` | `#ff7bb8` |
| Capacitación | `--t-capacitacion` | `#ff9d4d` |
| Plan de acción | `--t-plan` | `#d7df23` |
| Ejecución y avance del plan | `--t-ejecucion` | `#62dd7c` |
| Reporte de boletas | `--t-boletas` | `#bb86ff` |
| Fechas clave | `--t-fechas` | `#ffd76a` |

- **DIS-1** El degradado oro, rosa y cian (`--arcoiris`) se reserva para títulos y el borde de la portada.
- **DIS-2** El color nunca es la única señal: toda etapa, estado y medidor lleva también texto o número.
- **DIS-3** Contraste mínimo de 4,5:1 en textos y de 3:1 en bordes de campos.

## 4. Componentes

| Componente | Regla |
| --- | --- |
| `Portada` | Una por pantalla, arriba. Dice dónde estás, qué sigue y hasta cuatro datos |
| `Titulo` | Pantallas de administración sin portada. El estado va como etiqueta al lado |
| Anillo de cumplimiento | Seis arcos, uno por componente, llenos según su porcentaje; el total va al centro. Solo para colegios admitidos |
| Etapas | Seis tarjetas en el computador y una lista compacta en el teléfono. Brilla solo la etapa en curso |
| Cronograma de plazos | Una barra por plazo con el color de su etapa, meses de fondo y línea punteada en el día de hoy |
| `.panel` | Borde en degradado. Variantes: `oro` para premios e historial, `rosa` para pedidos y consultas, `lima` para logros |
| Botones | Un botón principal violeta por bloque; los demás, con borde cian. Las acciones graves, en rojo |

Escenas: salón de clases al inscribirse, pasillo mientras falta la firma, mesa del plan al quedar habilitado para el plan y concierto en los demás casos. El laboratorio acompaña el ingreso.

- **DIS-4** Las ilustraciones son decorativas y se sirven en WebP, de menos de 120 KB cada una.
- **DIS-5** Administración usa el mismo lenguaje con menos ilustración: solo Inscripciones lleva portada. Tablas y formularios mandan.
- **DIS-6** El anillo y los medidores muestran cumplimiento. Nunca energía de otros colegios (GEN-9).

## 5. Movimiento, teléfono e impresión

- **DIS-7** Solo se animan el destello del fondo, la carga y el realce de los botones. Se detienen si la persona pide reducir el movimiento.
- **DIS-8** Todo funciona desde 360 px de ancho sin desplazar la página hacia el lado. Las tablas anchas se desplazan dentro de su panel.
- **DIS-9** La constancia y las bases se imprimen en negro sobre blanco, sin fondo.

## 6. Criterios de aceptación

- Dado un colegio con la inscripción en curso, entonces solo esa etapa brilla.
- Dado un colegio admitido, entonces los colores del anillo, de las etapas y de la comparación coinciden.
- Dada la constancia, cuando se imprime, entonces no aparecen fondo ni colores oscuros.
- Dada una persona que usa teclado, entonces siempre ve dónde está el foco.
