import {
	assertFails,
	assertSucceeds,
	initializeTestEnvironment,
	type RulesTestEnvironment
} from '@firebase/rules-unit-testing'
import {
	collection,
	doc,
	getDoc,
	getDocs,
	query,
	serverTimestamp,
	setDoc,
	where
} from 'firebase/firestore'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'

const PROYECTO = process.env.GCLOUD_PROJECT ?? 'demo-ec'
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')

initializeApp({ projectId: PROYECTO })
const db = getFirestore()
let env: RulesTestEnvironment

async function token(correo: string, rol?: string, emailVerified = true): Promise<string> {
	const auth = getAuth()
	const u = await auth
		.getUserByEmail(correo)
		.catch(() => auth.createUser({ email: correo, emailVerified }))
	if (rol) await auth.setCustomUserClaims(u.uid, { rol })
	const r = await fetch(
		`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=x`,
		{
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ token: await auth.createCustomToken(u.uid), returnSecureToken: true })
		}
	)
	return (await r.json()).idToken
}

async function llamar(nombre: string, data: unknown, idToken?: string) {
	const r = await fetch(`http://127.0.0.1:5001/${PROYECTO}/southamerica-west1/${nombre}`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			...(idToken ? { authorization: `Bearer ${idToken}` } : {})
		},
		body: JSON.stringify({ data })
	})
	return r.json()
}

const contenido = async (anio: number) => {
	const e = (await db.doc(`ediciones/${anio}`).get()).data()
	const p = (await db.doc(`ediciones/${anio}/reservado/premios`).get()).data()
	return {
		revision: e.revision,
		contenido: {
			hitos: e.hitos,
			feriados: e.feriados,
			parametros: e.parametros,
			premios: p.lista,
			auspiciadores: e.auspiciadores
		}
	}
}
const auditorias = async () => (await db.collection('auditoria').count().get()).data().count

before(async () => {
	const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':')
	env = await initializeTestEnvironment({
		projectId: PROYECTO,
		firestore: { host, port: Number(port), rules: readFileSync('firestore.rules', 'utf8') }
	})
	await env.clearFirestore()
})
after(() => env.cleanup())

test('recorrido de una edición: crear, configurar, publicar y activar', async () => {
	const admin = await token('admin@ec.cl', 'administrador')

	assert.equal((await llamar('crearEdicion', { anio: 2027 })).error.status, 'UNAUTHENTICATED')
	assert.equal(
		(await llamar('crearEdicion', { anio: 2027 }, await token('sin@ec.cl', 'administrador', false)))
			.error.status,
		'UNAUTHENTICATED'
	)
	assert.equal(
		(await llamar('crearEdicion', { anio: 2027 }, await token('org@ec.cl', 'organizacion'))).error
			.status,
		'PERMISSION_DENIED'
	)
	assert.equal(await auditorias(), 0)

	assert.deepEqual((await llamar('crearEdicion', { anio: 2027 }, admin)).result, { anio: 2027 })
	assert.equal((await llamar('crearEdicion', { anio: 2027 }, admin)).error.status, 'ALREADY_EXISTS')
	assert.equal(
		(await llamar('crearEdicion', { anio: '2027' }, admin)).error.status,
		'INVALID_ARGUMENT'
	)

	const activar = { anio: 2027, estado: 'activa' }
	const falta = await llamar('cambiarEstadoEdicion', activar, admin)
	assert.equal(falta.error.details.length, 2)

	const e = await contenido(2027)
	e.contenido.premios = [
		{ ...e.contenido.premios[0], nombre: 'Laboratorio solar', estado: 'confirmado' },
		{
			id: 'lugar-2',
			tipo: 'lugar',
			puesto: 2,
			nombre: 'Viaje secreto',
			descripcion: '',
			estado: 'sorpresa'
		}
	]
	assert.equal((await llamar('guardarEdicion', { anio: 2027, ...e }, admin)).result.revision, 2)
	assert.equal(
		(await llamar('guardarEdicion', { anio: 2027, ...e }, admin)).error.status,
		'ABORTED'
	)
	assert.equal(
		JSON.stringify((await db.doc('ediciones/2027').get()).data()).includes('Viaje secreto'),
		false
	)

	assert.equal(
		(await llamar('publicarBases', { anio: 2027, revision: 1 }, admin)).result.version,
		1
	)
	assert.deepEqual((await llamar('cambiarEstadoEdicion', activar, admin)).result, {
		estado: 'activa'
	})
	assert.equal(await auditorias(), 4)

	// Cambiar un plazo de una edición activa exige motivo.
	const f = await contenido(2027)
	f.contenido.hitos.cierreConsultas = '2027-07-01T22:00:00.000Z'
	const sinMotivo = await llamar('guardarEdicion', { anio: 2027, ...f }, admin)
	assert.deepEqual(sinMotivo.error.details, ['motivo'])
	const conMotivo = await llamar('guardarEdicion', { anio: 2027, ...f, motivo: 'Más plazo' }, admin)
	assert.equal(conMotivo.result.revision, f.revision + 1)
})

test('solo una edición activa y las anteriores no cambian al copiar', async () => {
	const admin = await token('admin@ec.cl', 'administrador')
	const original = (await db.doc('ediciones/2027').get()).data()
	await llamar('crearEdicion', { anio: 2028, copiarDe: 2027 }, admin)
	const e = await contenido(2028)
	assert.equal(e.contenido.premios[1].nombre, 'Viaje secreto')
	e.contenido.premios[0].estado = 'confirmado'
	e.contenido.parametros.diasPeriodo = 30
	await llamar('guardarEdicion', { anio: 2028, ...e }, admin)
	await llamar('publicarBases', { anio: 2028, revision: 1 }, admin)
	const r = await llamar('cambiarEstadoEdicion', { anio: 2028, estado: 'activa' }, admin)
	assert.match(r.error.message, /2027 todavía está activa/)
	assert.deepEqual((await db.doc('ediciones/2027').get()).data(), original)

	assert.ok((await llamar('cambiarEstadoEdicion', { anio: 2027, estado: 'revocada' }, admin)).error)
	assert.ok(
		(
			await llamar(
				'cambiarEstadoEdicion',
				{ anio: 2027, estado: 'revocada', motivo: 'Prueba' },
				admin
			)
		).result
	)
	assert.ok((await llamar('cambiarEstadoEdicion', { anio: 2028, estado: 'activa' }, admin)).result)
})

test('bases: variables desconocidas, versiones y resumen', async () => {
	const admin = await token('admin@ec.cl', 'administrador')
	const mala = { anio: 2028, revision: 1, secciones: [{ id: 'a', titulo: 'A', texto: '{nada}' }] }
	const { result } = await llamar('guardarBases', mala, admin)
	assert.match(
		(await llamar('publicarBases', { anio: 2028, revision: result.revision, resumen: 'x' }, admin))
			.error.message,
		/\{nada\}/
	)
	const buena = { ...mala, revision: 2, secciones: [{ id: 'a', titulo: 'A', texto: 'Año {anio}' }] }
	await llamar('guardarBases', buena, admin)
	assert.deepEqual(
		(await llamar('publicarBases', { anio: 2028, revision: 3 }, admin)).error.details,
		['resumen']
	)
	assert.equal(
		(await llamar('publicarBases', { anio: 2028, revision: 3, resumen: 'Cambio' }, admin)).result
			.version,
		2
	)
	assert.equal((await db.doc('ediciones/2028/bases/v1').get()).data().secciones.length, 7)
})

test('roles: asignar, quitar de inmediato y no cambiar el propio', async () => {
	const admin = await token('admin@ec.cl', 'administrador')
	assert.ok((await llamar('asignarRol', { correo: 'admin@ec.cl', rol: null }, admin)).error)
	const { result } = await llamar(
		'asignarRol',
		{ correo: 'Otra@ec.cl', rol: 'administrador' },
		admin
	)
	assert.equal((await db.doc(`roles/${result.uid}`).get()).data().correo, 'otra@ec.cl')
	await getAuth().updateUser(result.uid, { emailVerified: true })
	const otra = await token('otra@ec.cl')
	await llamar('asignarRol', { correo: 'otra@ec.cl', rol: null }, admin)
	// El token antiguo aún dice "administrador", pero la función consulta la cuenta.
	assert.equal(
		(await llamar('crearEdicion', { anio: 2030 }, otra)).error.status,
		'PERMISSION_DENIED'
	)
	assert.equal((await db.doc(`roles/${result.uid}`).get()).exists, false)
})

test('reglas de Firestore', async () => {
	const como = (uid: string, rol?: string, email_verified = true) =>
		env.authenticatedContext(uid, { email_verified, ...(rol ? { rol } : {}) }).firestore()
	const publico = env.unauthenticatedContext().firestore()
	const docente = como('docente')
	const org = como('org', 'organizacion')
	const admin = como('admin', 'administrador')

	await env.withSecurityRulesDisabled(async (c) => {
		await setDoc(doc(c.firestore(), 'ediciones/2040'), { estado: 'preparacion' })
		await setDoc(doc(c.firestore(), 'ediciones/2040/bases/v1'), { version: 1 })
		await setDoc(doc(c.firestore(), 'usuarios/otro'), { nombre: 'Otra persona' })
		await setDoc(doc(c.firestore(), 'participaciones/x'), { a: 1 })
	})

	await assertSucceeds(getDoc(doc(publico, 'ediciones/2028')))
	await assertSucceeds(getDoc(doc(publico, 'ediciones/2028/bases/v1')))
	await assertSucceeds(
		getDocs(query(collection(publico, 'ediciones'), where('estado', '==', 'activa')))
	)
	await assertFails(getDocs(collection(publico, 'ediciones')))
	for (const ruta of [
		'ediciones/2040',
		'ediciones/2040/bases/v1',
		'ediciones/2028/reservado/premios'
	])
		for (const quien of [publico, docente, como('m', 'mentor'), como('o', 'organizacion', false)])
			await assertFails(getDoc(doc(quien, ruta)))
	await assertSucceeds(getDocs(collection(org, 'ediciones')))
	await assertSucceeds(getDoc(doc(org, 'ediciones/2028/reservado/premios')))
	await assertFails(setDoc(doc(admin, 'ediciones/2028'), { estado: 'cerrada' }))

	const perfil = { nombre: 'Ana', cargo: 'Docente', telefono: '', actualizadoEn: serverTimestamp() }
	await assertSucceeds(setDoc(doc(docente, 'usuarios/docente'), perfil))
	await assertSucceeds(getDoc(doc(docente, 'usuarios/docente')))
	await assertFails(setDoc(doc(docente, 'usuarios/docente'), { ...perfil, rol: 'administrador' }))
	await assertFails(setDoc(doc(docente, 'usuarios/otro'), perfil))
	await assertFails(getDoc(doc(docente, 'usuarios/otro')))
	await assertSucceeds(getDoc(doc(org, 'usuarios/otro')))

	await assertSucceeds(getDocs(collection(admin, 'roles')))
	await assertFails(getDocs(collection(org, 'roles')))
	await assertSucceeds(getDocs(collection(org, 'auditoria')))
	await assertFails(getDocs(collection(docente, 'auditoria')))
	await assertFails(setDoc(doc(admin, 'auditoria/x'), { a: 1 }))
	await assertFails(getDoc(doc(admin, 'participaciones/x')))
})
