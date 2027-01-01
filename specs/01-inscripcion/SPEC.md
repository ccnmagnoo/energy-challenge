# 01 · Inscripción y autorización

Reemplaza: `ec-inscripcion` y `ec-autorizacion` · Entrega: E2

## 1. Propósito

Que un docente inscriba su colegio en pocos minutos, sepa de inmediato si puede participar y obtenga la autorización de dirección sin imprimir nada.

## 2. Flujo

1. El docente entra con su correo o Google.
2. Busca su establecimiento por RBD, nombre o comuna y lo selecciona.
3. La app revisa la admisibilidad y explica cualquier impedimento.
4. Completa los datos, guarda borrador y envía.
5. La app envía a dirección un enlace personal para firmar.
6. La organización admite, observa o rechaza la inscripción.

Si el colegio ya tiene una participación en la edición, el docente no crea otra: puede pedir acceso y el profesor guía u organización lo aprueba. La app no revela el correo del responsable actual.

## 3. Datos

| Campo | Regla |
| --- | --- |
| Establecimiento (RBD) | Obligatorio; del directorio cargado en [07](../07-administracion/SPEC.md) |
| Niveles impartidos | Básica, media o ambas; al menos uno |
| Matrícula aproximada y superficie en m² | Enteros positivos; opcionales; solo para análisis |
| Profesor guía: nombre, cargo, correo, teléfono | Obligatorios; el correo es el de la sesión |
| Dirección: nombre, cargo, correo | Obligatorios; correo distinto al del profesor guía |
| Distribuidora | Chilquinta, CGE u otra; obligatoria, se usa en el bono territorial |
| Suministros | Uno o más números de cliente; se pueden completar hasta el reporte de boletas |
| Paneles solares u obras relevantes | Sí o no, con detalle si es sí (D4) |
| Aceptación de bases | Obligatoria; guarda la versión aceptada |

## 4. Admisibilidad

| ID | Regla | Resultado |
| --- | --- | --- |
| INS-1 | Está en la Región de Valparaíso | Bloquea |
| INS-2 | Imparte educación básica o media | Bloquea |
| INS-3 | No obtuvo el 1.er lugar en una edición anterior | Bloquea y muestra el año |
| INS-4 | Está dentro del plazo o tiene prórroga | Bloquea |
| INS-5 | Participó antes e implementó un plan | Informa los años de energía base posibles según [05](../05-consumos-y-ahorro/SPEC.md#3-año-base-admisible) |

Antes de aceptar las bases, el formulario explica que, si la boleta base reúne dos o tres meses, se usará una **línea base calculada**, con un ejemplo breve.

Un docente que considera equivocado un bloqueo puede escribir a la organización desde la misma pantalla, con el caso ya identificado.

## 5. Autorización de dirección

- **AUT-1** El enlace es personal, de un solo uso y dura 14 días o hasta el plazo, lo que ocurra primero. Se guarda solo su hash.
- **AUT-2** La página muestra colegio, profesor guía, compromisos y texto completo. Se firma con nombre, cargo y una casilla de aceptación.
- **AUT-3** Se guardan fecha, hora, versión del texto, hash del documento y correo usado. Ambas partes pueden ver la constancia e imprimirla o guardarla como PDF.
- **AUT-4** El profesor guía puede reenviar o corregir el correo. Esto invalida el enlace anterior y queda en auditoría.
- **AUT-5** Dirección puede declinar. El profesor guía recibe el aviso.
- **AUT-6** La organización ve una alerta si el correo de dirección usa un dominio personal y puede confirmar por otra vía.

Jurídica debe confirmar que esta firma electrónica simple basta para el concurso.

La autorización tiene su propio plazo, posterior al de inscripción. Por eso la inscripción puede quedar `admitida` con la firma pendiente, pero el colegio no queda habilitado para competir hasta tenerla.

## 6. Estado de la construcción

Construido: inscripción, autorización, revisión, prórrogas, acceso de otras personas, recordatorios, retiro, descalificación y reincorporación. Una inscripción observada tiene al menos 5 días para corregirse, aunque venza el plazo general.

- **BAJ-1** El profesor guía puede retirar al colegio después de enviar la inscripción, con motivo opcional. Un borrador se descarta.
- **BAJ-2** La organización puede descalificar a un colegio admitido y reincorporar a uno retirado o descalificado. Ambas acciones exigen motivo y avisan por correo.
- **BAJ-3** Una baja no borra nada: el colegio sale de la comparación, deja de recibir recordatorios y no puede avanzar. Al reincorporarse recupera su estado.
- **BAJ-4** Nadie del equipo decide sobre un colegio del que es miembro.

Pendiente: INS-3 e INS-5 dependen del histórico: **mientras `historial` esté vacío, la app no bloquea a ganadores anteriores** y la organización debe revisarlo a mano.

## 7. Criterios de aceptación

- Dado un colegio que ganó el 1.er lugar en 2025, cuando un docente lo selecciona, entonces no puede enviar y ve el motivo.
- Dado un borrador guardado en el computador, cuando el docente entra desde el teléfono, entonces continúa donde quedó.
- Dados dos docentes que inscriben el mismo RBD a la vez, entonces se crea una sola participación.
- Dado un enlace ya firmado, cuando se abre de nuevo, entonces muestra la constancia y no permite firmar otra vez.
- Dado un envío un segundo después del plazo sin prórroga, entonces el servidor lo rechaza y el borrador se conserva.
- Dada una inscripción observada, cuando el docente corrige y reenvía, entonces vuelve a revisión con el historial visible.
