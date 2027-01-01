import {
	assertFails,
	assertSucceeds,
	type RulesTestEnvironment
} from '@firebase/rules-unit-testing'
import { collection, collectionGroup, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { contenidoInicial } from '../shared/dominio/edicion.ts'
import { db, entorno, getAuth, llamar, token } from './ayuda.ts'

const DIA = 86_400_000
const en = (dias: number) => new Date(Date.now() + dias * DIA).toISOString()
const ID = '2027_10'
const datos = {
	basica: true,
	media: false,
	distribuidora: 'Chilquinta',
	suministros: ['123'],
	aceptaBases: true,
	direccion: { nombre: 'Eva Rojas', cargo: 'Directora', correo: 'direccion@uno.cl' }
}

let env: RulesTestEnvironment
let ana: string, beto: string, org: string, admin: string
const uid = async (c: string) => (await getAuth().getUserByEmail(c)).uid
const parte = async (id = ID) => (await db.doc(`participaciones/${id}`).get()).data()
const correos = async (para: string) =>
	(await db.collection('correos').where('to', 'array-contains', para).get()).docs.map(
		(d: any) => d.data().message
	)
const codigoDe = async (para: string) => {
	const vigente = (await db.doc(`participaciones/${ID}/servidor/firma`).get()).data().hash
	const m = (await db.doc(`correos/firma_${vigente}`).get()).data()
	assert.deepEqual(m.to, [para])
	return /firma\/#([\w-]+)/.exec(m.message.text)![1]
}
const mover = (hitos: object) => db.doc('ediciones/2027').set({ hitos }, { merge: true })

before(async () => {
	env = await entorno()
	const c = contenidoInicial(2027)
	await db.doc('ediciones/2027').set({
		...c,
		premios: [],
		anio: 2027,
		estado: 'activa',
		basesVersion: 1,
		revision: 1,
		hitos: {
			...c.hitos,
			lanzamiento: en(-1),
			cierreInscripcion: en(10),
			cierreAutorizacion: en(20),
			cierrePlan: en(20),
			cierreConsumos: en(100)
		}
	})
	;[ana, beto, org, admin] = await Promise.all([
		token('ana@uno.cl'),
		token('beto@uno.cl'),
		token('org2@ec.cl', 'organizacion'),
		token('admin2@ec.cl', 'administrador')
	])
	for (const [c, nombre] of [
		['ana@uno.cl', 'Ana Soto'],
		['beto@uno.cl', 'Beto Paz']
	])
		await db.doc(`usuarios/${await uid(c)}`).set({ nombre, cargo: 'Docente', telefono: '' })
	await db.doc('historial/2025_30').set({ anio: 2025, rbd: 30, puesto: 1 })
})
after(() => env.cleanup())

test('directorio: vista previa, importación y corrección sin borrar', async () => {
	const lista = [
		{ rbd: 10, nombre: 'Escuela Uno', comuna: 'QUILPUE' },
		{ rbd: 20, nombre: 'Liceo Dos', comuna: 'Nogales' },
		{ rbd: 30, nombre: 'Escuela Ganadora', comuna: 'Nogales' }
	]
	assert.ok((await llamar('importarDirectorio', { lista, aplicar: true }, org)).error)
	assert.deepEqual((await llamar('importarDirectorio', { lista }, admin)).result, {
		altas: 3,
		cambios: 0,
		total: 3
	})
	assert.equal((await db.doc('directorio/actual').get()).exists, false)
	await llamar('importarDirectorio', { lista, aplicar: true }, admin)
	const r = await llamar(
		'importarDirectorio',
		{ lista: [{ ...lista[0], nombre: 'Escuela Uno Norte' }], aplicar: true },
		admin
	)
	assert.deepEqual(r.result, { altas: 0, cambios: 1, total: 3 })
	assert.ok(
		(
			await llamar(
				'importarDirectorio',
				{ lista: [{ rbd: 1, nombre: 'X', comuna: 'Santiago' }] },
				admin
			)
		).error
	)
})

test('dos docentes a la vez: una sola participación', async () => {
	assert.match((await llamar('crearParticipacion', { rbd: 30 }, ana)).error.message, /2025/)
	assert.equal((await llamar('crearParticipacion', { rbd: 99 }, ana)).error.status, 'NOT_FOUND')
	const r = await Promise.all([
		llamar('crearParticipacion', { rbd: 10 }, ana),
		llamar('crearParticipacion', { rbd: 10 }, beto)
	])
	assert.equal(r.filter((x) => x.result).length, 1)
	assert.equal(r.find((x) => x.error)!.error.status, 'ALREADY_EXISTS')
	if (r[1].result) {
		await llamar('descartarInscripcion', { id: ID }, beto)
		await llamar('crearParticipacion', { rbd: 10 }, ana)
	}
	assert.match(
		(await llamar('crearParticipacion', { rbd: 20 }, ana)).error.message,
		/Ya participas/
	)
})

test('guardar, enviar y permisos', async () => {
	assert.equal(
		(await llamar('guardarInscripcion', { id: ID, datos }, beto)).error.status,
		'PERMISSION_DENIED'
	)
	assert.equal((await llamar('enviarInscripcion', { id: ID }, ana)).error.details.length, 5)
	await llamar('guardarInscripcion', { id: ID, datos }, ana)
	assert.ok((await llamar('enviarInscripcion', { id: ID }, ana)).result)
	const p = await parte()
	assert.deepEqual([p.inscripcion, p.autorizacion], ['enviada', 'solicitada'])
	assert.ok((await llamar('guardarInscripcion', { id: ID, datos }, ana)).error)
	assert.equal((await correos('ana@uno.cl')).length, 1)
	// El código solo viaja por correo: no queda en documentos que lee el colegio.
	const codigo = await codigoDe('direccion@uno.cl')
	assert.equal(JSON.stringify(p).includes(codigo), false)
})

test('firma: reenvío invalida el enlace anterior; se firma una vez', async () => {
	const viejo = await codigoDe('direccion@uno.cl')
	assert.equal(
		(await llamar('solicitarAutorizacion', { id: ID }, ana)).error.status,
		'RESOURCE_EXHAUSTED'
	)
	const refFirma = db.doc(`participaciones/${ID}/servidor/firma`)
	await refFirma.update({ pedidaEn: en(-1) })
	assert.ok((await llamar('solicitarAutorizacion', { id: ID, correo: 'ana@uno.cl' }, ana)).error)
	assert.ok((await llamar('solicitarAutorizacion', { id: ID, correo: 'nueva@uno.cl' }, ana)).result)
	assert.equal((await llamar('verAutorizacion', { codigo: viejo })).error.status, 'NOT_FOUND')
	const codigo = await codigoDe('nueva@uno.cl')
	const v = (await llamar('verAutorizacion', { codigo })).result
	assert.equal(v.estado, 'pendiente')
	assert.match(v.texto, /Ana Soto/)
	assert.ok(
		(await llamar('firmarAutorizacion', { codigo, nombre: 'Eva', cargo: 'Directora' })).error
	)
	const firma = { codigo, nombre: 'Eva Rojas', cargo: 'Directora', acepta: true }
	const [a, b] = await Promise.all([
		llamar('firmarAutorizacion', firma),
		llamar('firmarAutorizacion', firma)
	])
	assert.equal(a.result.constancia.hash, b.result.constancia.hash)
	const otra = (await llamar('firmarAutorizacion', { ...firma, nombre: 'Otra persona' })).result
	assert.equal(otra.constancia.nombre, 'Eva Rojas')
	assert.equal((await parte()).autorizacion, 'firmada')
	assert.equal(
		(await llamar('verAutorizacion', { codigo: 'x'.repeat(43) })).error.status,
		'NOT_FOUND'
	)
})

test('revisión: observar, corregir fuera del plazo general y admitir', async () => {
	const resolver = async (x: object, t = org) =>
		llamar('resolverInscripcion', { id: ID, revision: (await parte()).revision, ...x }, t)
	assert.equal((await resolver({ decision: 'admitida' }, ana)).error.status, 'PERMISSION_DENIED')
	assert.deepEqual((await resolver({ decision: 'observada' })).error.details, ['motivo'])
	assert.ok((await resolver({ decision: 'observada', motivo: 'Falta un suministro' })).result)
	assert.equal((await resolver({ decision: 'admitida' })).error.status, 'ABORTED')
	await mover({ cierreInscripcion: en(-0.5) })
	assert.ok((await llamar('enviarInscripcion', { id: ID }, ana)).result)
	assert.equal((await parte()).autorizacion, 'firmada')
	assert.equal((await db.doc('ediciones/2027/cumplimiento/10').get()).exists, false)
	assert.ok((await resolver({ decision: 'admitida' })).result)
	const c = (await db.doc('ediciones/2027/cumplimiento/10').get()).data()
	assert.deepEqual(
		[c.componentes.inscripcion, c.componentes.autorizacion, c.componentes.plan],
		[100, 100, 0]
	)
	assert.match(
		(await llamar('crearParticipacion', { rbd: 20 }, beto)).error.message,
		/no está abierta/
	)
})

test('acceso de otra persona y prórroga', async () => {
	await mover({ cierreInscripcion: en(10) })
	assert.ok((await llamar('solicitarAcceso', { rbd: 10 }, beto)).result)
	const u = await uid('beto@uno.cl')
	assert.ok((await llamar('resolverAcceso', { id: ID, uid: u, aprobar: true }, beto)).error)
	assert.ok(
		(await llamar('resolverAcceso', { id: ID, uid: u, aprobar: true, comoResponsable: true }, ana))
			.error
	)
	assert.ok((await llamar('resolverAcceso', { id: ID, uid: u, aprobar: true }, ana)).result)
	assert.ok((await parte()).miembros.includes(u))
	assert.equal(
		(await llamar('enviarInscripcion', { id: ID }, beto)).error.status,
		'PERMISSION_DENIED'
	)

	const prorroga = { id: ID, hito: 'cierrePlan', hasta: en(25), motivo: 'Corte de internet' }
	assert.ok((await llamar('otorgarProrroga', { ...prorroga, hasta: en(1) }, org)).error)
	assert.ok((await llamar('otorgarProrroga', { ...prorroga, motivo: '' }, org)).error)
	assert.ok((await llamar('otorgarProrroga', prorroga, org)).result)
	assert.equal((await parte()).prorrogas.cierrePlan, prorroga.hasta)
})

test('recordatorios: uno por tramo aunque la tarea se repita', async () => {
	const { enviarRecordatorios } = await import('../functions/lib/index.js' as string)
	await db.doc(`participaciones/${ID}`).update({ autorizacion: 'solicitada' })
	const antes = (await correos('ana@uno.cl')).length
	assert.equal(await enviarRecordatorios(new Date(Date.now() + 15 * DIA)), 1)
	assert.equal(await enviarRecordatorios(new Date(Date.now() + 15 * DIA)), 0)
	assert.equal(await enviarRecordatorios(new Date(Date.now() + 18.5 * DIA)), 1)
	assert.equal((await correos('ana@uno.cl')).length, antes + 2)
})

test('reglas: cada colegio ve lo suyo y solo porcentajes de los demás', async () => {
	const como = (id: string, rol?: string) =>
		env.authenticatedContext(id, { email_verified: true, ...(rol ? { rol } : {}) }).firestore()
	const a = como(await uid('ana@uno.cl'))
	const ajeno = como('ajeno')
	const equipo = como('o', 'organizacion')
	const mentor = como('m', 'mentor')
	await env.withSecurityRulesDisabled(async (c) => {
		await setDoc(doc(c.firestore(), 'ediciones/2027/miembros/borrador'), {
			participacion: '2027_20',
			admitida: false
		})
		await setDoc(doc(c.firestore(), `participaciones/${ID}/solicitudes/z`), { uid: 'z' })
	})
	for (const ruta of [
		`participaciones/${ID}`,
		`participaciones/${ID}/privado/inscripcion`,
		`participaciones/${ID}/privado/autorizacion`
	]) {
		await assertSucceeds(getDoc(doc(a, ruta)))
		await assertSucceeds(getDoc(doc(equipo, ruta)))
		await assertFails(getDoc(doc(ajeno, ruta)))
		await assertFails(getDoc(doc(mentor, ruta)))
		await assertFails(setDoc(doc(a, ruta), { inscripcion: 'admitida' }, { merge: true }))
	}
	await assertSucceeds(getDocs(collection(a, 'ediciones/2027/cumplimiento')))
	await assertFails(getDocs(collection(ajeno, 'ediciones/2027/cumplimiento')))
	await assertFails(getDocs(collection(como('borrador'), 'ediciones/2027/cumplimiento')))
	await assertFails(getDocs(collection(a, 'participaciones')))
	await assertSucceeds(getDocs(collection(equipo, 'participaciones')))
	await assertSucceeds(getDocs(collection(a, `participaciones/${ID}/solicitudes`)))
	await assertSucceeds(getDocs(collectionGroup(equipo, 'solicitudes')))
	await assertFails(getDocs(collectionGroup(a, 'solicitudes')))
	for (const ruta of [
		`participaciones/${ID}/servidor/firma`,
		'correos/x',
		'firmas/x',
		'historial/2025_30'
	])
		for (const quien of [a, equipo, como('ad', 'administrador')])
			await assertFails(getDoc(doc(quien, ruta)))
})
