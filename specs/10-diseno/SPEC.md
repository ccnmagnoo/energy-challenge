# 10 · Diseño visual

**Referencia de diseño para toda la app**, lo que ya existe y lo que se construya en cada etapa · Estado por sección: [sección 7](#7-estado-por-sección) · Modelos: portada (`/`) y [`/ranking/`](../../src/pages/ranking/index.astro)

## 1. Propósito

Que la app se sienta parte del mismo concurso que la web: colorida, espacial y con luces de neón, atractiva para estudiantes y docentes. El color entusiasma y orienta, pero nunca estorba al llenar un formulario o revisar una lista.

### Concepto

**Espacio, neón y mucho color, para un concurso escolar.** Estas son las indicaciones de la organización y la regla que cumple cada una:

| Indicación | Cómo se cumple |
| --- | --- |
| Acorde a los colores y al diseño de la página principal | Misma galaxia, mismos destellos y colores del logo (secciones 2 y 3) |
| Colorido, con referencias al espacio y luces de neón | Fondo espacial, bordes luminosos y un color por etapa (DIS-10, DIS-11) |
| `/ranking/` como muestra profesional de lo que se busca | Es el modelo de portadas, tarjetas con borde en degradado y barras (sección 4) |
| Llamativo para estudiantes y profesores | Gatitos, títulos redondeados, íconos y lenguaje cercano (DIS-12) |
| Administración y vista del establecimiento acordes entre sí | Mismos componentes; administración usa menos ilustración (DIS-5) |
| Controles gráficos, no solo campos de texto | Fechas, avances y comparaciones se ven y se ajustan en un gráfico (DIS-13) |
| Días de cada plazo respecto del hito anterior del mismo año | Cronograma de plazos ([ADM-7](../07-administracion/SPEC.md#2-ediciones)) |
| Que quede claro si se entró como administrador | Etiqueta de rol junto al correo, en la barra superior |

- **DIS-10** Toda pantalla tiene la galaxia de fondo y contenido sobre paneles oscuros casi opacos. No hay pantallas blancas ni grises, salvo al imprimir y en el cuerpo de los correos (DIS-15).
- **DIS-11** Los paneles y tarjetas principales llevan borde en degradado. El brillo se reserva para lo que está en curso o lo que se puede tocar, para que siga llamando la atención.
- **DIS-12** El tono es de concurso infantil y juvenil: cercano y alegre, sin perder claridad. Errores, reglas y datos personales se escriben en tono directo, sin adornos.
- **DIS-13** Cuando un dato es una fecha, un avance o una comparación, se muestra con una forma gráfica además del número. Si es editable, también se puede cambiar desde el gráfico, con teclado y con un campo exacto.
- **DIS-14** Una pantalla nueva se arma con los componentes de la sección 4 y las variables de `src/styles/app.css`. Un color, una fuente o un componente nuevo se agrega primero aquí.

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
- Sin video ni música en las zonas con sesión, la firma y las bases: se usan para trabajar, a menudo con datos móviles. En las páginas públicas la música de #ecRadio se mantiene, sin partir sola y sin tapar el contenido.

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
| Podio de premios | Cinco lugares a la vista, con borde punteado en los que faltan o están en borrador |
| Interruptores y ejemplo | Las reglas se activan con interruptores y el cálculo se muestra con un ejemplo inventado, nunca con datos de un colegio |
| `.panel` | Borde en degradado. Variantes: `oro` para premios e historial, `rosa` para pedidos y consultas, `lima` para logros |
| Botones | Un botón principal violeta por bloque; los demás, con borde cian. Las acciones graves, en rojo |

Escenas: salón de clases al inscribirse, pasillo mientras falta la firma, mesa del plan al quedar habilitado para el plan y concierto en los demás casos. El laboratorio acompaña el ingreso.

- **DIS-16** Las esquinas usan solo cuatro medidas: 20 px en superficies (`--radio`), 12 px en lo que va dentro de ellas (`--radio-interior`), 8 px en piezas pequeñas (`--radio-mini`) y píldora en botones y etiquetas. Un elemento pegado al borde de otro lleva el radio exterior menos la separación, para que las curvas queden paralelas.
- **DIS-4** Las ilustraciones son decorativas y se sirven en WebP, de menos de 120 KB cada una.
- **DIS-5** Administración usa el mismo lenguaje con menos ilustración: solo Inscripciones lleva portada. Tablas y formularios mandan.
- **DIS-6** El anillo y los medidores muestran cumplimiento. Nunca energía de otros colegios (GEN-9).

## 5. Movimiento, teléfono e impresión

- **DIS-7** Solo se animan el destello del fondo, la carga y el realce de los botones. Se detienen si la persona pide reducir el movimiento.
- **DIS-8** Todo funciona desde 360 px de ancho sin desplazar la página hacia el lado. Las tablas anchas se desplazan dentro de su panel.
- **DIS-9** La constancia y las bases se imprimen en negro sobre blanco, sin fondo.
- **DIS-15** Los correos llevan cabecera oscura con el logo y una línea del color de la etapa, y el cuerpo en blanco, porque muchos programas alteran los fondos oscuros. Se entienden sin imágenes.

## 6. Cómo armar una pantalla

1. `LayoutApp.astro`, que trae el fondo, la barra con el logo y los estilos.
2. Una `Portada` si es la entrada de una sección, o un `Titulo` si es una pantalla de trabajo.
3. El contenido en paneles `.panel`, con una sola acción principal por bloque.
4. El color de la etapa (`--t-*`) en lo que pertenezca a ella. Nunca un color suelto.
5. Estados completos: cargando, vacío, error, sin permiso y listo. El estado vacío dice qué hacer.
6. Revisión a 360 y 1200 px, con teclado y con movimiento reducido.

| Lo que viene | Qué usa de este diseño |
| --- | --- |
| [02 Capacitación](../02-capacitacion/SPEC.md) | Color naranja, escena del salón de clases, lista de sesiones como tarjetas de etapa |
| [03 Plan de acción](../03-plan-de-accion/SPEC.md) | Color lima, un paso por capítulo y medidor de avance del formulario |
| [04 Ejecución](../04-ejecucion/SPEC.md) | Color verde, avance de cada acción con medidores y fechas sobre el cronograma |
| [05 Consumos y ahorro](../05-consumos-y-ahorro/SPEC.md) | Color violeta; el gráfico con valores de energía lo ve solo el propio colegio y la organización (GEN-9) |
| [06 Ranking y premios](../06-ranking-y-premios/SPEC.md) | Podio y barras de `/ranking/`, solo en porcentaje |

## 7. Estado por sección

Revisado el 1 de enero de 2027. Se actualiza en el mismo cambio que lleva una sección al diseño.

| Sección | Estado | Qué falta |
| --- | --- | --- |
| `/app/`, panel del establecimiento | Aplicado | |
| `/admin/`, todas las pestañas | Aplicado | |
| `/firma/` y `/rules/` | Aplicado | |
| `/`, portada, y `/fullcolor/` | Aplicado | Año y textos fijos de 2026, que deben salir de la edición (ADM-6). Conservan el video de fondo y el logo animado |
| `/ranking/` | Aplicado | Leer el resultado publicado en la app, en la etapa 06 |
| `/records/`, histórico | Aplicado | Su contenido espera la revisión de resultados |
| `/plan/`, cómo hacer un plan | Aplicado | |
| `/rules/2026/`, bases 2026 | Aplicado | El texto no cambió |
| `404`, página no encontrada | Aplicado | |
| Correos de la app | Aplicado | Falta verlos en programas de correo reales, cuando haya SMTP |

Las páginas públicas usan `ContentPage.astro`, que suma a `LayoutApp` la barra de navegación, `src/styles/publico.css` y el reproductor de #ecRadio al final del contenido.

## 8. Criterios de aceptación

- Dado un colegio con la inscripción en curso, entonces solo esa etapa brilla.
- Dado un colegio admitido, entonces los colores del anillo, de las etapas y de la comparación coinciden.
- Dada la constancia, cuando se imprime, entonces no aparecen fondo ni colores oscuros.
- Dada una persona que usa teclado, entonces siempre ve dónde está el foco.
- Dada cualquier sección marcada como aplicada, entonces usa solo los colores, la fuente y los componentes de esta especificación.
- Dada una persona que pasa de la portada a su panel, entonces reconoce el mismo concurso: fondo, logo y colores coinciden.
