import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contenidoInicial, type EdicionPublica } from '../shared/dominio/edicion.ts'
import {
	bloqueoDeEnvio,
	bloqueoDeFirma,
	calcularCumplimiento,
	COMUNAS,
	comunaDeLaRegion,
	etapas,
	faltaParaEnviar,
	inscripcionVacia,
	leerDirectorio,
	leerInscripcion,
	recordatorios,
	type Participacion
} from '../shared/dominio/participacion.ts'

const c = contenidoInicial(2027)
const e: EdicionPublica = {
	...c,
	premios: [],
	anio: 2027,
	estado: 'activa',
	basesVersion: 1,
	revision: 1
}
const p: Participacion = {
	anio: 2027,
	rbd: 1,
	nombre: 'Escuela',
	comuna: 'Quilpué',
	responsable: 'u',
	miembros: ['u'],
	inscripcion: 'borrador',
	motivo: null,
	corregirHasta: null,
	autorizacion: 'pendiente',
	plan: 'borrador',
	consumos: 'borrador',
	prorrogas: {},
	entregas: {},
	baja: null,
	revision: 1
}
const antes = (iso: string, ms: number) => new Date(Date.parse(iso) - ms)
const cierre = e.hitos.cierreInscripcion!
const H = 3_600_000

test('las 38 comunas de la región, con sus variantes', () => {
	assert.equal(COMUNAS.length, 38)
	assert.equal(comunaDeLaRegion('VIÑA DEL MAR'), 'Viña del Mar')
	assert.equal(comunaDeLaRegion('CALERA'), 'La Calera')
	assert.equal(comunaDeLaRegion('Llaillay'), 'Llay-Llay')
	assert.equal(comunaDeLaRegion('Santiago'), null)
})

test('directorio del Mineduc y archivo simple', () => {
	const a = leerDirectorio(
		'\uFEFFAGNO;RBD;NOM_RBD;COD_REG_RBD;NOM_COM_RBD;ESTADO_ESTAB\r\n' +
			'2026;1500;"ESCUELA ""LA; PAMPILLA""";5;CALLE LARGA;1\r\n' +
			'2026;1;OTRA;13;SANTIAGO;1\r\n2026;1501;CERRADA;5;NOGALES;2\r\n' +
			'2026;1500;REPETIDA;5;NOGALES;1\r\n2026;x;MALA;5;NOGALES;1\r\n'
	)
	assert.deepEqual(a.lista, [
		{ rbd: 1500, nombre: 'ESCUELA "LA; PAMPILLA"', comuna: 'Calle Larga' }
	])
	assert.equal(a.omitidas, 2)
	assert.equal(a.errores.length, 2)
	const b = leerDirectorio('rbd,nombre,comuna\n7,Liceo,Olmué\n8,Otro,Talca')
	assert.deepEqual([b.lista.length, b.omitidas, b.errores.length], [1, 1, 0])
	assert.throws(() => leerDirectorio('a;b\n1;2'), /columnas/)
})

test('plazos: cierre, prórroga, corrección y antes del lanzamiento', () => {
	const despues = new Date(Date.parse(cierre) + 1000)
	assert.equal(bloqueoDeEnvio(e, p, new Date(cierre)), null)
	assert.match(bloqueoDeEnvio(e, p, despues)!, /terminó/)
	assert.match(bloqueoDeEnvio(e, p, antes(e.hitos.lanzamiento!, 1))!, /todavía/)
	const manana = new Date(Date.parse(cierre) + 24 * H).toISOString()
	assert.equal(bloqueoDeEnvio(e, { ...p, prorrogas: { cierreInscripcion: manana } }, despues), null)
	assert.equal(
		bloqueoDeEnvio(e, { ...p, inscripcion: 'observada', corregirHasta: manana }, despues),
		null
	)
	assert.match(
		bloqueoDeEnvio(e, { ...p, inscripcion: 'enviada' }, antes(cierre, H))!,
		/ya fue enviada/
	)
	assert.ok(bloqueoDeEnvio({ ...e, estado: 'revocada' }, p, antes(cierre, H)))
	assert.match(bloqueoDeFirma(e, p, antes(cierre, H))!, /Primero/)
	assert.equal(bloqueoDeFirma(e, { ...p, inscripcion: 'admitida' }, despues), null)
})

test('borrador flexible, envío estricto', () => {
	assert.deepEqual(leerInscripcion(null), {
		...inscripcionVacia(),
		direccion: { nombre: '', cargo: '', correo: '' }
	})
	const d = leerInscripcion({
		basica: true,
		distribuidora: 'CGE',
		suministros: ['12', ' 12 ', ''],
		extra: 1,
		aceptaBases: true,
		direccion: { nombre: 'Eva', cargo: 'Directora', correo: 'DIR@colegio.cl' }
	})
	assert.deepEqual(d.suministros, ['12'])
	assert.equal('extra' in d, false)
	assert.deepEqual(faltaParaEnviar(d, 'ana@colegio.cl'), [])
	assert.match(faltaParaEnviar(d, 'Dir@Colegio.cl').join(), /distinto/)
	assert.equal(faltaParaEnviar(inscripcionVacia(), 'a@b.cl').length, 5)
	assert.throws(() => leerInscripcion({ matricula: -3 }))
})

test('cumplimiento: ejemplo de la especificación', () => {
	const q: Participacion = {
		...p,
		inscripcion: 'admitida',
		autorizacion: 'firmada',
		plan: 'entregado',
		entregas: {
			cierreInscripcion: e.hitos.cierreInscripcion,
			cierreAutorizacion: e.hitos.cierreAutorizacion,
			cierrePlan: e.hitos.cierrePlan
		}
	}
	const r = calcularCumplimiento(q, e, 50)
	assert.deepEqual(Object.values(r.componentes), [100, 100, 100, 75, 50, 0])
	assert.equal(Math.round(r.total), 71)
	const tarde = new Date(Date.parse(e.hitos.cierrePlan!) + H).toISOString()
	const fuera = { ...q, entregas: { ...q.entregas, cierrePlan: tarde } }
	assert.equal(calcularCumplimiento(fuera, e).componentes.fechas, 50)
	assert.equal(
		calcularCumplimiento({ ...fuera, prorrogas: { cierrePlan: tarde } }, e).componentes.fechas,
		75
	)
})

test('recordatorios solo para lo pendiente y por tramo', () => {
	const t = (q: Participacion, ms: number) =>
		recordatorios(e, q, antes(cierre, ms)).map((r) => `${r.hito} ${r.tramo}`)
	assert.deepEqual(t(p, 200 * H), [])
	assert.deepEqual(t(p, 100 * H), ['cierreInscripcion 7d'])
	assert.deepEqual(t(p, 47 * H), ['cierreInscripcion 2d'])
	assert.deepEqual(t(p, 5 * H), ['cierreInscripcion 6h'])
	assert.deepEqual(t(p, -H), [])
	assert.deepEqual(t({ ...p, inscripcion: 'admitida', autorizacion: 'firmada' }, 5 * H), [])
})

test('etapas del panel según el estado', () => {
	const ver = (q: Partial<Participacion>, ms = H) =>
		etapas(e, { ...p, ...q }, antes(cierre, ms))
			.slice(0, 2)
			.map((x) => x.estado)
	assert.deepEqual(ver({}), ['enCurso', 'pendiente'])
	assert.deepEqual(ver({}, -H), ['vencida', 'pendiente'])
	assert.deepEqual(ver({ inscripcion: 'enviada', autorizacion: 'solicitada' }), [
		'enRevision',
		'enCurso'
	])
	assert.deepEqual(ver({ inscripcion: 'observada', autorizacion: 'declinada' }), [
		'corregir',
		'corregir'
	])
	assert.deepEqual(ver({ inscripcion: 'admitida', autorizacion: 'firmada' }, -500 * H), [
		'lista',
		'lista'
	])
})
