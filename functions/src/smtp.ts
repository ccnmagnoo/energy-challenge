import { applicationDefault } from 'firebase-admin/app'
import { createTransport } from 'nodemailer'
import type { Mensaje, Resultado } from './cola.ts'

interface Cuenta {
	usuario: string
	clave: string
}

/**
 * Cuenta de Gmail y su contraseña de aplicación, guardadas en Secret Manager por
 * scripts/configurar-correo.sh. Se lee al usarla, y no al publicar, para que la app funcione
 * también sin ella. Devuelve null si todavía no está configurada.
 */
export async function leerCuenta(): Promise<Cuenta | null> {
	if (process.env.FUNCTIONS_EMULATOR === 'true') return null
	const { access_token } = await applicationDefault().getAccessToken()
	const r = await fetch(
		`https://secretmanager.googleapis.com/v1/projects/${process.env.GCLOUD_PROJECT}/secrets/correo-smtp/versions/latest:access`,
		{ headers: { authorization: `Bearer ${access_token}` } }
	)
	// 403 también aparece cuando Secret Manager no está activado en el proyecto.
	if (r.status === 403 || r.status === 404) return null
	if (!r.ok) throw new Error(`Secret Manager respondió ${r.status}.`)
	const { payload } = (await r.json()) as { payload: { data: string } }
	const c = JSON.parse(Buffer.from(payload.data, 'base64').toString('utf8'))
	return c.usuario && c.clave ? { usuario: c.usuario, clave: c.clave } : null
}

/** Traduce los errores de Gmail. Nunca incluye la clave. */
export function interpretar(e: {
	code?: string
	responseCode?: number
	response?: string
}): Exclude<Resultado, { tipo: 'enviado' }> {
	if (e.code === 'EAUTH')
		return {
			tipo: 'espera',
			detalle:
				'Gmail rechazó la cuenta o la contraseña de aplicación. Hay que configurarla otra vez.'
		}
	if (/5\.4\.5|4\.7\.0|4\.7\.28|limit/i.test(e.response ?? '') || e.responseCode === 421)
		return { tipo: 'espera', detalle: 'Gmail alcanzó su límite de envíos. Se reintentará solo.' }
	if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(e.code ?? ''))
		return { tipo: 'espera', detalle: 'No se pudo conectar con Gmail. Se reintentará solo.' }
	return {
		tipo: 'error',
		detalle: `El correo no se pudo entregar (${e.responseCode ?? e.code ?? 'sin código'}).`
	}
}

export function remitente({ usuario, clave }: Cuenta) {
	const transporte = createTransport({
		host: 'smtp.gmail.com',
		port: 465,
		secure: true,
		auth: { user: usuario, pass: clave },
		connectionTimeout: 15_000,
		socketTimeout: 20_000
	})
	return async (m: Mensaje): Promise<Resultado> => {
		try {
			await transporte.sendMail({
				from: { name: '#EnergyChallenge', address: usuario },
				to: m.para,
				subject: m.asunto,
				text: m.texto,
				html: m.html,
				messageId: `<${m.id}@energychallenge-app.web.app>`
			})
			return { tipo: 'enviado' }
		} catch (e) {
			return interpretar(e as object)
		}
	}
}
