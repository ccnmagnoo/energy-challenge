# 06 · Ranking y premios

Reemplaza: edición manual de `ranking.toml` · Entrega: E5

## 1. Propósito

Ordenar a los colegios con consumos validados, asignar premios según las bases y publicar un resultado verificable.

## 2. Orden

| ID | Regla |
| --- | --- |
| RAN-1 | Entran las participaciones habilitadas con consumos `validado`. |
| RAN-2 | Se ordenan de mayor a menor ahorro, comparando fracciones exactas según [05](../05-consumos-y-ahorro/SPEC.md#5-fórmula-del-ahorro). |
| RAN-3 | Solo un ahorro mayor que 0 puede recibir premio. |
| RAN-4 | Un empate exacto comparte puesto y el siguiente se salta (1, 2, 2, 4). La app bloquea la publicación hasta que la organización registre cómo se resuelve (D6). |
| RAN-5 | Se muestran dos decimales, o los necesarios para distinguir a dos colegios contiguos. |

RAN-5 responde a un caso real: en 2025 el tercer lugar obtuvo 14,205 % y el cuarto 14,201 %. La página actual muestra un decimal, por lo que ambos se verían como 14,2 %.

## 3. Premios

La cantidad de premios depende de los auspiciadores y recursos de cada año. Solo el 1.er lugar es fijo.

| Premio | Criterio | Condición |
| --- | --- | --- |
| 1.er lugar | Puesto 1 | Fijo, obligatorio en toda edición |
| 2.º lugar | Puesto 2 | Opcional; se define antes de abrir la inscripción |
| 3.er lugar | Puesto 3 | Opcional; se define antes de abrir la inscripción |
| 4.º lugar | Puesto 4 | Opcional; se puede agregar durante el concurso |
| 5.º lugar | Puesto 5 | Opcional; se puede agregar durante el concurso |
| Bono territorial | Mejor ahorro entre las comunas y la distribuidora configuradas, sin premio de 1.º a 3.er lugar | Opcional |

Cada premio tiene nombre, descripción, auspiciador opcional y un estado:

| Estado | Qué ve el público |
| --- | --- |
| `borrador` | Nada |
| `por confirmar` | El lugar, con el texto "Por confirmar: depende de auspiciadores" |
| `sorpresa` | El lugar, con el texto "Premio sorpresa". El contenido ya está definido, pero solo lo ve la organización |
| `confirmado` | El premio completo y su auspiciador |

- **PRE-1** Una edición se puede lanzar solo con el 1.er lugar. La web muestra únicamente los premios visibles, sin espacios vacíos.
- **PRE-2** Se pueden agregar o mejorar premios durante el concurso, también un 2.º o 3.er lugar que no estaba al inicio. Los lugares se activan en orden: no hay 4.º sin 3.º.
- **PRE-3** Un premio `confirmado` o `sorpresa` ya anunciado no se puede quitar ni reducir. Uno `por confirmar` sí se puede retirar, con aviso a los colegios.
- **PRE-4** La lista de premios se cierra en `cierreConsumos`. Lo que siga `por confirmar` en ese momento debe confirmarse o retirarse antes de la primera corrida. Así nadie decide premios conociendo los resultados.
- **PRE-5** Un premio `sorpresa` se puede revelar cuando la organización quiera, incluso en la premiación.
- **PRE-6** Anunciar, confirmar o revelar un premio actualiza la web y ofrece enviar un anuncio a los colegios.
- **PRE-7** Si no hay suficientes ahorros positivos, el premio queda desierto.
- **PRE-8** El bono exige ahorro positivo. En 2026 las comunas eran Petorca, Cabildo, La Ligua y Papudo, con boleta CGE.
- **PRE-9** El 1.er lugar queda marcado en el histórico y no podrá inscribirse en ediciones futuras, salvo que las bases de esa edición digan otra cosa.

## 4. Cálculo y publicación

1. La organización ejecuta una **corrida**. Guarda entradas, parámetros, versión del cálculo, resultado, autor y fecha. No se puede editar.
2. La pantalla lista lo que impide publicar: consumos sin resolver, empates o cambios posteriores a la corrida.
3. Otra persona de la organización la revisa y la aprueba.
4. El administrador ve una vista previa y publica.
5. Se actualizan `/ranking`, `/records` y el histórico, y se avisa a los colegios.

- **PUB-1** Nadie fuera de la organización ve puestos antes de publicar.
- **PUB-2** Corregir un resultado publicado crea una nueva publicación con nota visible. La anterior se conserva.
- **PUB-3** Por defecto se publica a todos los clasificados, también con ahorro negativo (D8). Los colegios que no completaron el reporte no aparecen.
- **PUB-4** La corrida se exporta a CSV y a un acta interna en PDF, con las energías usadas. El acta pública muestra solo porcentajes.
- **PUB-5** El ranking muestra puesto, establecimiento, comuna, porcentaje de ahorro y premio. No muestra kWh, línea base ni si esta fue calculada.
- **PUB-6** Cada colegio, con su sesión, ve además sus propios kWh y el desarrollo de su porcentaje.

## 5. Premiación

Por cada premio se registra fecha, lugar, contacto, estado (`por coordinar`, `agendada`, `entregada`) y constancia de recepción. El 1.er lugar se premia en su establecimiento. Los ganadores acceden a la guía pedagógica del kit fotovoltaico.

## 6. Criterios de aceptación

- Dados 14,205 % y 14,201 %, entonces el primero queda antes y ambos valores se distinguen en pantalla.
- Dados dos ahorros positivos y tres lugares activos, entonces el tercero queda desierto.
- Dado el mejor colegio de Petorca con CGE en 2.º lugar, entonces el bono pasa al siguiente colegio que cumpla la condición.
- Dada una boleta modificada después de la corrida, entonces no se puede publicar sin recalcular.
- Dada la misma corrida ejecutada dos veces con iguales entradas, entonces el resultado es idéntico.
- Dada la publicación, cuando un visitante abre `/ranking`, entonces la ve sin que haya sido necesario desplegar el sitio.
- Dada una edición solo con 1.er lugar, entonces se puede activar y la web no muestra otros lugares.
- Dado un 4.º lugar `sorpresa`, cuando un colegio abre los premios, entonces sabe que existe, pero no puede ver su contenido ni consultando los datos directamente.
- Dado un 5.º lugar todavía `por confirmar`, entonces la primera corrida no se ejecuta hasta confirmarlo o retirarlo.
- Dado el ranking publicado, entonces ni la página ni sus datos contienen valores en kWh.
