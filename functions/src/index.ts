import { getAuth } from 'firebase-admin/auth'
import { FieldValue, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import {
	auditar,
	db,
	exigir,
	exigirSesion,
	falla,
	invalido,
	leer,
	leerAnio,
	leerMotivo,
	opciones
} from './base.ts'
import {
	leerSecciones,
	SECCIONES_INICIALES,
	valoresDeBases,
	variablesDesconocidas
} from '../../shared/dominio/bases.ts'
import {
	contenidoInicial,
	copiarContenido,
	erroresDeOrden,
	erroresDePremios,
	ESTADOS,
	faltaParaActivar,
	leerContenido,
	premiosPublicos,
	puedePasar,
	revisarCambio,
	ROLES,
	type Contenido,
	type EdicionPublica,
	type EstadoEdicion,
	type Premio,
	type Rol
} from '../../shared/dominio/edicion.ts'

import { prepararHistorial } from './historial.ts'

export * from './inscripcion.ts'
export * from './consultas.ts'
export * from './envio.ts'
export { verHistorial } from './historial.ts'

const refs = (anio: number) => {
	const edicion = db.doc(`ediciones/${anio}`)
	return {
		edicion,
		premios: edicion.collection('reservado').doc('premios'),
		bases: edicion.collection('reservado').doc('bases')
	}
}

async function cargar(tx: Transaction, anio: number) {
	const r = refs(anio)
	const [e, p, b] = await tx.getAll(r.edicion, r.premios, r.bases)
	if (!e.exists) throw new HttpsError('not-found', `La edición ${anio} no existe.`)
	const edicion = e.data() as EdicionPublica
	const contenido: Contenido = {
		hitos: edicion.hitos,
		feriados: edicion.feriados,
		parametros: edicion.parametros,
		premios: (p.data()?.lista ?? []) as Premio[],
		auspiciadores: edicion.auspiciadores
	}
	return { ...r, datos: edicion, contenido, borrador: b.data() }
}

/** Normaliza el orden de claves, para comparar lo guardado con lo recibido. */
const normal = (c: Contenido) => leerContenido(JSON.parse(JSON.stringify(c)))

export const crearEdicion = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador')
	const anio = leerAnio(req.data?.anio)
	const origen = req.data?.copiarDe == null ? null : leerAnio(req.data.copiarDe)
	await db.runTransaction(async (tx) => {
		const r = refs(anio)
		if ((await tx.get(r.edicion)).exists)
			throw new HttpsError('already-exists', `La edición ${anio} ya existe.`)
		const previa = origen === null ? null : await cargar(tx, origen)
		const contenido = previa ? copiarContenido(previa.contenido, anio) : contenidoInicial(anio)
		const { premios, ...publico } = contenido
		tx.create(r.edicion, {
			anio,
			estado: 'preparacion',
			...publico,
			premios: premiosPublicos(premios),
			basesVersion: null,
			revision: 1
		} satisfies EdicionPublica)
		tx.create(r.premios, { lista: premios })
		tx.create(r.bases, {
			secciones: previa?.borrador?.secciones ?? SECCIONES_INICIALES,
			revision: 1
		})
		auditar(tx, actor, 'crearEdicion', `ediciones/${anio}`, { despues: { copiarDe: origen } })
	})
	return { anio }
})

export const guardarEdicion = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador')
	const anio = leerAnio(req.data?.anio)
	const nuevo = leer(() => leerContenido(req.data?.contenido))
	const motivo = leerMotivo(req.data?.motivo)
	return db.runTransaction(async (tx) => {
		const { edicion, premios, datos, contenido } = await cargar(tx, anio)
		if (datos.revision !== req.data?.revision)
			throw new HttpsError(
				'aborted',
				'Otra persona guardó cambios en esta edición. Recarga para verlos antes de guardar los tuyos.'
			)
		if (datos.estado === 'cerrada' || datos.estado === 'revocada')
			throw falla('Una edición cerrada o revocada no se puede modificar.')
		const antes = normal(contenido)
		if (datos.estado === 'activa') {
			const { errores, requiereMotivo } = revisarCambio(antes, nuevo, new Date())
			if (errores.length) throw falla('No se pudo guardar.', errores)
			if (requiereMotivo && !motivo) throw falla('Este cambio necesita un motivo.', ['motivo'])
		} else {
			const errores = [...erroresDeOrden(nuevo.hitos), ...erroresDePremios(nuevo.premios)]
			if (errores.length) throw falla('No se pudo guardar.', errores)
		}
		const { premios: lista, ...publico } = nuevo
		const revision = datos.revision + 1
		tx.update(edicion, { ...publico, premios: premiosPublicos(lista), revision })
		tx.set(premios, { lista })
		auditar(tx, actor, 'guardarEdicion', `ediciones/${anio}`, { antes, despues: nuevo, motivo })
		return { revision }
	})
})

export const cambiarEstadoEdicion = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador')
	const anio = leerAnio(req.data?.anio)
	const estado = req.data?.estado as EstadoEdicion
	if (!ESTADOS.includes(estado)) throw invalido('El estado no es válido.')
	const motivo = leerMotivo(req.data?.motivo)
	await db.runTransaction(async (tx) => {
		const { edicion, datos, contenido } = await cargar(tx, anio)
		if (!puedePasar(datos.estado, estado))
			throw falla(`Una edición en estado "${datos.estado}" no puede pasar a "${estado}".`)
		if (estado === 'activa') {
			const falta = faltaParaActivar(contenido, datos.basesVersion)
			if (falta.length) throw falla('La edición aún no se puede activar.', falta)
			const activas = await tx.get(
				db.collection('ediciones').where('estado', '==', 'activa').limit(1)
			)
			if (!activas.empty) throw falla(`La edición ${activas.docs[0].id} todavía está activa.`)
		}
		if (estado === 'revocada' && !motivo) throw falla('Revocar necesita un motivo.', ['motivo'])
		const anotar = estado === 'cerrada' ? await prepararHistorial(tx, anio) : null
		tx.update(edicion, {
			estado,
			revision: datos.revision + 1,
			...(estado === 'revocada' ? { motivoRevocacion: motivo } : {})
		})
		anotar?.()
		// Un documento fijo obliga a que dos activaciones simultáneas choquen entre sí.
		tx.set(db.doc('sistema/edicionActiva'), { anio: estado === 'activa' ? anio : null })
		auditar(tx, actor, 'cambiarEstadoEdicion', `ediciones/${anio}`, {
			antes: datos.estado,
			despues: estado,
			motivo
		})
	})
	return { estado }
})

export const guardarBases = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador')
	const anio = leerAnio(req.data?.anio)
	const secciones = leer(() => leerSecciones(req.data?.secciones))
	return db.runTransaction(async (tx) => {
		const { bases, borrador, datos } = await cargar(tx, anio)
		if (datos.estado === 'cerrada' || datos.estado === 'revocada')
			throw falla('Una edición cerrada o revocada no se puede modificar.')
		if (borrador?.revision !== req.data?.revision)
			throw new HttpsError('aborted', 'Otra persona editó las bases. Recarga para ver sus cambios.')
		const revision = borrador!.revision + 1
		tx.set(bases, { secciones, revision })
		auditar(tx, actor, 'guardarBases', `ediciones/${anio}`, { despues: { revision } })
		return { revision }
	})
})

export const publicarBases = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador')
	const anio = leerAnio(req.data?.anio)
	const resumen = leerMotivo(req.data?.resumen)
	return db.runTransaction(async (tx) => {
		const { edicion, borrador, datos } = await cargar(tx, anio)
		if (datos.estado === 'cerrada' || datos.estado === 'revocada')
			throw falla('Una edición cerrada o revocada no se puede modificar.')
		const inicio = datos.hitos.inicioCompetencia
		if (datos.estado === 'activa' && inicio && new Date().toISOString() >= inicio)
			throw falla('Las bases no se pueden modificar desde el inicio de la competencia.')
		if (borrador?.revision !== req.data?.revision)
			throw new HttpsError('aborted', 'El borrador cambió. Revísalo de nuevo antes de publicar.')
		const secciones = leer(() => leerSecciones(borrador?.secciones))
		const vacias = secciones.filter((s) => !s.titulo || !s.texto)
		if (!secciones.length || vacias.length) throw falla('Hay secciones sin título o sin texto.')
		const extranas = variablesDesconocidas(secciones)
		if (extranas.length)
			throw falla(`Estas variables no existen: ${extranas.map((v) => `{${v}}`).join(', ')}.`)
		const version = (datos.basesVersion ?? 0) + 1
		if (version > 1 && !resumen) throw falla('Resume qué cambió en esta versión.', ['resumen'])
		tx.create(edicion.collection('bases').doc(`v${version}`), {
			version,
			secciones,
			resumen: resumen || 'Primera publicación',
			valores: valoresDeBases(datos),
			publicadaEn: new Date().toISOString()
		})
		tx.update(edicion, { basesVersion: version, revision: datos.revision + 1 })
		auditar(tx, actor, 'publicarBases', `ediciones/${anio}`, {
			despues: { version },
			motivo: resumen
		})
		return { version }
	})
})

/**
 * Da el primer rol de administración a la cuenta definida en `ADMIN_INICIAL`, mientras no haya
 * nadie más con ese rol. Exige correo verificado, así que solo sirve a quien controla esa cuenta.
 */
export const activarAdministracion = onCall(opciones, async (req) => {
	const sesion = exigirSesion(req)
	const inicial = process.env.ADMIN_INICIAL?.trim().toLowerCase()
	if (!inicial || sesion.correo.toLowerCase() !== inicial)
		throw new HttpsError('permission-denied', 'No tienes permiso para esta acción.')
	await db.runTransaction(async (tx) => {
		const previas = await tx.get(
			db.collection('roles').where('rol', '==', 'administrador').limit(1)
		)
		// Si es la misma persona, se repite solo el permiso: un intento anterior quedó a medias.
		if (!previas.empty && previas.docs[0].id !== sesion.uid)
			throw new HttpsError('permission-denied', 'No tienes permiso para esta acción.')
		if (!previas.empty) return
		tx.create(db.doc(`roles/${sesion.uid}`), {
			correo: inicial,
			rol: 'administrador',
			asignadoPor: 'configuración inicial',
			en: FieldValue.serverTimestamp()
		})
		auditar(tx, sesion, 'primerAdministrador', `usuarios/${sesion.uid}`, {
			despues: 'administrador'
		})
	})
	const auth = getAuth()
	const { customClaims } = await auth.getUser(sesion.uid)
	await auth.setCustomUserClaims(sesion.uid, { ...customClaims, rol: 'administrador' })
	return { ok: true }
})

export const asignarRol = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador')
	const correo = typeof req.data?.correo === 'string' ? req.data.correo.trim().toLowerCase() : ''
	if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/.test(correo) || correo.length > 254)
		throw invalido('El correo no es válido.')
	const rol = (req.data?.rol ?? null) as Rol | null
	if (rol !== null && !ROLES.includes(rol)) throw invalido('El rol no es válido.')

	const auth = getAuth()
	const cuenta = await auth.getUserByEmail(correo).catch(async (e) => {
		if (e?.code !== 'auth/user-not-found') throw e
		if (rol === null) throw new HttpsError('not-found', 'No hay una cuenta con ese correo.')
		return auth.createUser({ email: correo })
	})
	// Así siempre queda al menos una persona con administración: quien hace el cambio.
	if (cuenta.uid === actor.uid) throw falla('No puedes cambiar tu propio rol.')

	const antes = (cuenta.customClaims?.rol as Rol | undefined) ?? null
	const { rol: _, ...otros } = cuenta.customClaims ?? {}
	await auth.setCustomUserClaims(cuenta.uid, rol ? { ...otros, rol } : otros)
	await auth.revokeRefreshTokens(cuenta.uid)
	await db.runTransaction(async (tx) => {
		const ref = db.doc(`roles/${cuenta.uid}`)
		if (rol)
			tx.set(ref, { correo, rol, asignadoPor: actor.correo, en: FieldValue.serverTimestamp() })
		else tx.delete(ref)
		auditar(tx, actor, 'asignarRol', `usuarios/${cuenta.uid}`, {
			antes: { correo, rol: antes },
			despues: { correo, rol }
		})
	})
	return { uid: cuenta.uid }
})
