import assert from 'node:assert/strict'
import { test } from 'node:test'
import { datosQueIdentifican, leerTextoConsulta, parecidas } from '../shared/dominio/consultas.ts'
import { aniosBase } from '../shared/dominio/historial.ts'

test('años base admisibles, según la tabla de las bases', () => {
	assert.deepEqual(aniosBase(2027, []), [2026])
	assert.deepEqual(aniosBase(2027, [2025]), [2024, 2026])
	assert.deepEqual(aniosBase(2027, [2026]), [2025, 2026])
	assert.deepEqual(aniosBase(2027, [2025, 2026]), [2024, 2026])
	assert.deepEqual(aniosBase(2027, [2022, 2025]), [2021, 2023, 2024, 2026])
	assert.deepEqual(aniosBase(2027, [2027]), [2026])
})

test('detecta a quien preguntó, sin importar tildes ni mayúsculas', () => {
	const c = { nombre: 'Ana Muñoz', correo: 'ana@uno.cl', establecimiento: 'Escuela Uno' }
	assert.deepEqual(datosQueIdentifican('¿Puede la ESCUELA UNO usar 2025?', c), ['Escuela Uno'])
	assert.equal(datosQueIdentifican('Soy ana munoz, ana@uno.cl', c).length, 2)
	assert.deepEqual(datosQueIdentifican('¿Puede una escuela usar una boleta de 2025?', c), [])
	assert.deepEqual(datosQueIdentifican('Hola', { ...c, establecimiento: null }), [])
})

test('sugiere respuestas parecidas', () => {
	const r = (pregunta: string) => ({ pregunta, respuesta: 'Sí.', publicadaEn: '' })
	const lista = [r('¿Se aceptan boletas de dos meses?'), r('¿Cuándo es la premiación?')]
	assert.deepEqual(parecidas('mi boleta cubre dos meses', lista), [lista[0]])
	assert.deepEqual(parecidas('', lista), [])
	assert.deepEqual(parecidas('paneles solares', lista), [])
	assert.throws(() => leerTextoConsulta('  a ', 'tu consulta'), /Escribe tu consulta/)
})
