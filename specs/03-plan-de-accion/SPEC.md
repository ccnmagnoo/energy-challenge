# 03 · Plan de acción energético

Reemplaza: `ec-plan` y `ec-buenaspractica` · Entrega: E3

## 1. Propósito

Guiar al equipo por los tres capítulos del plan descritos en `/plan` y dejar las medidas listas para hacerles seguimiento durante la competencia.

Las bases usan "Plan de Buenas Prácticas" y "Plan de Acción Energético" para lo mismo. En la app se usa **Plan de acción**.

## 2. Capítulo 1: equipo escolar

Por cada rol se registra función, curso o estamento y cantidad de integrantes, **sin nombres de estudiantes**.

| Rol sugerido | Función |
| --- | --- |
| Coordinación 🧠 | Coordina al equipo; suele ser el profesor guía |
| Aurores 👁️ | Inspeccionan y evalúan la implementación |
| Promotores 📢 | Difunden y educan |
| Ejecutores 👷 | Aplican medidas específicas |

Se pueden crear otros roles. La portada actual pide al menos 8 integrantes, pero las bases no lo exigen: la app lo muestra como recomendación y no bloquea.

## 3. Capítulo 2: diagnóstico energético

Inventario de consumos, con una fila por tipo de equipo y lugar:

| Campo | Regla |
| --- | --- |
| Equipo | Lista sugerida o texto libre |
| Energético | Electricidad, gas, leña, diésel, otro |
| Ubicación | Texto |
| Cantidad | Entero mayor que 0 |
| Potencia en W | Opcional, solo electricidad; con valores de referencia editables |
| Horas por día y días al mes | 0 a 24 y 0 a 31 |
| Ineficiencia detectada | Uso innecesario, consumo vampiro, fuga térmica, equipo antiguo, otra |

Consumo mensual estimado: `cantidad × potencia × horas × días / 1000`, en kWh.

La app ordena los equipos eléctricos por consumo estimado y destaca los que acumulan el 80 % como **usos significativos**. Lo presenta como estimación. Las filas sin potencia aparecen aparte, como "sin estimar".

## 4. Capítulo 3: medidas

| Campo | Regla |
| --- | --- |
| Medida | Obligatoria; catálogo inicial desde `/plan` o propia |
| Consumo que ataca | Enlace a una o más filas del diagnóstico |
| Tipo | Hábito, operación, mantención, recambio, difusión |
| Responsable | Un rol del capítulo 1 |
| Inicio, término y frecuencia | Dentro del periodo de competencia |
| Cómo se verifica | Obligatorio, por ejemplo "ronda en cada recreo" |
| Ahorro esperado | Opcional, en kWh al mes |

La app suma los ahorros esperados y los compara con las metas orientativas de `/plan` (25, 30 y 35 %) solo si el colegio ya ingresó su energía base. El texto aclara que es una meta y no el resultado.

**Seguridad**: cualquier medida de mantención o recambio muestra el aviso de que los estudiantes no manipulan instalaciones ni equipos eléctricos.

## 5. Entrega y revisión

| ID | Requisito |
| --- | --- |
| PLA-1 | Para entregar se exige al menos un rol, un consumo eléctrico y una medida con responsable y verificación. |
| PLA-2 | La entrega congela una versión numerada con fecha y permite descargarla en PDF. |
| PLA-3 | Antes del plazo se puede entregar una nueva versión. La última entregada es la oficial. |
| PLA-4 | Las bases exigen entrega oportuna, no aprobación. Los comentarios de la organización o del mentor orientan y no bloquean. |
| PLA-5 | Después del plazo, los ajustes se registran como "mejoras" en [04](../04-ejecucion/SPEC.md), sin alterar la versión oficial. |
| PLA-6 | Solo el profesor guía entrega. Los colaboradores editan. |
| PLA-7 | Si otra persona guardó antes la misma sección, la app avisa y no la sobrescribe. |
| PLA-8 | El formulario plantilla se completa dentro de la app, con los tres capítulos, ejemplos y medidas sugeridas. La organización puede editar sus ayudas, catálogos y preguntas adicionales en cada edición. |
| PLA-9 | Se puede partir desde la plantilla o desde un plan de una edición anterior del mismo colegio. |
| PLA-10 | Potencias, horas de uso, kWh estimados y ahorro esperado son visibles solo para el colegio y la organización. El mentor ve equipos, ubicaciones, ineficiencias y medidas. |

## 6. Criterios de aceptación

- Dado un plan sin medidas, cuando se intenta entregar, entonces la app indica lo que falta y lleva a esa sección.
- Dados 100 tubos de 36 W, 8 horas por 20 días, entonces el consumo estimado es 576 kWh al mes.
- Dada una versión entregada, cuando se edita el borrador, entonces la versión oficial no cambia hasta volver a entregar.
- Dado un mentor asignado, entonces comenta el plan, pero no puede editarlo ni ver boletas o cifras de energía.
