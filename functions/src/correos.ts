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
	/** Etapa a la que pertenece: define el color de la línea superior. */
	etapa?: keyof typeof TONOS
}

/** Los colores de etapa de specs/10-diseno/SPEC.md. */
const TONOS = {
	inscripcion: '#38c6ff',
	autorizacion: '#ff7bb8',
	general: '#9f2dfc'
}

const FUENTE = "font-family:'Trebuchet MS',Verdana,Arial,sans-serif"

/**
 * Cabecera oscura con el logo y cuerpo claro: muchos programas de correo alteran los fondos
 * oscuros. Usa tablas y estilos en línea, y se entiende aunque no carguen las imágenes.
 */
function plantilla(c: Correo, pie: string) {
	const parrafos = c.parrafos
		.map((p) => `<p style="margin:0 0 16px">${escapar(p).replace(/\n/g, '<br>')}</p>`)
		.join('')
	const boton = c.boton
		? `<p style="margin:24px 0 8px"><a href="${escapar(c.boton.url)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#7a1fd0;color:#ffffff;text-decoration:none;font-weight:700">${escapar(c.boton.texto)}</a></p>`
		: ''
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efeaf8"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="padding:18px 24px;background:#120c24;border-bottom:5px solid ${TONOS[c.etapa ?? 'general']};${FUENTE};font-size:20px;font-weight:700;color:#ffffff"><img src="${SITIO}/ec-logo.png" width="46" height="48" alt="" style="vertical-align:middle;margin-right:12px;border:0">#EnergyChallenge</td></tr>
<tr><td style="padding:28px 24px;${FUENTE};font-size:16px;line-height:1.55;color:#1b1330">${parrafos}${boton}</td></tr>
<tr><td style="padding:16px 24px;background:#f6f2fd;${FUENTE};font-size:13px;color:#5b4f75">${pie}</td></tr>
</table></td></tr></table>`
}

const DIA = 86_400_000

/** Da forma a un correo, en HTML y en texto simple. */
export function componer(c: Correo) {
	const pie = 'Concurso #EnergyChallenge, Seremi de Energía de la Región de Valparaíso'
	return {
		para: [c.para],
		asunto: c.asunto,
		html: plantilla(c, pie),
		texto: [...c.parrafos, ...(c.boton ? [`${c.boton.texto}: ${c.boton.url}`] : []), pie].join(
			'\n\n'
		)
	}
}

/**
 * Deja un correo en la cola `correos`; lo envía la función `enviarCorreos`.
 * La clave identifica el evento: si se repite, no se envía otra vez.
 */
export function encolar(tx: Transaction, clave: string, c: Correo) {
	const m = componer(c)
	tx.set(db.collection('correos').doc(clave), {
		to: m.para,
		message: { subject: m.asunto, text: m.texto, html: m.html },
		estado: 'pendiente',
		enviarDesde: Timestamp.now(),
		// Para una política de eliminación automática (TTL): algunos correos llevan enlaces personales.
		borrarEn: Timestamp.fromMillis(Date.now() + 30 * DIA)
	})
}
