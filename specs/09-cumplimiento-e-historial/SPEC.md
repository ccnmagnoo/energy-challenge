# 09 · Cumplimiento e historial

Reemplaza: no existe hoy · Entregas: E2 (historial y primeros componentes), E3 a E5 (resto de los componentes)

## 1. Propósito

Que cada colegio vea cómo avanza frente a los demás en **cumplir el concurso**, y conserve la memoria de sus participaciones anteriores. El cumplimiento mide gestión; el [ranking](../06-ranking-y-premios/SPEC.md) mide ahorro. Son independientes y nunca se combinan.

## 2. Porcentaje de cumplimiento

Promedio simple de seis componentes, cada uno de 0 a 100:

| Componente | Cómo se obtiene |
| --- | --- |
| Inscripción | 50 al enviarla, 100 al ser admitida |
| Autorización de dirección | 50 al solicitar la firma, 100 al estar firmada |
| Plan de acción | 100 al entregarlo; antes, 25 por capítulo completo (hasta 75) |
| Fechas clave | Entregas hechas a tiempo ÷ 4: inscripción, autorización, plan y consumos |
| Avance del plan | Promedio del avance de las medidas del plan oficial |
| Reporte de resultados | 50 al enviar las boletas, 100 al quedar validadas |

- **CUM-1** El avance de una medida es 0 si está por iniciar y 100 si terminó. Si está en marcha o con problemas, es el valor que declara el colegio, de 10 en 10 ([04](../04-ejecucion/SPEC.md)).
- **CUM-2** Una etapa observada conserva 50 mientras se corrige.
- **CUM-3** Una entrega dentro de una prórroga cuenta como hecha a tiempo.
- **CUM-4** Se calcula en el servidor cuando cambia un componente. Se guarda sin redondear y se muestra como entero.
- **CUM-5** El porcentaje no otorga premios, no desempata el ranking y no habilita ni descalifica.

## 3. Comparación entre colegios

Tabla visible para los colegios de la edición, sus mentores y la organización. No es pública.

| Se muestra | No se muestra |
| --- | --- |
| Nombre, comuna, porcentaje total y de cada componente | Consumos, líneas base, lecturas, boletas y ahorros |
| Fechas clave: inscripción, firma, entrega del plan, inicio de la ejecución y envío del reporte | Contenido de cada entrega |
| Posición del colegio propio, destacada, y promedio de participantes | Observaciones, prórrogas y motivos |

- **CUM-6** Aparecen los colegios con inscripción admitida. Los retirados o descalificados salen de la tabla.
- **CUM-7** Con igual porcentaje se ordena por nombre.
- **CUM-8** El título es "Cumplimiento de etapas", con la nota "No indica ahorro de energía ni posición en el ranking".
- **CUM-9** El componente Reporte de resultados revela solo si el reporte está enviado o validado, nunca su contenido.
- **CUM-10** El inicio de la ejecución es la fecha en que la primera medida pasa a `en marcha`. Es informativo y no suma en Fechas clave.

## 4. Historial del establecimiento

Página del colegio con todas sus ediciones, unidas por RBD, aunque haya cambiado el profesor guía.

| Dato por edición | Colegio propio | Otros colegios y público |
| --- | --- | --- |
| Año, puesto y premio | Sí | Sí |
| Ahorro en porcentaje, si fue publicado | Sí | Sí |
| Implementó un plan | Sí | Sí, como en `/records` |
| Cumplimiento de etapas | Sí | No |
| Plan entregado | Sí | No |
| Línea base y consumo evaluado | Sí | No |

- **HIS-1** Cada edición cerrada en la app se agrega sola, con sus colegios admitidos, incluidos los retirados o descalificados. El puesto y el ahorro quedan "sin registro" hasta que los escriba la publicación del ranking (E5).
- **HIS-2** Las ediciones migradas (2022 a 2026) muestran solo los datos disponibles y dicen "sin registro" en el resto.
- **HIS-3** Un plan anterior se puede copiar como punto de partida del nuevo.
- **HIS-4** El historial explica sus consecuencias: años base admisibles y, si corresponde, por qué el colegio no puede volver a concursar.
- **HIS-5** Un nuevo profesor guía accede al historial privado solo después de que la organización admite su inscripción.
- **HIS-6** El colegio puede pedir la corrección de un dato. La resuelve la organización.
- **HIS-7** La conservación de los consumos históricos sigue el plazo D11; después quedan los datos públicos.

En E2 está construida la tabla con los datos disponibles y los años base. HIS-3, los consumos y el plan anterior llegan con E3 y E5. Para HIS-6 se usa una consulta privada.

## 5. Criterios de aceptación

- Dados componentes 100, 100, 100, 75, 50 y 0, entonces el cumplimiento es 70,83… % y se muestra 71 %.
- Dado un colegio que consulta la comparación, entonces ni la pantalla ni los datos recibidos por el navegador contienen energía o ahorro de otros.
- Dado un colegio con 100 % de cumplimiento y ahorro negativo, entonces su posición en el ranking no cambia.
- Dado un colegio que participó en 2022 y 2025, entonces ve ambas ediciones en orden y los años base admisibles.
- Dado un docente con inscripción todavía en revisión, entonces ve el historial público del colegio, pero no sus consumos.
