# 04 · Ejecución del plan

Reemplaza: no existe hoy · Entrega: E4

## 1. Propósito

Mantener activo al equipo durante la competencia y mostrar si va por buen camino. **Nada de esta etapa modifica el ranking**, que depende solo de las boletas.

## 2. Alcance

**Tablero de medidas.** Cada medida del plan aparece como `por iniciar`, `en marcha`, `con problemas` o `terminada`, con responsable y última actividad. El colegio declara su avance de 0 a 100 %, de 10 en 10, que alimenta el [cumplimiento](../09-cumplimiento-e-historial/SPEC.md).

**Bitácora.** Registro breve, pensado para un minuto desde el teléfono: fecha, medida, qué se hizo, resultado y foto opcional sin personas.

**Rondas.** Lista de verificación para los aurores, creada desde las medidas: luces apagadas en salas vacías, ventanas cerradas con climatización encendida, equipos desenchufados. Muestra el porcentaje de cumplimiento por ronda.

**Lecturas del medidor.** Un adulto puede registrar la lectura de cada suministro. La app calcula el consumo diario y proyecta el periodo.

**Mejoras.** Cambios a una medida, con motivo, conservando el plan original.

## 3. Proyección de ahorro

Con al menos dos lecturas separadas por 5 días o más:

```text
consumo diario      = (última lectura − primera lectura) / días entre ambas
proyección          = consumo diario × días del periodo del concurso
ahorro estimado [%] = (base − proyección) / base × 100
```

La base es la misma de [05](../05-consumos-y-ahorro/SPEC.md#4-línea-base-calculada), con su etiqueta si es calculada. Con varios suministros, solo se muestra el ahorro total si todos tienen lecturas suficientes. La cifra lleva siempre la etiqueta "estimación no oficial" y es visible solo para el propio colegio y la organización; tampoco la ve el mentor.

## 4. Requisitos

| ID | Requisito |
| --- | --- |
| EJE-1 | Solo se registran actividades con fecha entre `inicioCompetencia` y `finCompetencia`. Se pueden cargar hasta 7 días después de ocurridas. |
| EJE-2 | Una lectura menor que la anterior se rechaza, salvo que se marque cambio de medidor; en ese caso comienza una serie nueva. |
| EJE-3 | Las fotos se comprimen en el teléfono y se les quitan los metadatos de ubicación. |
| EJE-4 | Sin conexión, el registro queda pendiente en el dispositivo y se envía al reconectar. |
| EJE-5 | Si un colegio pasa 10 días sin actividad, recibe un solo recordatorio y su mentor lo ve en la lista. |
| EJE-6 | El colegio puede convertir un registro en una práctica compartida de [08](../08-comunicacion/SPEC.md), tras confirmar una vista previa. |
| EJE-7 | La falta de bitácora no descalifica. |
| EJE-8 | Las lecturas del medidor no aparecen en la bitácora ni en lo que ve el mentor. |

## 5. Criterios de aceptación

- Dadas lecturas de 10.000 y 10.600 kWh separadas por 10 días, periodo de 31 días y base de 2.400 kWh, entonces proyecta 1.860 kWh y 22,5 % de ahorro estimado.
- Dada una sola lectura, entonces no muestra proyección y explica qué falta.
- Dado un registro creado sin conexión, cuando vuelve la señal, entonces aparece una sola vez.
- Dado un colegio sin registros pero con boletas validadas, entonces participa normalmente en el ranking.
