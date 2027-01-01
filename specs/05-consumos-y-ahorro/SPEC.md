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
- **CON-4** La base puede cubrir más de 31 días y se prorratea.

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

## 4. Fórmula

**Días de lectura** = fecha de fin − fecha de inicio, en días civiles.

**Prorrateo** de una boleta base con más de 31 días:

```text
energía prorrateada = energía × 31 / días de lectura
```

El 31 corresponde a los días de agosto y es un parámetro de la edición. Las bases no mencionan prorratear la evaluada. El parámetro `prorrateo` admite `soloBase` (bases 2026, valor inicial) y `ambas` (recomendado para 2027, D2), ya que una boleta evaluada de 33 días perjudica hoy al colegio sin corrección.

**Ahorro**, sumando todos los suministros:

```text
ahorro [%] = 100 × (Σ base − Σ evaluada) / Σ base
```

No se promedian los porcentajes de cada medidor.

**Precisión.** Se calcula con fracciones de enteros (`BigInt`), sin redondeos intermedios ni punto flotante. Solo se redondea al mostrar.

## 5. Ejemplos obligatorios para las pruebas

| Caso | Base | Evaluada | Resultado |
| --- | --- | --- | --- |
| Simple | 2.000 kWh, 31 días | 1.500 kWh | 25 % |
| Base bimestral | 3.720 kWh, 60 días → 1.922 kWh | 1.500 kWh | 21,956… % |
| Dos medidores | 1.000 + 3.000 kWh | 900 + 2.100 kWh | 25 % (no 20 %) |
| Aumento | 2.000 kWh | 2.200 kWh | −10 %, no candidato |
| Sin cambio | 2.000 kWh | 2.000 kWh | 0 %, no candidato |
| Base en cero | 0 kWh | cualquiera | Error, sin cálculo |

## 6. Validación

Las alertas ayudan a revisar; **la decisión es de una persona**.

| Alerta | Condición |
| --- | --- |
| Periodo inusual | El inicio evaluado está fuera del rango 31 jul a 31 ago |
| Base fuera de agosto | La lectura base no incluye días de agosto del año elegido |
| Duración inusual | Evaluada de menos de 27 o más de 33 días |
| Periodos distintos | Días de base y evaluada difieren en más de 3 tras el prorrateo |
| Ahorro extremo | Mayor que 50 % o menor que −30 % |
| Boleta repetida | El mismo archivo o cliente y periodo aparece en otro colegio |
| Condición especial | Lectura estimada, paneles solares u obras declaradas |

Pantalla de revisión: boleta a la izquierda y datos a la derecha. La persona confirma cada valor, lo corrige con motivo o lo observa. Se conserva tanto lo declarado como lo validado, y **el cálculo usa lo validado**.

- **CON-5** Quien valida no puede pertenecer al colegio.
- **CON-6** Tras enviar, el colegio no puede editar salvo que reciba una observación.
- **CON-7** La organización fija un plazo para responder observaciones, que puede ser posterior al cierre.
- **CON-8** El colegio ve su cálculo paso a paso cuando queda validado, marcado como provisorio hasta la publicación.
- **CON-9** Cambiar un valor ya validado exige motivo y deja obsoleta toda corrida de ranking previa no publicada.

## 7. Criterios de aceptación

- Todos los ejemplos de la sección 5 y las filas de la sección 3 pasan como pruebas automáticas.
- Dada una lectura del 31 de julio al 31 de agosto, entonces cuenta 31 días y no genera alerta de periodo.
- Dada una lectura del 15 de agosto al 15 de septiembre, entonces cuenta 31 días pese al cambio de horario.
- Dado un colegio con dos suministros y tres boletas, entonces no puede enviar y ve cuál falta.
- Dado un valor corregido por la organización, entonces el colegio ve el valor original, el nuevo y el motivo.
