import type { EdicionPublica } from './edicion.ts'
import { normalizar } from './participacion.ts'

/** `bases`: su respuesta se publica para todos. `soporte`: caso particular, privado. */
export type TipoConsulta = 'bases' | 'soporte'

/** Documento `consultas/{id}`: lo leen solo quien preguntó y la organización. */
export interface Consulta {
	anio: number
	uid: string
	correo: string
	nombre: string
	participacion: string | null
	establecimiento: string | null
	tipo: TipoConsulta
	texto: string
	creadaEn: string
	respuesta: string | null
	respondidaEn: string | null
	revision: number
}

/** Documento público `ediciones/{anio}/respuestas/{id}`. No lleva ningún dato de quien preguntó. */
export interface RespuestaPublicada {
	pregunta: string
	respuesta: string
	publicadaEn: string
}

export const LARGO_CONSULTA = 2000

export function leerTextoConsulta(x: unknown, que: string): string {
	const t = typeof x === 'string' ? x.trim() : ''
	if (t.length < 5) throw new Error(`Escribe ${que}.`)
	if (t.length > LARGO_CONSULTA)
		throw new Error(`El texto puede tener hasta ${LARGO_CONSULTA.toLocaleString('es-CL')} letras.`)
	return t
}

export const consultasAbiertas = (e: EdicionPublica, ahora: Date) =>
	e.estado === 'activa' && ahora.toISOString() <= (e.hitos.cierreConsultas ?? '')

/** Datos de quien preguntó que aparecen en un texto por publicar. */
export function datosQueIdentifican(
	texto: string,
	c: Pick<Consulta, 'nombre' | 'correo' | 'establecimiento'>
): string[] {
	const t = ` ${normalizar(texto)} `
	return [c.nombre, c.correo, c.establecimiento ?? ''].filter((d) => {
		const n = normalizar(d)
		return n.length > 2 && t.includes(` ${n} `)
	})
}

const COMUNES = new Set(
	'como cual cuando donde para pero puede pueden podemos porque que quien sobre tiene tienen una uno unos unas los las del con por nos nuestro nuestra colegio escuela liceo'.split(
		' '
	)
)

/** Respuestas publicadas que se parecen a lo que se está escribiendo, de mayor a menor parecido. */
export function parecidas<T extends RespuestaPublicada>(texto: string, lista: T[]): T[] {
	// Se compara el comienzo de cada palabra para reunir plurales y conjugaciones.
	const raices = (t: string) =>
		new Set(
			normalizar(t)
				.split(' ')
				.filter((w) => w.length > 2 && !COMUNES.has(w))
				.map((w) => w.slice(0, 5))
		)
	const buscadas = raices(texto)
	if (!buscadas.size) return []
	return lista
		.map((r) => {
			const suyas = raices(`${r.pregunta} ${r.respuesta}`)
			return { r, puntos: [...buscadas].filter((w) => suyas.has(w)).length }
		})
		.filter((x) => x.puntos >= Math.min(2, buscadas.size))
		.sort((a, b) => b.puntos - a.puntos)
		.slice(0, 3)
		.map((x) => x.r)
}
