import { randomUUID } from 'node:crypto'
import { Timestamp } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { db, exigir, falla, opciones } from './base.ts'
import { procesarCola } from './cola.ts'
import { componer } from './correos.ts'
import { leerCuenta, remitente } from './smtp.ts'

/** En São Paulo, como los recordatorios: Cloud Scheduler no está disponible en Santiago. */
export const enviarCorreos = onSchedule(
	{
		region: 'southamerica-east1',
		schedule: 'every 1 minutes',
		timeZone: 'America/Santiago',
		maxInstances: 1,
		timeoutSeconds: 300
	},
	async () => {
		// Sin pendientes no se consulta la cuenta.
		const hay = await db
			.collection('correos')
			.where('enviarDesde', '<=', Timestamp.now())
			.limit(1)
			.get()
		if (hay.empty) return
		const cuenta = await leerCuenta()
		if (!cuenta) return console.warn('Hay correos pendientes y el envío no está configurado.')
		await procesarCola(db, remitente(cuenta))
	}
)

const contar = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count

export const verCorreo = onCall(opciones, async (req) => {
	await exigir(req, 'administrador')
	const correos = db.collection('correos')
	const [cuenta, pendientes, fallidos, demorado] = await Promise.all([
		leerCuenta(),
		contar(correos.where('enviarDesde', '>', Timestamp.fromMillis(0))),
		contar(correos.where('estado', '==', 'fallido')),
		correos.orderBy('enviarDesde').limit(1).get()
	])
	return {
		cuenta: cuenta?.usuario ?? null,
		pendientes,
		fallidos,
		detalle: (demorado.docs[0]?.data().detalle as string | undefined) ?? null
	}
})

/** Envía un correo de prueba a quien lo pide, sin pasar por la cola, para ver el resultado. */
export const probarCorreo = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador')
	const cuenta = await leerCuenta()
	if (!cuenta) throw falla('El envío de correos todavía no está configurado.')
	const r = await remitente(cuenta)({
		id: `prueba_${randomUUID()}`,
		...componer({
			para: actor.correo,
			asunto: 'Prueba de correo de #EnergyChallenge',
			parrafos: ['Hola:', 'Si lees este mensaje, la app ya puede enviar correos.']
		})
	})
	if (r.tipo !== 'enviado') throw falla(r.detalle)
	return { para: actor.correo }
})
