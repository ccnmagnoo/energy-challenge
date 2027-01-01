import {
	assertFails,
	assertSucceeds,
	type RulesTestEnvironment
} from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { contenidoInicial } from '../shared/dominio/edicion.ts'
import { db, entorno, getAuth, llamar, token } from './ayuda.ts'

const en = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString()
const ID = '2027_10'
let env: RulesTestEnvironment
let ana: string, beto: string, org: string, admin: string, uidAna: string
const parte = async () => (await db.doc(`participaciones/${ID}`).get()).data()
const existe = async (ruta: string) => (await db.doc(ruta).get()).exists

before(async () => {
	env = await entorno()
	const c = contenidoInicial(2027)
	const hitos = {
		...c.hitos,
		lanzamiento: en(-1),
		cierreConsultas: en(5),
		cierreInscripcion: en(10),
		cierreAutorizacion: en(20)
	}
	await db.doc('ediciones/2027').set({
		...c,
		hitos,
		premios: [],
		anio: 2027,
		estado: 'activa',
		basesVersion: 1,
		revision: 1
	})
	;[ana, beto, org, admin] = await Promise.all([
		token('ana@uno.cl'),
		token('beto@uno.cl'),
		token('org2@ec.cl', 'organizacion'),
		token('admin2@ec.cl', 'administrador')
	])
	uidAna = (await getAuth().getUserByEmail('ana@uno.cl')).uid
	const uidBeto = (await getAuth().getUserByEmail('beto@uno.cl')).uid
	await db.doc(`usuarios/${uidAna}`).set({ nombre: 'Ana Soto', cargo: '', telefono: '' })
	await db.doc(`usuarios/${uidBeto}`).set({ nombre: 'Beto Paz', cargo: '', telefono: '' })
	await db
		.doc('directorio/actual')
		.set({ lista: [{ rbd: 10, nombre: 'Escuela Uno', comuna: 'Quilpué' }] })
	await llamar('crearParticipacion', { rbd: 10 }, ana)
	const datos = {
		basica: true,
		distribuidora: 'CGE',
		aceptaBases: true,
		direccion: { nombre: 'Eva', cargo: 'Directora', correo: 'd@uno.cl' }
	}
	await llamar('guardarInscripcion', { id: ID, datos }, ana)
	await db.doc('historial/2025_10').set({
		anio: 2025,
		rbd: 10,
		nombre: 'Escuela Uno',
		comuna: 'Quilpué',
		puesto: 3,
		premio: null,
		ahorro: 4.2,
		implemento: true
	})
	await db
		.doc('historial/2025_10/privado/detalle')
		.set({ cumplimiento: 80, baja: null, planEntregado: true })
})
after(() => env.cleanup())

test('consultas: las de bases se publican sin identificar a nadie', async () => {
	const pedir = (x: object, t = ana) => llamar('enviarConsulta', x, t)
	const { id } = (await pedir({ tipo: 'bases', texto: 'En Escuela Uno, ¿sirve una boleta doble?' }))
		.result
	const privada = (await pedir({ tipo: 'soporte', texto: 'No me llega el enlace' })).result.id
	const r = { id, revision: 0, tipo: 'bases', respuesta: 'Sí, se calcula una línea base.' }
	const pregunta = '¿Sirve una boleta doble?'
	assert.ok((await llamar('responderConsulta', { ...r, pregunta }, ana)).error)
	assert.deepEqual(
		(await llamar('responderConsulta', { ...r, pregunta: 'Escuela Uno: ¿sirve?' }, org)).error
			.details,
		['Escuela Uno']
	)
	assert.ok((await llamar('responderConsulta', { ...r, pregunta }, org)).result)
	assert.equal((await llamar('responderConsulta', { ...r, pregunta }, org)).error.status, 'ABORTED')
	const publica = (await db.doc(`ediciones/2027/respuestas/${id}`).get()).data()
	assert.deepEqual(Object.keys(publica).sort(), ['pregunta', 'publicadaEn', 'respuesta'])
	assert.ok((await llamar('responderConsulta', { ...r, revision: 1, tipo: 'soporte' }, org)).error)
	assert.ok((await llamar('responderConsulta', { ...r, id: privada, tipo: 'soporte' }, org)).result)
	assert.equal(await existe(`ediciones/2027/respuestas/${privada}`), false)
	assert.ok(await existe(`correos/consulta_${id}_1`))

	// Hasta 5 sin responder, también si llegan a la vez.
	const varias = await Promise.all(
		Array.from({ length: 7 }, (_, i) =>
			pedir({ tipo: 'soporte', texto: `Ayuda número ${i}` }, beto)
		)
	)
	assert.equal(varias.filter((x) => x.result).length, 5)

	await db.doc('ediciones/2027').set({ hitos: { cierreConsultas: en(-0.1) } }, { merge: true })
	assert.ok((await pedir({ tipo: 'bases', texto: 'Otra duda' })).error)
	assert.ok((await pedir({ tipo: 'soporte', texto: 'Otra duda' })).result)
})

test('consultas: quién las lee', async () => {
	const a = env.authenticatedContext(uidAna, { email_verified: true }).firestore()
	const otro = env.authenticatedContext('z', { email_verified: true }).firestore()
	const equipo = env
		.authenticatedContext('o', { email_verified: true, rol: 'organizacion' })
		.firestore()
	const publico = env.unauthenticatedContext().firestore()
	const mias = (f: typeof a) => query(collection(f, 'consultas'), where('uid', '==', uidAna))
	await assertSucceeds(getDocs(mias(a)))
	await assertFails(getDocs(mias(otro)))
	await assertFails(getDocs(collection(a, 'consultas')))
	await assertSucceeds(getDocs(collection(equipo, 'consultas')))
	await assertSucceeds(getDocs(collection(publico, 'ediciones/2027/respuestas')))
	await assertFails(getDoc(doc(a, 'historial/2025_10/privado/detalle')))
})

test('historial: el detalle privado aparece solo después de la admisión', async () => {
	assert.ok((await llamar('verHistorial', { id: ID }, beto)).error)
	const antes = (await llamar('verHistorial', { id: ID }, ana)).result
	assert.equal(antes.registros[0].puesto, 3)
	assert.equal(antes.registros[0].detalle, null)
	assert.deepEqual(antes.aniosBase, [2024, 2026])
	assert.equal(
		(await llamar('verHistorial', { id: ID }, org)).result.registros[0].detalle.cumplimiento,
		80
	)
	assert.ok((await llamar('cambiarBaja', { id: ID, accion: 'retirar' }, ana)).error)
	await llamar('enviarInscripcion', { id: ID }, ana)
	const { revision } = await parte()
	assert.ok(
		(await llamar('resolverInscripcion', { id: ID, revision, decision: 'admitida' }, org)).result
	)
	const despues = (await llamar('verHistorial', { id: ID }, ana)).result
	assert.equal(despues.registros[0].detalle.cumplimiento, 80)
})

test('baja: retiro, reincorporación y descalificación', async () => {
	const cambiar = async (accion: string, t: string, motivo = '') =>
		llamar('cambiarBaja', { id: ID, accion, motivo, revision: (await parte()).revision }, t)
	assert.ok((await cambiar('retirar', beto)).error)
	assert.ok((await cambiar('retirar', org)).error)
	assert.ok((await cambiar('descalificar', ana, 'x')).error)
	assert.ok((await cambiar('constructor', org, 'x')).error)
	assert.ok((await cambiar('retirar', ana)).result)
	assert.equal((await parte()).baja.tipo, 'retirada')
	assert.equal(await existe('ediciones/2027/cumplimiento/10'), false)
	assert.equal((await db.doc(`ediciones/2027/miembros/${uidAna}`).get()).data().admitida, false)
	assert.match((await llamar('solicitarAutorizacion', { id: ID }, ana)).error.message, /se retiró/)
	assert.ok((await llamar('solicitarAcceso', { rbd: 10 }, beto)).error)
	assert.ok((await cambiar('reincorporar', ana, 'x')).error)
	assert.deepEqual((await cambiar('reincorporar', org)).error.details, ['motivo'])
	assert.ok((await cambiar('reincorporar', org, 'Fue un error')).result)
	assert.ok(await existe('ediciones/2027/cumplimiento/10'))
	assert.ok((await cambiar('descalificar', org, 'Incumplió las bases')).result)
	assert.equal((await parte()).baja.motivo, 'Incumplió las bases')
	assert.ok((await cambiar('descalificar', org, 'Otra vez')).error)
})

test('al cerrar la edición, queda en el historial sin inventar resultados', async () => {
	assert.ok((await llamar('cambiarEstadoEdicion', { anio: 2027, estado: 'cerrada' }, admin)).result)
	const h = (await db.doc(`historial/${ID}`).get()).data()
	assert.deepEqual([h.puesto, h.ahorro, h.implemento], [null, null, null])
	const d = (await db.doc(`historial/${ID}/privado/detalle`).get()).data()
	assert.equal(d.baja, 'descalificada')
	assert.ok((await llamar('cambiarBaja', { id: ID, accion: 'retirar' }, ana)).error)
})
