import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
	contenidoInicial,
	copiarContenido,
	erroresDeOrden,
	erroresDePremios,
	etiquetaPremio,
	faltaParaActivar,
	leerContenido,
	moverHito,
	premiosPublicos,
	puedePasar,
	revisarCambio,
	type Premio
} from '../shared/dominio/edicion.ts'
import { aLocal, desdeLocal, diasEntre, siguienteHabil } from '../shared/dominio/fechas.ts'
import {
	leerSecciones,
	reemplazar,
	SECCIONES_INICIALES,
	valoresDeBases,
	variablesDesconocidas
} from '../shared/dominio/bases.ts'

const lugar = (puesto: number, estado: Premio['estado'], nombre = 'Kit solar'): Premio => ({
	id: `lugar-${puesto}`,
	tipo: 'lugar',
	puesto,
	nombre,
	descripcion: 'detalle secreto',
	estado
})
const iso = (local: string) => desdeLocal(local)!.toISOString()

test('hora de Chile: invierno, verano y hora inexistente', () => {
	assert.equal(iso('2027-07-31T23:59'), '2027-08-01T03:59:00.000Z')
	assert.equal(iso('2027-10-31T23:59'), '2027-11-01T02:59:00.000Z')
	assert.equal(aLocal(new Date('2027-08-01T03:59:00Z')), '2027-07-31T23:59')
	// El primer domingo de septiembre el reloj salta de 00:00 a 01:00.
	assert.equal(desdeLocal('2027-09-05T00:30'), null)
	assert.equal(desdeLocal('2027-02-31T10:00'), null)
	assert.equal(desdeLocal('no es fecha'), null)
})

test('siguiente día hábil conserva la hora y salta feriados', () => {
	// 31 de julio de 2027 es sábado.
	assert.equal(siguienteHabil('2027-07-31T23:59', []), '2027-08-02T23:59')
	assert.equal(siguienteHabil('2027-07-30T10:00', []), '2027-07-30T10:00')
	assert.equal(siguienteHabil('2027-07-31T10:00', ['2027-08-02']), '2027-08-03T10:00')
})

test('la plantilla inicial tiene los hitos en orden y solo pide lo que falta', () => {
	const c = contenidoInicial(2027)
	assert.deepEqual(erroresDeOrden(c.hitos), [])
	assert.deepEqual(faltaParaActivar(c, null), [
		'El premio del 1.er lugar debe estar confirmado.',
		'Falta publicar las bases.'
	])
	assert.deepEqual(faltaParaActivar({ ...c, premios: [lugar(1, 'confirmado')] }, 1), [])
})

test('el plan no puede vencer antes que la inscripción', () => {
	const c = contenidoInicial(2027)
	c.hitos.cierrePlan = iso('2027-07-01T10:00')
	assert.match(erroresDeOrden(c.hitos).join(), /Cierre de inscripción.*Entrega del plan/)
	// En 2027 el 31 de julio es sábado: el plazo pasa al lunes 2, con la competencia iniciada.
	c.hitos.cierrePlan = iso('2027-08-02T23:59')
	assert.deepEqual(erroresDeOrden(c.hitos), [])
})

test('copiar a otro año conserva la hora local y deja premios por confirmar', () => {
	const a = {
		...contenidoInicial(2027),
		premios: [lugar(1, 'confirmado'), lugar(2, 'confirmado')]
	}
	const b = copiarContenido(a, 2028)
	assert.equal(aLocal(new Date(b.hitos.cierreConsumos!)), '2028-10-31T23:59')
	assert.deepEqual(
		b.premios.map((p) => p.estado),
		['porConfirmar', 'borrador']
	)
	assert.equal(a.premios[0].estado, 'confirmado')
	assert.ok(b.feriados.every((f) => f.startsWith('2028')))
})

test('los lugares se anuncian en orden y sin repetir', () => {
	assert.deepEqual(erroresDePremios([lugar(1, 'confirmado'), lugar(2, 'porConfirmar', '')]), [])
	assert.equal(erroresDePremios([lugar(1, 'confirmado'), lugar(3, 'sorpresa')]).length, 1)
	assert.equal(erroresDePremios([lugar(1, 'confirmado'), lugar(1, 'borrador')]).length, 1)
	assert.equal(erroresDePremios([lugar(1, 'confirmado', '')]).length, 1)
	assert.deepEqual(
		[1, 2, 3, 4, 5].map((puesto) => etiquetaPremio({ tipo: 'lugar', puesto })),
		['1.er lugar', '2.º lugar', '3.er lugar', '4.º lugar', '5.º lugar']
	)
})

test('el público no recibe borradores ni el contenido de las sorpresas', () => {
	const pub = premiosPublicos([
		lugar(1, 'confirmado'),
		lugar(2, 'porConfirmar'),
		{ ...lugar(3, 'sorpresa'), auspiciador: 'Empresa' },
		lugar(4, 'borrador')
	])
	assert.equal(pub.length, 3)
	assert.deepEqual(pub[2], { id: 'lugar-3', tipo: 'lugar', puesto: 3, estado: 'sorpresa' })
	assert.equal(JSON.stringify(pub.slice(1)).includes('secreto'), false)
})

test('cambios en una edición activa', () => {
	const antes = { ...contenidoInicial(2027), premios: [lugar(1, 'confirmado')] }
	const julio = new Date('2027-07-01T12:00:00Z')
	const agosto = new Date('2027-08-15T12:00:00Z')
	const noviembre = new Date('2027-11-02T12:00:00Z')
	const con = (x: object) => ({ ...antes, ...x })

	assert.deepEqual(revisarCambio(antes, antes, julio), { errores: [], requiereMotivo: false })

	const parametros = con({ parametros: { ...antes.parametros, ajustePorDias: 'ambas' as const } })
	assert.deepEqual(revisarCambio(antes, parametros, julio), { errores: [], requiereMotivo: true })
	assert.equal(revisarCambio(antes, parametros, agosto).errores.length, 1)

	const cuarto = con({
		premios: [1, 2, 3, 4].map((n) => lugar(n, n === 1 ? 'confirmado' : 'sorpresa'))
	})
	assert.deepEqual(revisarCambio(antes, cuarto, agosto).errores, [])
	assert.equal(revisarCambio(antes, cuarto, noviembre).errores.length, 3)

	assert.equal(revisarCambio(antes, con({ premios: [] }), julio).errores.length, 1)

	const pendiente = con({ premios: [lugar(1, 'confirmado'), lugar(2, 'porConfirmar')] })
	assert.deepEqual(revisarCambio(pendiente, antes, noviembre), {
		errores: [],
		requiereMotivo: true
	})
	const confirmado = con({ premios: [lugar(1, 'confirmado'), lugar(2, 'confirmado')] })
	assert.deepEqual(revisarCambio(pendiente, confirmado, noviembre).errores, [])

	const reabrir = con({ hitos: { ...antes.hitos, inicioCompetencia: iso('2027-09-01T00:00') } })
	assert.equal(revisarCambio(antes, reabrir, agosto).errores.length, 1)
})

test('cerrada y revocada son finales', () => {
	assert.ok(puedePasar('preparacion', 'activa'))
	assert.ok(puedePasar('activa', 'revocada'))
	assert.equal(puedePasar('cerrada', 'activa'), false)
	assert.equal(puedePasar('preparacion', 'cerrada'), false)
})

test('leerContenido descarta campos extraños y rechaza datos malos', () => {
	const c = contenidoInicial(2027)
	const limpio = leerContenido({
		...c,
		estado: 'activa',
		premios: [{ ...lugar(1, 'confirmado'), x: 1 }]
	})
	assert.equal('estado' in limpio, false)
	assert.equal('x' in limpio.premios[0], false)
	assert.throws(() => leerContenido({ ...c, hitos: { lanzamiento: 'ayer' } }), /Lanzamiento/)
	assert.throws(() => leerContenido({ ...c, feriados: ['2027-02-31'] }))
	assert.throws(() => leerContenido({ ...c, premios: [{ ...lugar(1, 'confirmado'), puesto: 6 }] }))
	assert.throws(() =>
		leerContenido({
			...c,
			auspiciadores: [{ nombre: 'X', url: 'javascript:alert(1)', logo: 'https://a.cl' }]
		})
	)
	assert.throws(() => leerContenido(null))
})

test('las bases iniciales solo usan variables conocidas y se reemplazan todas', () => {
	assert.deepEqual(variablesDesconocidas(SECCIONES_INICIALES), [])
	const v = valoresDeBases({ anio: 2027, ...contenidoInicial(2027) })
	const todo = SECCIONES_INICIALES.map((s) => reemplazar(s.texto, v)).join()
	assert.equal(/\{\w+\}/.test(todo), false)
	assert.match(todo, /31 de julio de 2027/)
	assert.equal(reemplazar('{constructor} {nada}', v), '{constructor} {nada}')
	assert.deepEqual(variablesDesconocidas([{ id: 'a', titulo: '{x}', texto: '{anio}' }]), ['x'])
	assert.throws(() => leerSecciones([{ id: 'a b', titulo: '', texto: '' }]))
})

test('mover un plazo conserva la hora local y puede arrastrar los siguientes', () => {
	const { hitos } = contenidoInicial(2027)
	const local = (iso?: string) => aLocal(new Date(iso!))
	const solo = moverHito(hitos, 'finCompetencia', 10)
	assert.equal(local(solo.finCompetencia), '2027-10-10T23:59')
	assert.equal(solo.cierreConsumos, hitos.cierreConsumos)
	const todos = moverHito(hitos, 'finCompetencia', 10, true)
	assert.equal(local(todos.cierreConsumos), '2027-11-10T23:59')
	assert.equal(local(todos.premiacion), '2027-11-21T12:00')
	assert.equal(todos.inicioCompetencia, hitos.inicioCompetencia)
	assert.equal(diasEntre('2027-07-31', '2027-08-01'), 1)
	assert.equal(diasEntre('2027-10-01', '2027-09-04'), -27)
})

test('mover un plazo a una hora que no existe no lo borra ni cambia su hora después', () => {
	const { hitos } = contenidoInicial(2027)
	// El 5 de septiembre de 2027 el reloj pasa de 23:59 a 01:00.
	const salto = moverHito(hitos, 'inicioCompetencia', 35)
	assert.equal(aLocal(new Date(salto.inicioCompetencia!)), '2027-09-05T01:00')
	const despues = moverHito(salto, 'inicioCompetencia', 1)
	assert.equal(aLocal(new Date(despues.inicioCompetencia!)), '2027-09-06T00:00')
})
