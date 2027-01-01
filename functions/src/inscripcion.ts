import { createHash, randomBytes } from 'node:crypto'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { HITOS, type EdicionPublica } from '../../shared/dominio/edicion.ts'
import { formatoFecha } from '../../shared/dominio/fechas.ts'
import {
	bloqueoDeEnvio,
	bloqueoDeFirma,
	bloqueoPorBaja,
	calcularCumplimiento,
	comunaDeLaRegion,
	faltaParaEnviar,
	HITOS_DE_ENTREGA,
	inscripcionAbierta,
	inscripcionVacia,
	leerInscripcion,
	participa,
	plazoDe,
	recordatorios,
	sePuedeRetirar,
	textoAutorizacion,
	VERSION_AUTORIZACION,
	type DatosInscripcion,
	type Establecimiento,
	type HitoDeEntrega,
	type Participacion
} from '../../shared/dominio/participacion.ts'
import {
	auditar,
	db,
	exigir,
	exigirSesion,
	falla,
	invalido,
	leer,
	leerMotivo,
	opciones
} from './base.ts'
import { encolar, SITIO } from './correos.ts'

const DIA = 86_400_000
const hash = (t: string) => createHash('sha256').update(t).digest('hex')
const iso = () => new Date().toISOString()

function refDe(id: unknown) {
	if (typeof id !== 'string' || !/^\d{4}_\d{1,9}$/.test(id))
		throw invalido('La participación no es válida.')
	return db.doc(`participaciones/${id}`)
}

async function edicionActiva(tx: Transaction): Promise<EdicionPublica> {
	const s = await tx.get(db.collection('ediciones').where('estado', '==', 'activa').limit(1))
	if (s.empty) throw falla('No hay una edición activa.')
	return s.docs[0].data() as EdicionPublica
}

async function cargar(tx: Transaction, id: unknown) {
	const ref = refDe(id)
	const [p, d] = await tx.getAll(ref, ref.collection('privado').doc('inscripcion'))
	if (!p.exists) throw new HttpsError('not-found', 'No encontramos esta participación.')
	const participacion = p.data() as Participacion
	const e = await tx.get(db.doc(`ediciones/${participacion.anio}`))
	return {
		ref,
		p: participacion,
		e: e.data() as EdicionPublica,
		datos: (d.data()?.datos ?? inscripcionVacia()) as DatosInscripcion,
		docente: (d.data()?.docente ?? null) as { nombre: string; correo: string } | null
	}
}

function exigirMiembro(p: Participacion, uid: string, soloResponsable = false) {
	if (soloResponsable ? p.responsable !== uid : !p.miembros.includes(uid))
		throw new HttpsError('permission-denied', 'No tienes permiso sobre este establecimiento.')
}

function exigirVigente(p: Participacion) {
	const bloqueo = bloqueoPorBaja(p)
	if (bloqueo) throw falla(bloqueo)
}

const refMiembro = (anio: number, uid: string) => db.doc(`ediciones/${anio}/miembros/${uid}`)

/** Guarda la participación y mantiene al día el cumplimiento y los permisos que dependen de ella. */
function guardar(tx: Transaction, e: EdicionPublica, p: Participacion) {
	p.revision++
	tx.set(db.doc(`participaciones/${p.anio}_${p.rbd}`), p)
	const visible = participa(p)
	const cumplimiento = db.doc(`ediciones/${p.anio}/cumplimiento/${p.rbd}`)
	if (visible) tx.set(cumplimiento, calcularCumplimiento(p, e))
	else tx.delete(cumplimiento)
	for (const uid of p.miembros)
		tx.set(refMiembro(p.anio, uid), { participacion: `${p.anio}_${p.rbd}`, admitida: visible })
}

// ───────────── Directorio ─────────────

/** Agrega o corrige establecimientos. Nunca elimina los que ya están. */
export const importarDirectorio = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador')
	const filas = req.data?.lista
	if (!Array.isArray(filas) || !filas.length || filas.length > 5000)
		throw invalido('El directorio debe tener entre 1 y 5.000 establecimientos.')
	const nuevos = filas.map((f): Establecimiento => {
		const comuna = typeof f?.comuna === 'string' ? comunaDeLaRegion(f.comuna) : null
		const nombre = typeof f?.nombre === 'string' ? f.nombre.trim() : ''
		if (
			!Number.isInteger(f?.rbd) ||
			f.rbd < 1 ||
			f.rbd > 999_999_999 ||
			!comuna ||
			!nombre ||
			nombre.length > 160
		)
			throw invalido('Hay un establecimiento con datos no válidos.')
		return { rbd: f.rbd, nombre, comuna }
	})
	return db.runTransaction(async (tx) => {
		const ref = db.doc('directorio/actual')
		const previos = ((await tx.get(ref)).data()?.lista ?? []) as Establecimiento[]
		const mapa = new Map(previos.map((x) => [x.rbd, x]))
		let altas = 0
		let cambios = 0
		for (const n of nuevos) {
			const v = mapa.get(n.rbd)
			if (!v) altas++
			else if (v.nombre !== n.nombre || v.comuna !== n.comuna) cambios++
			mapa.set(n.rbd, n)
		}
		if (mapa.size > 6000) throw invalido('El directorio es demasiado grande.')
		if (req.data?.aplicar === true) {
			tx.set(ref, {
				lista: [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
			})
			auditar(tx, actor, 'importarDirectorio', 'directorio', { despues: { altas, cambios } })
		}
		return { altas, cambios, total: mapa.size }
	})
})

// ───────────── Inscripción ─────────────

export const crearParticipacion = onCall(opciones, async (req) => {
	const { uid, correo } = exigirSesion(req)
	const rbd = req.data?.rbd
	if (!Number.isInteger(rbd)) throw invalido('Elige un establecimiento.')
	return db.runTransaction(async (tx) => {
		const e = await edicionActiva(tx)
		const ref = db.doc(`participaciones/${e.anio}_${rbd}`)
		const [existente, miembro, directorio, ganados] = await Promise.all([
			tx.get(ref),
			tx.get(refMiembro(e.anio, uid)),
			tx.get(db.doc('directorio/actual')),
			tx.get(db.collection('historial').where('rbd', '==', rbd).where('puesto', '==', 1).limit(1))
		])
		if (miembro.exists) throw falla('Ya participas con otro establecimiento en esta edición.')
		if (existente.exists)
			throw new HttpsError('already-exists', 'Este establecimiento ya tiene una inscripción.')
		if (!inscripcionAbierta(e, new Date())) throw falla('La inscripción no está abierta.')
		const colegio = ((directorio.data()?.lista ?? []) as Establecimiento[]).find(
			(x) => x.rbd === rbd
		)
		if (!colegio)
			throw new HttpsError('not-found', 'No encontramos ese RBD en la Región de Valparaíso.')
		if (e.parametros.excluirGanadores && !ganados.empty)
			throw falla(
				`${colegio.nombre} ganó el 1.er lugar en ${ganados.docs[0].data().anio}. Según las bases, no puede volver a participar.`
			)
		const p: Participacion = {
			anio: e.anio,
			...colegio,
			responsable: uid,
			miembros: [uid],
			inscripcion: 'borrador',
			motivo: null,
			corregirHasta: null,
			autorizacion: 'pendiente',
			plan: 'borrador',
			consumos: 'borrador',
			prorrogas: {},
			entregas: {},
			baja: null,
			revision: 0
		}
		guardar(tx, e, p)
		tx.set(ref.collection('privado').doc('inscripcion'), {
			datos: inscripcionVacia(),
			docente: null
		})
		auditar(tx, { uid, correo }, 'crearParticipacion', ref.path, { despues: { rbd } })
		return { id: ref.id }
	})
})

const refInscripcion = (id: string) => db.doc(`participaciones/${id}/privado/inscripcion`)

export const guardarInscripcion = onCall(opciones, async (req) => {
	const { uid } = exigirSesion(req)
	const datos = leer(() => leerInscripcion(req.data?.datos))
	await db.runTransaction(async (tx) => {
		const { ref, p } = await cargar(tx, req.data?.id)
		exigirMiembro(p, uid)
		exigirVigente(p)
		if (p.inscripcion !== 'borrador' && p.inscripcion !== 'observada')
			throw falla('La inscripción ya fue enviada y no se puede editar.')
		tx.update(refInscripcion(ref.id), { datos })
	})
	return { ok: true }
})

export const descartarInscripcion = onCall(opciones, async (req) => {
	const { uid, correo } = exigirSesion(req)
	await db.runTransaction(async (tx) => {
		const { ref, p } = await cargar(tx, req.data?.id)
		exigirMiembro(p, uid, true)
		if (p.inscripcion !== 'borrador') throw falla('Solo se puede descartar un borrador.')
		const solicitudes = await tx.get(ref.collection('solicitudes'))
		solicitudes.forEach((s) => tx.delete(s.ref))
		for (const m of p.miembros) tx.delete(refMiembro(p.anio, m))
		tx.delete(refInscripcion(ref.id))
		tx.delete(ref)
		auditar(tx, { uid, correo }, 'descartarInscripcion', ref.path, {})
	})
	return { ok: true }
})

/** Emite un enlace nuevo de firma e invalida el anterior. Guarda solo el hash del código. */
function pedirFirma(
	tx: Transaction,
	e: EdicionPublica,
	p: Participacion,
	datos: DatosInscripcion,
	docente: { nombre: string },
	anterior: string | undefined
) {
	const codigo = randomBytes(32).toString('base64url')
	const id = `${p.anio}_${p.rbd}`
	const limite = plazoDe(e, p, 'cierreAutorizacion')
	const catorce = new Date(Date.now() + 14 * DIA).toISOString()
	const venceEn = limite < catorce ? limite : catorce
	if (anterior) tx.delete(db.doc(`firmas/${anterior}`))
	tx.set(db.doc(`firmas/${hash(codigo)}`), {
		participacion: id,
		correo: datos.direccion.correo,
		venceEn
	})
	tx.set(db.doc(`participaciones/${id}/servidor/firma`), { hash: hash(codigo), pedidaEn: iso() })
	encolar(tx, `firma_${hash(codigo)}`, {
		etapa: 'autorizacion',
		para: datos.direccion.correo,
		asunto: `Autoriza la participación de ${p.nombre} en #EnergyChallenge ${p.anio}`,
		parrafos: [
			`Hola, ${datos.direccion.nombre}:`,
			`${docente.nombre} inscribió a ${p.nombre} en el concurso escolar #EnergyChallenge ${p.anio}. Para competir, necesitamos la autorización de dirección.`,
			`El enlace es personal y vence el ${formatoFecha(new Date(venceEn))}.`
		],
		boton: { texto: 'Revisar y firmar', url: `${SITIO}/firma/#${codigo}` }
	})
	p.autorizacion = 'solicitada'
}

export const enviarInscripcion = onCall(opciones, async (req) => {
	const { uid, correo } = exigirSesion(req)
	await db.runTransaction(async (tx) => {
		const { ref, p, e, datos } = await cargar(tx, req.data?.id)
		exigirMiembro(p, uid, true)
		const [perfil, firma] = await tx.getAll(
			db.doc(`usuarios/${uid}`),
			ref.collection('servidor').doc('firma')
		)
		const ahora = new Date()
		const bloqueo = bloqueoDeEnvio(e, p, ahora)
		if (bloqueo) throw falla(bloqueo)
		const nombre = perfil.data()?.nombre as string | undefined
		if (!nombre) throw falla('Completa primero tus datos de contacto.')
		const falta = faltaParaEnviar(datos, correo)
		if (falta.length) throw falla('Faltan datos para enviar la inscripción.', falta)
		const docente = {
			nombre,
			correo,
			cargo: perfil.data()?.cargo ?? '',
			telefono: perfil.data()?.telefono ?? ''
		}
		const antes = p.inscripcion
		p.inscripcion = 'enviada'
		p.motivo = null
		p.corregirHasta = null
		p.entregas.cierreInscripcion ??= ahora.toISOString()
		tx.update(refInscripcion(ref.id), {
			docente,
			basesAceptadas: e.basesVersion,
			enviadaEn: ahora.toISOString()
		})
		if (!bloqueoDeFirma(e, p, ahora)) pedirFirma(tx, e, p, datos, docente, firma.data()?.hash)
		guardar(tx, e, p)
		encolar(tx, `inscripcion_${ref.id}_${p.revision}`, {
			etapa: 'inscripcion',
			para: correo,
			asunto: `Recibimos la inscripción de ${p.nombre}`,
			parrafos: [
				`Hola, ${nombre}:`,
				`Recibimos la inscripción de ${p.nombre} en #EnergyChallenge ${p.anio}. La organización la revisará y te avisaremos por correo.`,
				`También enviamos a ${datos.direccion.correo} el enlace para autorizar la participación.`
			],
			boton: { texto: 'Ver mi inscripción', url: `${SITIO}/app/` }
		})
		auditar(tx, { uid, correo }, 'enviarInscripcion', ref.path, { antes, despues: 'enviada' })
	})
	return { ok: true }
})

// ───────────── Autorización de dirección ─────────────

export const solicitarAutorizacion = onCall(opciones, async (req) => {
	const { uid, correo } = exigirSesion(req)
	const nuevo = typeof req.data?.correo === 'string' ? req.data.correo : null
	await db.runTransaction(async (tx) => {
		const { ref, p, e, datos, docente } = await cargar(tx, req.data?.id)
		exigirMiembro(p, uid, true)
		const firma = await tx.get(ref.collection('servidor').doc('firma'))
		const bloqueo = bloqueoDeFirma(e, p, new Date())
		if (bloqueo) throw falla(bloqueo)
		if (firma.exists && Date.now() - Date.parse(firma.data()!.pedidaEn) < 120_000)
			throw new HttpsError(
				'resource-exhausted',
				'Acabamos de enviar un enlace. Espera dos minutos para pedir otro.'
			)
		if (nuevo !== null) {
			datos.direccion.correo = leer(() =>
				leerInscripcion({ direccion: { correo: nuevo } })
			).direccion.correo
			const falta = faltaParaEnviar(datos, correo)
			if (falta.length) throw falla('No se pudo enviar el enlace.', falta)
			tx.update(refInscripcion(ref.id), { datos })
		}
		pedirFirma(tx, e, p, datos, docente!, firma.data()?.hash)
		guardar(tx, e, p)
		auditar(tx, { uid, correo }, 'solicitarAutorizacion', ref.path, {
			despues: datos.direccion.correo
		})
	})
	return { ok: true }
})

async function abrirFirma(tx: Transaction, codigo: unknown) {
	const noSirve = new HttpsError(
		'not-found',
		'Este enlace no es válido o fue reemplazado. Pide uno nuevo a quien inscribió el establecimiento.'
	)
	if (typeof codigo !== 'string' || !/^[\w-]{43}$/.test(codigo)) throw noSirve
	const ref = db.doc(`firmas/${hash(codigo)}`)
	const f = (await tx.get(ref)).data()
	if (!f) throw noSirve
	return { refFirma: ref, f, ...(await cargar(tx, f.participacion)) }
}

/** Pública: el código del enlace es la credencial. */
export const verAutorizacion = onCall(opciones, async (req) =>
	db.runTransaction(async (tx) => {
		const { f, p, e, datos, docente } = await abrirFirma(tx, req.data?.codigo)
		if (f.constancia) return { estado: 'firmada', constancia: f.constancia }
		if (p.autorizacion === 'declinada') return { estado: 'declinada', nombre: p.nombre }
		const bloqueo = bloqueoDeFirma(e, p, new Date())
		if (bloqueo) throw falla(bloqueo)
		if (iso() > f.venceEn)
			throw falla('Este enlace venció. Pide uno nuevo a quien inscribió el establecimiento.')
		return {
			estado: 'pendiente',
			nombre: p.nombre,
			direccion: { nombre: datos.direccion.nombre, cargo: datos.direccion.cargo },
			texto: textoAutorizacion({ ...p, docente: docente!.nombre }),
			venceEn: f.venceEn
		}
	})
)

export const firmarAutorizacion = onCall(opciones, async (req) => {
	const declina = req.data?.declina === true
	const limpio = (x: unknown) => (typeof x === 'string' && x.length <= 120 ? x.trim() : '')
	const nombre = limpio(req.data?.nombre)
	const cargo = limpio(req.data?.cargo)
	if (!declina && (!nombre || !cargo || req.data?.acepta !== true))
		throw invalido('Escribe tu nombre y cargo, y marca la casilla para firmar.')
	return db.runTransaction(async (tx) => {
		const { refFirma, f, ref, p, e, docente } = await abrirFirma(tx, req.data?.codigo)
		if (f.constancia) return { estado: 'firmada', constancia: f.constancia }
		const bloqueo = bloqueoDeFirma(e, p, new Date())
		if (bloqueo) throw falla(bloqueo)
		if (iso() > f.venceEn)
			throw falla('Este enlace venció. Pide uno nuevo a quien inscribió el establecimiento.')
		const actor = { uid: 'direccion', correo: f.correo as string }
		const aviso = (asunto: string, texto: string) =>
			encolar(tx, `firmada_${refFirma.id}`, {
				etapa: 'autorizacion',
				para: docente!.correo,
				asunto,
				parrafos: [`Hola, ${docente!.nombre}:`, texto],
				boton: { texto: 'Ver mi inscripción', url: `${SITIO}/app/` }
			})
		if (declina) {
			p.autorizacion = 'declinada'
			tx.delete(refFirma)
			guardar(tx, e, p)
			aviso(
				`Dirección no autorizó la participación de ${p.nombre}`,
				'Quien dirige el establecimiento indicó que no autoriza la participación. Conversen y, si cambia la decisión, puedes enviar un nuevo enlace.'
			)
			auditar(tx, actor, 'declinarAutorizacion', ref.path, {})
			return { estado: 'declinada', nombre: p.nombre }
		}
		const texto = textoAutorizacion({ ...p, docente: docente!.nombre })
		const firmadaEn = iso()
		const base = {
			establecimiento: p.nombre,
			rbd: p.rbd,
			anio: p.anio,
			texto,
			versionTexto: VERSION_AUTORIZACION,
			nombre,
			cargo,
			correo: f.correo as string,
			firmadaEn
		}
		const constancia = { ...base, hash: hash(JSON.stringify(base)) }
		p.autorizacion = 'firmada'
		p.entregas.cierreAutorizacion = firmadaEn
		tx.update(refFirma, { constancia })
		tx.set(ref.collection('privado').doc('autorizacion'), constancia)
		guardar(tx, e, p)
		aviso(
			`${p.nombre} ya tiene la autorización de dirección`,
			`${nombre}, ${cargo}, firmó la autorización. Puedes ver e imprimir la constancia en la app.`
		)
		auditar(tx, actor, 'firmarAutorizacion', ref.path, {
			despues: { nombre, cargo, hash: constancia.hash }
		})
		return { estado: 'firmada', constancia }
	})
})

// ───────────── Revisión de la organización ─────────────

export const resolverInscripcion = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador', 'organizacion')
	const decision = req.data?.decision
	if (!['admitida', 'observada', 'rechazada'].includes(decision))
		throw invalido('La decisión no es válida.')
	const motivo = leerMotivo(req.data?.motivo)
	if (decision !== 'admitida' && !motivo)
		throw falla('Escribe el motivo: el colegio lo recibirá.', ['motivo'])
	await db.runTransaction(async (tx) => {
		const { ref, p, e, docente } = await cargar(tx, req.data?.id)
		if (p.inscripcion !== 'enviada' || p.revision !== req.data?.revision)
			throw new HttpsError(
				'aborted',
				'Otra persona ya resolvió esta inscripción o cambió. Revisa su estado actual.'
			)
		exigirVigente(p)
		if (p.miembros.includes(actor.uid))
			throw falla('No puedes revisar la inscripción de tu propio establecimiento.')
		p.inscripcion = decision
		p.motivo = motivo || null
		// Da al menos 5 días para corregir, aunque el plazo general termine antes.
		p.corregirHasta = decision === 'observada' ? new Date(Date.now() + 5 * DIA).toISOString() : null
		guardar(tx, e, p)
		const textos = {
			admitida: ['fue admitida', 'Ya pueden prepararse para la capacitación y el plan de acción.'],
			observada: [
				'necesita una corrección',
				`Qué corregir: ${motivo}`,
				`Puedes corregirla y enviarla de nuevo al menos hasta el ${p.corregirHasta ? formatoFecha(new Date(p.corregirHasta)) : ''}.`
			],
			rechazada: ['no fue admitida', `Motivo: ${motivo}`]
		}[decision as 'admitida' | 'observada' | 'rechazada']
		encolar(tx, `revision_${ref.id}_${p.revision}`, {
			etapa: 'inscripcion',
			para: docente!.correo,
			asunto: `La inscripción de ${p.nombre} ${textos[0]}`,
			parrafos: [
				`Hola, ${docente!.nombre}:`,
				`La inscripción de ${p.nombre} ${textos[0]}.`,
				...textos.slice(1)
			],
			boton: { texto: 'Abrir la app', url: `${SITIO}/app/` }
		})
		auditar(tx, actor, 'resolverInscripcion', ref.path, {
			antes: 'enviada',
			despues: decision,
			motivo
		})
	})
	return { ok: true }
})

export const otorgarProrroga = onCall(opciones, async (req) => {
	const actor = await exigir(req, 'administrador', 'organizacion')
	const hito = req.data?.hito as HitoDeEntrega
	if (!HITOS_DE_ENTREGA.includes(hito)) throw invalido('El plazo no es válido.')
	const t = typeof req.data?.hasta === 'string' ? Date.parse(req.data.hasta) : NaN
	if (Number.isNaN(t)) throw invalido('La fecha no es válida.')
	const hasta = new Date(t).toISOString()
	const motivo = leerMotivo(req.data?.motivo)
	if (!motivo) throw falla('Escribe el motivo de la prórroga.', ['motivo'])
	await db.runTransaction(async (tx) => {
		const { ref, p, e, docente } = await cargar(tx, req.data?.id)
		if (e.estado !== 'activa') throw falla('Esta edición no está activa.')
		exigirVigente(p)
		const general = e.hitos[hito]!
		if (hasta <= general || hasta <= iso())
			throw falla('La nueva fecha debe ser futura y posterior al plazo general.')
		const antes = p.prorrogas[hito] ?? general
		p.prorrogas[hito] = hasta
		guardar(tx, e, p)
		const correo = docente?.correo ?? (await getAuth().getUser(p.responsable)).email
		if (correo)
			encolar(tx, `prorroga_${ref.id}_${p.revision}`, {
				para: correo,
				asunto: `Nuevo plazo para ${p.nombre}`,
				parrafos: [`${HITOS[hito]}: ahora tienen plazo hasta el ${formatoFecha(new Date(hasta))}.`],
				boton: { texto: 'Abrir la app', url: `${SITIO}/app/` }
			})
		auditar(tx, actor, 'otorgarProrroga', ref.path, {
			antes: { [hito]: antes },
			despues: { [hito]: hasta },
			motivo
		})
	})
	return { ok: true }
})

// ───────────── Retiro, descalificación y reincorporación ─────────────

const BAJAS = {
	retirar: {
		asunto: 'se retiró del concurso',
		texto: 'Registramos el retiro. Ya no aparece en la comparación ni recibirá recordatorios.'
	},
	descalificar: { asunto: 'fue descalificado', texto: 'La organización tomó esta decisión.' },
	reincorporar: {
		asunto: 'vuelve al concurso',
		texto: 'La organización reincorporó al establecimiento. Revisa sus plazos en la app.'
	}
} as const

/**
 * El colegio solo puede retirarse. Descalificar y reincorporar es decisión de la organización.
 * Nada se borra: las entregas quedan y una reincorporación las recupera.
 */
export const cambiarBaja = onCall(opciones, async (req) => {
	const accion = req.data?.accion as keyof typeof BAJAS
	if (!Object.hasOwn(BAJAS, String(accion))) throw invalido('La acción no es válida.')
	const sesion =
		accion === 'retirar' ? exigirSesion(req) : await exigir(req, 'administrador', 'organizacion')
	const motivo = leerMotivo(req.data?.motivo)
	if (accion !== 'retirar' && !motivo)
		throw falla('Escribe el motivo: el colegio lo recibirá.', ['motivo'])
	await db.runTransaction(async (tx) => {
		const { ref, p, e, docente } = await cargar(tx, req.data?.id)
		if (e.estado !== 'activa') throw falla('Esta edición no está activa.')
		const antes = p.baja
		if (accion === 'retirar') {
			exigirMiembro(p, sesion.uid, true)
			exigirVigente(p)
			if (!sePuedeRetirar(e, p)) throw falla('Esta inscripción no se puede retirar.')
		} else {
			if (p.revision !== req.data?.revision)
				throw new HttpsError('aborted', 'La participación cambió. Revisa su estado actual.')
			if (p.miembros.includes(sesion.uid))
				throw falla('No puedes decidir sobre tu propio establecimiento.')
			if (accion === 'reincorporar' ? !p.baja : !participa(p))
				throw falla('La participación no está en un estado que permita esta acción.')
		}
		p.baja =
			accion === 'reincorporar'
				? null
				: { tipo: accion === 'retirar' ? 'retirada' : 'descalificada', motivo, en: iso() }
		guardar(tx, e, p)
		const t = BAJAS[accion]
		encolar(tx, `baja_${ref.id}_${p.revision}`, {
			para: docente!.correo,
			asunto: `${p.nombre} ${t.asunto}`,
			parrafos: [
				`Hola, ${docente!.nombre}:`,
				`${p.nombre} ${t.asunto}. ${t.texto}`,
				...(motivo ? [`Motivo: ${motivo}`] : []),
				...(accion === 'reincorporar'
					? []
					: ['Si crees que es un error, escribe a la organización desde la app.'])
			],
			boton: { texto: 'Abrir la app', url: `${SITIO}/app/` }
		})
		auditar(tx, sesion, `${accion}Participacion`, ref.path, { antes, despues: p.baja, motivo })
	})
	return { ok: true }
})

// ───────────── Acceso de otras personas del colegio ─────────────

export const solicitarAcceso = onCall(opciones, async (req) => {
	const { uid, correo } = exigirSesion(req)
	await db.runTransaction(async (tx) => {
		const e = await edicionActiva(tx)
		const { ref, p } = await cargar(tx, `${e.anio}_${req.data?.rbd}`)
		exigirVigente(p)
		const [miembro, perfil] = await tx.getAll(refMiembro(e.anio, uid), db.doc(`usuarios/${uid}`))
		if (miembro.exists) throw falla('Ya participas con un establecimiento en esta edición.')
		const nombre = perfil.data()?.nombre
		if (!nombre) throw falla('Completa primero tus datos de contacto.')
		tx.set(ref.collection('solicitudes').doc(uid), {
			uid,
			nombre,
			correo,
			anio: p.anio,
			participacion: ref.id,
			establecimiento: p.nombre,
			en: FieldValue.serverTimestamp()
		})
		auditar(tx, { uid, correo }, 'solicitarAcceso', ref.path, {})
	})
	return { ok: true }
})

export const resolverAcceso = onCall(opciones, async (req) => {
	const sesion = exigirSesion(req)
	const uid = req.data?.uid
	if (typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid))
		throw invalido('La solicitud no es válida.')
	const aprobar = req.data?.aprobar === true
	const comoResponsable = req.data?.comoResponsable === true
	const rol = ((await getAuth().getUser(sesion.uid)).customClaims?.rol ?? '') as string
	const equipo = ['administrador', 'organizacion'].includes(rol)
	await db.runTransaction(async (tx) => {
		const { ref, p, e } = await cargar(tx, req.data?.id)
		if (!equipo) exigirMiembro(p, sesion.uid, true)
		if (comoResponsable && !equipo)
			throw new HttpsError(
				'permission-denied',
				'Solo la organización puede cambiar al responsable.'
			)
		const refSolicitud = ref.collection('solicitudes').doc(uid)
		const [s, otra] = await tx.getAll(refSolicitud, refMiembro(p.anio, uid))
		if (!s.exists) throw new HttpsError('not-found', 'Esta solicitud ya fue resuelta.')
		if (aprobar && otra.exists) throw falla('Esta persona ya participa con otro establecimiento.')
		tx.delete(refSolicitud)
		if (aprobar) {
			p.miembros = [...new Set([...p.miembros, uid])]
			if (comoResponsable) p.responsable = uid
			guardar(tx, e, p)
		}
		encolar(tx, `acceso_${ref.id}_${uid}_${Date.now()}`, {
			para: s.data()!.correo,
			asunto: aprobar ? `Ya tienes acceso a ${p.nombre}` : `Tu solicitud de acceso a ${p.nombre}`,
			parrafos: [
				aprobar
					? 'Aprobaron tu solicitud. Ya puedes entrar a la app.'
					: 'Tu solicitud no fue aprobada. Si crees que es un error, escribe a la organización.'
			],
			...(aprobar ? { boton: { texto: 'Abrir la app', url: `${SITIO}/app/` } } : {})
		})
		auditar(tx, sesion, 'resolverAcceso', ref.path, { despues: { uid, aprobar, comoResponsable } })
	})
	return { ok: true }
})

// ───────────── Recordatorios ─────────────

export async function enviarRecordatorios(ahora = new Date()): Promise<number> {
	const s = await db.collection('ediciones').where('estado', '==', 'activa').limit(1).get()
	if (s.empty) return 0
	const e = s.docs[0].data() as EdicionPublica
	const todas = await db.collection('participaciones').where('anio', '==', e.anio).get()
	let enviados = 0
	for (const d of todas.docs)
		for (const r of recordatorios(e, d.data() as Participacion, ahora)) {
			// El plazo es parte de la clave: si cambia, corresponde avisar de nuevo.
			const clave = `recordatorio_${d.id}_${r.hito}_${r.plazo.replace(/\W/g, '')}_${r.tramo}`
			const correo = (await getAuth().getUser((d.data() as Participacion).responsable)).email
			if (!correo) continue
			enviados += await db.runTransaction(async (tx) => {
				if ((await tx.get(db.doc(`correos/${clave}`))).exists) return 0
				encolar(tx, clave, {
					para: correo,
					asunto: `Plazo por vencer: ${HITOS[r.hito]}`,
					parrafos: [
						`${d.data().nombre} todavía tiene pendiente: ${r.hito === 'cierreInscripcion' ? 'enviar la inscripción' : 'la firma de dirección'}.`,
						`El plazo termina el ${formatoFecha(new Date(r.plazo))}.`
					],
					boton: { texto: 'Abrir la app', url: `${SITIO}/app/` }
				})
				return 1
			})
		}
	return enviados
}

// Cloud Scheduler no existe en Santiago. Solo esta tarea corre en São Paulo; los datos siguen allá.
export const recordatoriosDePlazos = onSchedule(
	{ region: 'southamerica-east1', schedule: 'every 1 hours', timeZone: 'America/Santiago' },
	async () => void (await enviarRecordatorios())
)
