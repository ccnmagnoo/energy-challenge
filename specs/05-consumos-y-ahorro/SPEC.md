# 05 · Consumos y cálculo del ahorro

Reemplaza: `ec-ahorros` y cálculo manual · Entrega: E5

Este documento define el cálculo oficial. Fuente: bases publicadas en `/rules/2026`. En los ejemplos, `Y` es el año de la edición.

## 1. Propósito

Recibir las boletas, validarlas y obtener un porcentaje de ahorro que se pueda explicar y repetir.

## 2. Boletas requeridas

Por cada suministro, el colegio sube una boleta **base** y una **evaluada**.

| Campo | Regla |
| --- | --- |
| Archivo | PDF o foto legible de la boleta completa |
| Número de cliente | Debe coincidir con el suministro |
| Distribuidora | Debe coincidir con la inscrita |
| Inicio y fin de lectura | Fechas civiles; fin posterior a inicio |
| Fecha de facturación | Referencia; no define el periodo |
| Consumo en kWh | Entero mayor que 0 en la base; mayor o igual que 0 en la evaluada |
| Lectura estimada por la distribuidora | Sí o no; genera alerta |

- **CON-1** El periodo corresponde a la **lectura** desde agosto hasta septiembre, no a la facturación. El formulario muestra dónde encontrar ambas fechas.
- **CON-2** Se acepta como inicio de agosto una lectura del 31 de julio.
- **CON-3** Todos los suministros declarados deben tener ambas boletas, con el mismo año base (D3).
- **CON-4** La boleta base puede reunir el consumo de 2 o 3 meses. En ese caso se usa una línea base calculada (sección 4).

## 3. Año base admisible

La base normal es `Y−1`. Un colegio que implementó un plan en ediciones anteriores puede, si lo prefiere, usar el año inmediatamente anterior o posterior a ese periodo de implementación.

```text
admisibles = { Y−1 }
por cada bloque continuo [a, b] de años con plan implementado, con b < Y:
    agregar a−1
    agregar b+1, solo si b+1 < Y
```

| Años con plan implementado | Años admisibles |
| --- | --- |
| Ninguno | Y−1 |
| Y−2 | Y−3, Y−1 |
| Y−1 | Y−2, Y−1 |
| Y−2 e Y−1 | Y−3, Y−1 |

Las alternativas coinciden con la tabla de las bases. `Y−1` se mantiene siempre porque el beneficio es opcional. La app muestra las opciones y el motivo, pero no recomienda una. Los años con plan implementado vienen del histórico y solo los corrige la organización.

## 4. Línea base calculada

Algunas boletas traen juntos los consumos de 2 o 3 meses. No dicen cuánto se consumió en el periodo del concurso, así que se calcula con el promedio diario:

```text
promedio diario  = energía de la boleta / días de lectura
línea base       = promedio diario × días del periodo del concurso
```

**Días de lectura** = fecha de fin − fecha de inicio, en días civiles. Los **días del periodo del concurso** son un parámetro de la edición: 31 en las bases 2026.

| Tipo | Cuándo | Qué se usa |
| --- | --- | --- |
| `directa` | La boleta base cubre hasta 31 días | Los kWh de la boleta, sin ajuste |
| `calculada` | La boleta base cubre más de 31 días | El resultado de la fórmula |

### Cómo se informa al postulante

- **LBC-1** Al ingresar las fechas, el formulario detecta el caso y muestra la etiqueta **"Línea base calculada"** junto al desarrollo completo: kWh totales, días, promedio diario y resultado.
- **LBC-2** El texto aclara que es una estimación basada en el promedio, y no el consumo medido de ese mes: "Tu boleta reúne 60 días. Calculamos tu línea base con el consumo promedio diario: 3.720 kWh ÷ 60 días × 31 días = 1.922 kWh".
- **LBC-3** Para enviar, el profesor guía confirma que leyó y entiende que su línea base es calculada. Se guardan la fecha y los valores mostrados.
- **LBC-4** La etiqueta acompaña al valor en el panel, el comprobante, la revisión, el detalle del cálculo y el acta interna. Nunca aparece solo el número.
- **LBC-5** Si la organización corrige días o kWh y cambia la línea base, o su tipo, el colegio recibe un aviso con el valor anterior y el nuevo.
- **LBC-6** Si el colegio tiene boletas mensuales del periodo, puede subir esa boleta en vez de la que reúne varios meses. El formulario lo sugiere.
- **LBC-7** Con varios suministros, cada uno tiene su tipo. Si al menos uno es calculado, el total se etiqueta como calculado.

Esto es independiente del [año base](#3-año-base-admisible): primero se elige un año cuyo consumo no haya sido afectado por un plan de ahorro, y luego se obtiene la línea base de ese año.

## 5. Fórmula del ahorro

La energía evaluada se toma tal como viene en la boleta, según las bases 2026. El parámetro `ajustePorDias` de la edición admite `soloBase` (valor inicial) y `ambas`, que aplica el mismo promedio diario a una boleta evaluada de más de 31 días (D2).

**Ahorro**, sumando todos los suministros:

```text
ahorro [%] = 100 × (Σ base − Σ evaluada) / Σ base
```

No se promedian los porcentajes de cada medidor.

**Precisión.** Se calcula con fracciones de enteros (`BigInt`), sin redondeos intermedios ni punto flotante. Solo se redondea al mostrar.

## 6. Ejemplos obligatorios para las pruebas

| Caso | Base | Evaluada | Resultado |
| --- | --- | --- | --- |
| Simple | 2.000 kWh, 31 días | 1.500 kWh | 25 % |
| Línea base calculada, 2 meses | 3.720 kWh, 60 días → 1.922 kWh | 1.500 kWh | 21,956… % |
| Línea base calculada, 3 meses | 5.520 kWh, 92 días → 1.860 kWh | 1.395 kWh | 25 % |
| Dos medidores | 1.000 + 3.000 kWh | 900 + 2.100 kWh | 25 % (no 20 %) |
| Aumento | 2.000 kWh | 2.200 kWh | −10 %, no candidato |
| Sin cambio | 2.000 kWh | 2.000 kWh | 0 %, no candidato |
| Base en cero | 0 kWh | cualquiera | Error, sin cálculo |

## 7. Validación

Las alertas ayudan a revisar; **la decisión es de una persona**.

| Alerta | Condición |
| --- | --- |
| Periodo inusual | El inicio evaluado está fuera del rango 31 jul a 31 ago |
| Base fuera de agosto | La lectura base no incluye días de agosto del año elegido |
| Duración inusual | Evaluada de menos de 27 o más de 33 días |
| Periodos distintos | Días de base y evaluada difieren en más de 3, salvo que la línea base sea calculada |
| Ahorro extremo | Mayor que 50 % o menor que −30 % |
| Boleta repetida | El mismo archivo o cliente y periodo aparece en otro colegio |
| Condición especial | Lectura estimada, paneles solares u obras declaradas |

Pantalla de revisión: boleta a la izquierda y datos a la derecha. La persona confirma cada valor, lo corrige con motivo o lo observa. Se conserva tanto lo declarado como lo validado, y **el cálculo usa lo validado**.

- **CON-5** Quien valida no puede pertenecer al colegio.
- **CON-6** Tras enviar, el colegio no puede editar salvo que reciba una observación.
- **CON-7** La organización fija un plazo para responder observaciones, que puede ser posterior al cierre.
- **CON-8** El colegio ve su cálculo paso a paso cuando queda validado, marcado como provisorio hasta la publicación.
- **CON-9** Cambiar un valor ya validado exige motivo y deja obsoleta toda corrida de ranking previa no publicada.
- **CON-10** Consumos, línea base y cálculo son visibles para el propio establecimiento y la organización. Otros colegios, mentores y público nunca los reciben.

## 8. Criterios de aceptación

- Todos los ejemplos de la sección 6 y las filas de la sección 3 pasan como pruebas automáticas.
- Dada una lectura del 31 de julio al 31 de agosto, entonces cuenta 31 días y no genera alerta de periodo.
- Dada una lectura del 15 de agosto al 15 de septiembre, entonces cuenta 31 días pese al cambio de horario.
- Dado un colegio con dos suministros y tres boletas, entonces no puede enviar y ve cuál falta.
- Dado un valor corregido por la organización, entonces el colegio ve el valor original, el nuevo y el motivo.
- Dada una boleta base de 60 días, cuando el docente ingresa las fechas, entonces ve la etiqueta, el desarrollo y el resultado antes de enviar.
- Dada una línea base calculada sin confirmar, entonces no se puede enviar.
- Dada una boleta base de 31 días, entonces la línea base es directa y no se pide confirmación.
