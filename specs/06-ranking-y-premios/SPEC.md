# 06 · Ranking y premios

Reemplaza: edición manual de `ranking.toml` · Entrega: E5

## 1. Propósito

Ordenar a los colegios con consumos validados, asignar premios según las bases y publicar un resultado verificable.

## 2. Orden

| ID | Regla |
| --- | --- |
| RAN-1 | Entran las participaciones habilitadas con consumos `validado`. |
| RAN-2 | Se ordenan de mayor a menor ahorro, comparando fracciones exactas según [05](../05-consumos-y-ahorro/SPEC.md#4-fórmula). |
| RAN-3 | Solo un ahorro mayor que 0 puede recibir premio. |
| RAN-4 | Un empate exacto comparte puesto y el siguiente se salta (1, 2, 2, 4). La app bloquea la publicación hasta que la organización registre cómo se resuelve (D6). |
| RAN-5 | Se muestran dos decimales, o los necesarios para distinguir a dos colegios contiguos. |

RAN-5 responde a un caso real: en 2025 el tercer lugar obtuvo 14,205 % y el cuarto 14,201 %. La página actual muestra un decimal, por lo que ambos se verían como 14,2 %.

## 3. Premios

Cada edición define su lista. Ejemplo con las bases 2026:

| Premio | Criterio | Activo |
| --- | --- | --- |
| 1.er lugar | Puesto 1 | Siempre |
| 2.º lugar | Puesto 2 | Siempre |
| 3.er lugar | Puesto 3 | Siempre |
| 4.º lugar | Puesto 4 | Opcional |
| 5.º lugar | Puesto 5 | Opcional |
| Bono territorial | Mejor ahorro entre colegios de las comunas configuradas y con la distribuidora configurada, fuera del podio (1 a 3) | Opcional |

- **PRE-1** Cada premio tiene nombre, descripción, auspiciador opcional y condición. Se pueden agregar premios durante el concurso, como permiten las bases, pero no quitar ni reducir los publicados.
- **PRE-2** 4.º y 5.º lugar se activan o desactivan hasta `cierreConsumos`. Después quedan fijos, para que nadie decida premios conociendo los resultados.
- **PRE-3** Si no hay suficientes ahorros positivos, el premio queda desierto.
- **PRE-4** El bono exige ahorro positivo. En 2026 las comunas eran Petorca, Cabildo, La Ligua y Papudo, con boleta CGE.
- **PRE-5** El 1.er lugar queda marcado en el histórico y no podrá inscribirse en ediciones futuras.

## 4. Cálculo y publicación

1. La organización ejecuta una **corrida**. Guarda entradas, parámetros, versión del cálculo, resultado, autor y fecha. No se puede editar.
2. La pantalla lista lo que impide publicar: consumos sin resolver, empates o cambios posteriores a la corrida.
3. Otra persona de la organización la revisa y la aprueba.
4. El administrador ve una vista previa y publica.
5. Se actualizan `/ranking`, `/records` y el histórico, y se avisa a los colegios.

- **PUB-1** Nadie fuera de la organización ve puestos antes de publicar.
- **PUB-2** Corregir un resultado publicado crea una nueva publicación con nota visible. La anterior se conserva.
- **PUB-3** Por defecto se publica a todos los clasificados, también con ahorro negativo (D8). Los colegios que no completaron el reporte no aparecen.
- **PUB-4** La corrida se exporta a CSV y a un acta en PDF.

## 5. Premiación

Por cada premio se registra fecha, lugar, contacto, estado (`por coordinar`, `agendada`, `entregada`) y constancia de recepción. El 1.er lugar se premia en su establecimiento. Los ganadores acceden a la guía pedagógica del kit fotovoltaico.

## 6. Criterios de aceptación

- Dados 14,205 % y 14,201 %, entonces el primero queda antes y ambos valores se distinguen en pantalla.
- Dados dos ahorros positivos y tres lugares activos, entonces el tercero queda desierto.
- Dado el mejor colegio de Petorca con CGE en 2.º lugar, entonces el bono pasa al siguiente colegio que cumpla la condición.
- Dada una boleta modificada después de la corrida, entonces no se puede publicar sin recalcular.
- Dada la misma corrida ejecutada dos veces con iguales entradas, entonces el resultado es idéntico.
- Dada la publicación, cuando un visitante abre `/ranking`, entonces la ve sin que haya sido necesario desplegar el sitio.
