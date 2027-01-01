import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import {
	consultasAbiertas,
	datosQueIdentifican,
	leerTextoConsulta,
	type Consulta,
	type RespuestaPublicada,
	type TipoConsulta
} from '../../shared/dominio/consultas.ts'
import type { EdicionPublica } from '../../shared/dominio/edicion.ts'
import { auditar, db, exigir, exigirSesion, falla, invalido, leer, opciones } from './base.ts'
import { encolar, SITIO } from './correos.ts'

const MAXIMO_ABIERTAS = 5

function leerTipo(x: unknown): TipoConsulta {
	if (x !== 'bases' && x !== 'soporte') throw invalido('El tipo de consulta no es válido.')
	return x
}

export const enviarConsulta = onCall(opciones, async (req) => {
	const { uid, correo } = exigirSesion(req)
	const tipo = leerTipo(req.data?.tipo)
	const texto = leer(() => leerTextoConsulta(req.data?.texto, 'tu consulta'))
	return db.runTransaction(async (tx) => {
		const activas = await tx.get(
			db.collection('ediciones').where('estado', '==', 'activa').limit(1)
		)
		if (activas.empty) throw falla('No hay una edición activa.')
		const e = activas.docs[0].data() as EdicionPublica
		const [perfil, miembro] = await tx.getAll(
			db.doc(`usuarios/${uid}`),
			db.doc(`ediciones/${e.anio}/miembros/${uid}`)
		)
		const mias = await tx.get(
			db.collection('consultas').where('uid', '==', uid).where('respuesta', '==', null)
		)
		const participacion = (miembro.data()?.participacion ?? null) as string | null
		const p = participacion ? await tx.get(db.doc(`participaciones/${participacion}`)) : null
		const ahora = new Date()
		if (tipo === 'bases' && !consultasAbiertas(e, ahora))
			throw falla('El plazo para consultar sobre las bases ya terminó. Puedes pedir ayuda.')
		if (mias.size >= MAXIMO_ABIERTAS)
			throw new HttpsError(
				'resource-exhausted',
				`Tienes ${MAXIMO_ABIERTAS} consultas sin responder. Espera una respuesta para enviar otra.`
			)
		const nombre = perfil.data()?.nombre as string | undefined
		if (!nombre) throw falla('Completa primero tus datos de contacto.')
		const consulta: Consulta = {
			anio: e.anio,
			uid,
			correo,
			nombre,
			participacion,
			establecimiento: p?.data()?.nombre ?? null,
			tipo,
			texto,
			creadaEn: ahora.toISOString(),
			respuesta: null,
			respondidaEn: null,
			revision: 0
		}
		const ref = db.collection('consultas').doc()
		tx.create(ref, consulta)
		// Serializa los envíos de una persona, para que el máximo se respete.
		tx.set(db.doc(`sistema/consultas_${uid}`), { en: FieldValue.serverTimestamp() })
		return { id: ref.id }
	})
})

/** Responde o corrige una respuesta. Las de bases se publican siempre, sin identificar a nadie. */
export const responderConsulta = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador', 'organizacion')
	const id = req.data?.id
	if (typeof id !== 'string' || !/^\w{1,40}$/.test(id)) throw invalido('La consulta no es válida.')
	const tipo = leerTipo(req.data?.tipo)
	const respuesta = leer(() => leerTextoConsulta(req.data?.respuesta, 'la respuesta'))
	const pregunta =
		tipo === 'bases'
			? leer(() => leerTextoConsulta(req.data?.pregunta, 'la pregunta que se publicará'))
			: ''
	await db.runTransaction(async (tx) => {
		const ref = db.doc(`consultas/${id}`)
		const c = (await tx.get(ref)).data() as Consulta | undefined
		if (!c) throw new HttpsError('not-found', 'No encontramos esta consulta.')
		if (c.revision !== req.data?.revision)
			throw new HttpsError('aborted', 'Otra persona ya respondió esta consulta. Revisa su texto.')
		if (c.respuesta !== null && c.tipo === 'bases' && tipo === 'soporte')
			throw falla('Esta respuesta ya es pública. Puedes corregirla, pero no volverla privada.')
		const ahora = new Date().toISOString()
		if (tipo === 'bases') {
			const datos = datosQueIdentifican(`${pregunta} ${respuesta}`, c)
			if (datos.length)
				throw falla('Quita los datos que identifican a quien preguntó antes de publicar.', datos)
			const publica: RespuestaPublicada = { pregunta, respuesta, publicadaEn: ahora }
			tx.set(db.doc(`ediciones/${c.anio}/respuestas/${id}`), publica)
		}
		const revision = c.revision + 1
		tx.update(ref, { tipo, respuesta, respondidaEn: ahora, revision })
		encolar(tx, `consulta_${id}_${revision}`, {
			para: c.correo,
			asunto:
				c.respuesta === null ? 'Respondimos tu consulta' : 'Corregimos la respuesta a tu consulta',
			parrafos: [`Hola, ${c.nombre}:`, `Preguntaste: ${c.texto}`, `Respuesta: ${respuesta}`],
			boton: { texto: 'Ver en la app', url: `${SITIO}/app/` }
		})
		auditar(tx, actor, 'responderConsulta', ref.path, {
			antes: c.respuesta,
			despues: { tipo, respuesta }
		})
	})
	return { ok: true }
})
