import { Timestamp, type Transaction } from 'firebase-admin/firestore'
import { db } from './base.ts'

export const SITIO = (process.env.SITIO_URL ?? 'https://energychallenge-app.web.app').replace(
	/\/$/,
	''
)

const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export interface Correo {
	para: string
	asunto: string
	parrafos: string[]
	boton?: { texto: string; url: string }
}

const DIA = 86_400_000

/**
 * Deja un correo en la cola `correos`, con el formato de la extensión "Trigger Email" de Firebase.
 * La clave identifica el evento: si se repite, no se envía otra vez.
 */
export function encolar(tx: Transaction, clave: string, c: Correo) {
	const pie = 'Concurso #EnergyChallenge, Seremi de Energía de la Región de Valparaíso'
	const html = [
		...c.parrafos.map((p) => `<p>${escapar(p)}</p>`),
		...(c.boton
			? [
					`<p><a href="${escapar(c.boton.url)}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#7a1fd0;color:#fff;text-decoration:none;font-weight:600">${escapar(c.boton.texto)}</a></p>`
				]
			: []),
		`<p style="color:#665673;font-size:13px">${pie}</p>`
	].join('\n')
	const text = [...c.parrafos, ...(c.boton ? [`${c.boton.texto}: ${c.boton.url}`] : []), pie].join(
		'\n\n'
	)
	tx.set(db.collection('correos').doc(clave), {
		to: [c.para],
		message: { subject: c.asunto, text, html },
		// Para una política de eliminación automática (TTL): algunos correos llevan enlaces personales.
		borrarEn: Timestamp.fromMillis(Date.now() + 30 * DIA)
	})
}
