import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { after, before, beforeEach, test } from 'node:test'
import { MAX_INTENTOS, procesarCola, type Mensaje, type Resultado } from '../functions/src/cola.ts'
import { interpretar } from '../functions/src/smtp.ts'
import { db, entorno, llamar, token } from './ayuda.ts'

const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { Timestamp } = require('firebase-admin/firestore')

let env: Awaited<ReturnType<typeof entorno>>
before(async () => void (env = await entorno()))
beforeEach(() => env.clearFirestore())
after(() => env.cleanup())

const poner = (id: string) =>
	db.doc(`correos/${id}`).set({
		to: [`${id}@ejemplo.cl`],
		message: { subject: 's', text: 't', html: 'h' },
		estado: 'pendiente',
		enviarDesde: Timestamp.now()
	})
const leer = async (id: string) => (await db.doc(`correos/${id}`).get()).data()
const en = (min: number) => new Date(Date.now() + min * 60_000)
const con =
	(r: Resultado, lista: string[] = []) =>
	async (m: Mensaje) => (lista.push(m.id), r)

test('cada correo se envía una sola vez, aunque dos ejecuciones coincidan', async () => {
	await Promise.all([poner('a'), poner('b')])
	const lista: string[] = []
	const f = con({ tipo: 'enviado' }, lista)
	await Promise.all([procesarCola(db, f, en(1)), procesarCola(db, f, en(1))])
	await procesarCola(db, f, en(60))
	assert.deepEqual(lista.sort(), ['a', 'b'])
	assert.equal((await leer('a')).estado, 'enviado')
	assert.equal((await leer('a')).enviarDesde, undefined)
})

test('un rechazo se reintenta con espera y termina como fallido', async () => {
	await poner('a')
	const lista: string[] = []
	const f = con({ tipo: 'error', detalle: 'No existe' }, lista)
	await procesarCola(db, f, en(1))
	await procesarCola(db, f, en(2))
	assert.equal(lista.length, 1)
	for (let i = 1, t = 10; i < MAX_INTENTOS; i++, t += 700) await procesarCola(db, f, en(t))
	assert.equal(lista.length, MAX_INTENTOS)
	const d = await leer('a')
	assert.deepEqual([d.estado, d.detalle, d.enviarDesde], ['fallido', 'No existe', undefined])
})

test('un problema de la cuenta detiene la tanda y no gasta intentos', async () => {
	await Promise.all([poner('a'), poner('b')])
	const lista: string[] = []
	await procesarCola(db, con({ tipo: 'espera', detalle: 'Límite' }, lista), en(1))
	assert.equal(lista.length, 1)
	assert.equal((await leer(lista[0])).intentos, undefined)
	await procesarCola(db, con({ tipo: 'enviado' }, lista), en(5))
	assert.equal(lista.length, 1)
	await procesarCola(db, con({ tipo: 'enviado' }, lista), en(40))
	assert.equal(lista.length, 3)
})

test('un correo con más de una semana de atraso no se envía', async () => {
	await poner('a')
	const lista: string[] = []
	await procesarCola(db, con({ tipo: 'enviado' }, lista), en(8 * 24 * 60))
	assert.deepEqual([lista.length, (await leer('a')).estado], [0, 'fallido'])
})

test('los errores de Gmail se explican sin mostrar la respuesta original', () => {
	assert.match(
		interpretar({ code: 'EAUTH', response: '535 secreto' }).detalle,
		/contraseña de aplic/
	)
	assert.equal(interpretar({ responseCode: 550, response: '550 5.4.5 Daily' }).tipo, 'espera')
	assert.equal(
		interpretar({ code: 'EENVELOPE', responseCode: 550, response: '5.1.1' }).tipo,
		'error'
	)
})

test('solo administración ve y prueba el envío', async () => {
	await poner('a')
	const org = await token('org-correo@ec.cl', 'organizacion')
	const adm = await token('adm-correo@ec.cl', 'administrador')
	assert.equal((await llamar('verCorreo', {}, org)).error.status, 'PERMISSION_DENIED')
	assert.equal((await llamar('probarCorreo', {}, org)).error.status, 'PERMISSION_DENIED')
	const r = (await llamar('verCorreo', {}, adm)).result
	assert.deepEqual([r.cuenta, r.pendientes, r.fallidos], [null, 1, 0])
	assert.match((await llamar('probarCorreo', {}, adm)).error.message, /no está configurado/)
})
