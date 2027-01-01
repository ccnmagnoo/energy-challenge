import type { Baja, Cumplimiento } from './participacion.ts'

/** Documento `historial/{anio}_{rbd}`. `null` significa "sin registro". */
export interface RegistroHistorial {
	anio: number
	rbd: number
	nombre: string
	comuna: string
	puesto: number | null
	premio: string | null
	/** Porcentaje de ahorro, solo si fue publicado. */
	ahorro: number | null
	implemento: boolean | null
}

/** Documento `historial/{anio}_{rbd}/privado/detalle`. */
export interface DetalleHistorial {
	cumplimiento: number | null
	baja: Baja['tipo'] | null
	planEntregado: boolean | null
}

export interface Historial {
	registros: (RegistroHistorial & { detalle: DetalleHistorial | null })[]
	aniosBase: number[]
	ganoEn: number | null
}

export const detalleDe = (
	c: Cumplimiento,
	baja: Baja | null | undefined,
	planEntregado: boolean
): DetalleHistorial => ({ cumplimiento: c.total, baja: baja?.tipo ?? null, planEntregado })

/** Años que el colegio puede usar como base en la edición `anio` (spec 05, sección 3). */
export function aniosBase(anio: number, implementados: number[]): number[] {
	const con = new Set(implementados.filter((a) => a < anio))
	const admisibles = new Set([anio - 1])
	for (const a of con) {
		if (!con.has(a - 1)) admisibles.add(a - 1)
		if (!con.has(a + 1) && a + 1 < anio) admisibles.add(a + 1)
	}
	return [...admisibles].sort((a, b) => a - b)
}
