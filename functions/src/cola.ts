import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'

export interface Mensaje {
	para: string[]
	asunto: string
	texto: string
	html: string
	/** Identifica el correo: si un envío se repite tras un corte, el destinatario puede reconocerlo. */
	id: string
}

/** `espera` es un problema de la cuenta (clave, límite diario): no cuenta como intento. */
export type Resultado = { tipo: 'enviado' } | { tipo: 'error' | 'espera'; detalle: string }

const MINUTO = 60_000
export const MAX_INTENTOS = 5
/** Un aviso muy atrasado confunde más de lo que ayuda. */
const VIGENCIA = 7 * 24 * 60 * MINUTO
const RESERVA = 15 * MINUTO

const despuesDe = (ahora: Date, ms: number) => Timestamp.fromMillis(ahora.getTime() + ms)

/**
 * Envía los correos pendientes de la cola `correos`. Un correo está pendiente mientras tenga
 * `enviarDesde`; al tomarlo, esa fecha se adelanta para que otra ejecución no lo repita.
 */
export async function procesarCola(
	db: Firestore,
	enviar: (m: Mensaje) => Promise<Resultado>,
	ahora = new Date(),
	maximo = 20
): Promise<number> {
	const pendientes = await db
		.collection('correos')
		.where('enviarDesde', '<=', Timestamp.fromDate(ahora))
		.orderBy('enviarDesde')
		.limit(maximo)
		.get()
	let enviados = 0
	for (const [i, { ref }] of pendientes.docs.entries()) {
		const datos = await db.runTransaction(async (tx) => {
			const s = await tx.get(ref)
			const d = s.data()
			if (!d?.enviarDesde || d.enviarDesde.toMillis() > ahora.getTime()) return null
			if (ahora.getTime() - s.createTime!.toMillis() > VIGENCIA) {
				tx.update(ref, {
					enviarDesde: FieldValue.delete(),
					estado: 'fallido',
					detalle: 'Venció antes de poder enviarse.'
				})
				return null
			}
			tx.update(ref, { enviarDesde: despuesDe(ahora, RESERVA) })
			return d
		})
		if (!datos) continue
		const { subject, text, html } = datos.message
		const r = await enviar({ id: ref.id, para: datos.to, asunto: subject, texto: text, html })
		if (r.tipo === 'enviado') {
			enviados++
			await ref.update({
				enviarDesde: FieldValue.delete(),
				estado: 'enviado',
				enviadoEn: FieldValue.serverTimestamp(),
				detalle: FieldValue.delete()
			})
			continue
		}
		if (r.tipo === 'espera') {
			// Afecta a toda la cuenta: se posterga la tanda para no insistir ante Gmail. Un correo que
			// otra ejecución haya tomado entretanto cambió, y la precondición lo deja como está.
			const enviarDesde = despuesDe(ahora, 30 * MINUTO)
			await ref.update({ enviarDesde, detalle: r.detalle })
			await Promise.all(
				pendientes.docs
					.slice(i + 1)
					.map((d) =>
						d.ref.update({ enviarDesde }, { lastUpdateTime: d.updateTime }).catch(() => undefined)
					)
			)
			break
		}
		const intentos = (datos.intentos ?? 0) + 1
		await ref.update(
			intentos >= MAX_INTENTOS
				? {
						enviarDesde: FieldValue.delete(),
						estado: 'fallido',
						intentos,
						detalle: r.detalle
					}
				: {
						enviarDesde: despuesDe(ahora, 5 ** intentos * MINUTO),
						intentos,
						detalle: r.detalle
					}
		)
	}
	return enviados
}
