# 02 · Capacitación en gestión de la energía

Reemplaza: coordinación por correo · Entrega: E3

## 1. Propósito

Que cada equipo llegue al diseño de su plan sabiendo identificar consumos, priorizarlos y proponer medidas, aunque no haya podido asistir a la sesión en vivo.

## 2. Alcance

**Sesiones.** La organización crea sesiones con título, fecha, duración, modalidad (en línea o presencial), enlace o dirección, cupo y relator. El colegio se inscribe indicando cuántas personas asistirán y puede agregarla a su calendario (`.ics`).

**Biblioteca.** Material ordenado según los capítulos del plan:

| Módulo | Contenido |
| --- | --- |
| 1. Conceptos | Potencia, energía, kWh |
| 2. Lee tu boleta | Número de cliente, periodo de lectura frente a facturación, kWh |
| 3. Diagnóstico | Inventario de equipos, usos significativos, consumo vampiro |
| 4. Medidas | Iluminación, climatización, equipos, hábitos |
| 5. Tu plan | Cómo completar el editor de [03](../03-plan-de-accion/SPEC.md) |

Cada módulo admite texto, video, PDF y una autoevaluación corta opcional. Se parte del contenido de `/plan`. La guía pedagógica actual (`guia_pedadogica.pdf`) trata del kit fotovoltaico que reciben los ganadores, así que se ubica en premios y no reemplaza a los módulos 1 a 5.

## 3. Requisitos

| ID | Requisito |
| --- | --- |
| CAP-1 | La asistencia se registra por colegio con un código que se entrega en la sesión, o la marca la organización. |
| CAP-2 | El código vence 24 horas después del término. |
| CAP-3 | La grabación y el material se publican en la misma ficha de la sesión. |
| CAP-4 | El colegio marca módulos como completados. El avance se ve en su panel. |
| CAP-5 | La capacitación cuenta como realizada con una asistencia o con los cinco módulos completados. |
| CAP-6 | Si la edición la define como requisito (D5), el plan no se puede entregar sin cumplir CAP-5. Por defecto solo se recomienda. |
| CAP-7 | Al cambiar o cancelar una sesión, los inscritos reciben un aviso. |
| CAP-8 | El colegio puede descargar una constancia a nombre del establecimiento. |
| CAP-9 | Los módulos de la biblioteca son públicos, como información educativa. La sesión se necesita solo para registrar avance, inscribirse en sesiones y obtener la constancia. |

## 4. Criterios de aceptación

- Dada una sesión con cupo lleno, cuando otro colegio intenta inscribirse, entonces ve otras fechas y el material.
- Dado un código vencido, entonces no registra asistencia e indica cómo pedir la corrección.
- Dada una edición sin requisito, cuando un colegio sin capacitación entrega su plan, entonces se acepta.
- Dada una edición con requisito, en el mismo caso, entonces se rechaza con un enlace a los módulos pendientes.
