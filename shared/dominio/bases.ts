import { CLAVES_HITO, type Hitos, type Parametros } from './edicion.ts'
import { formatoFecha } from './fechas.ts'

export interface Seccion {
	id: string
	titulo: string
	/** Texto con párrafos, listas que comienzan con "- ", **negrita** y {variables}. */
	texto: string
}

export interface BasesPublicadas {
	version: number
	secciones: Seccion[]
	resumen: string
	/** Valores de las variables al publicar, para mostrar versiones antiguas tal como eran. */
	valores: Record<string, string>
	publicadaEn: string
}

export function valoresDeBases(e: {
	anio: number
	hitos: Hitos
	parametros: Parametros
}): Record<string, string> {
	const v: Record<string, string> = {
		anio: String(e.anio),
		anioAnterior: String(e.anio - 1),
		diasPeriodo: String(e.parametros.diasPeriodo)
	}
	for (const k of CLAVES_HITO)
		v[k] = e.hitos[k] ? formatoFecha(new Date(e.hitos[k]!)) : 'por definir'
	return v
}

export const VARIABLES = ['anio', 'anioAnterior', 'diasPeriodo', ...CLAVES_HITO]

export const variablesDesconocidas = (secciones: Seccion[]) => [
	...new Set(
		secciones
			.flatMap((s) => [...`${s.titulo} ${s.texto}`.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))
			.filter((v) => !VARIABLES.includes(v))
	)
]

export const reemplazar = (texto: string, valores: Record<string, string>) =>
	texto.replace(/\{(\w+)\}/g, (todo, k) => (Object.hasOwn(valores, k) ? valores[k] : todo))

export function leerSecciones(x: unknown): Seccion[] {
	if (!Array.isArray(x) || x.length > 40) throw new Error('Las secciones no son válidas.')
	const secciones = x.map((s): Seccion => {
		if (
			typeof s?.id !== 'string' ||
			!/^[\w-]{1,40}$/.test(s.id) ||
			typeof s.titulo !== 'string' ||
			typeof s.texto !== 'string' ||
			s.titulo.length > 160 ||
			s.texto.length > 10_000
		)
			throw new Error('Una sección no es válida o es demasiado larga.')
		return { id: s.id, titulo: s.titulo.trim(), texto: s.texto.trim() }
	})
	if (new Set(secciones.map((s) => s.id)).size !== secciones.length)
		throw new Error('Hay secciones repetidas.')
	return secciones
}

/** Borrador basado en las bases publicadas en /rules/2026. */
export const SECCIONES_INICIALES: Seccion[] = [
	{
		id: 'convocatoria',
		titulo: 'Convocatoria',
		texto:
			'La Seremi de Energía de Valparaíso invita a los establecimientos de enseñanza básica y media de la **Región de Valparaíso** a participar en #EnergyChallenge {anio}.\n\nEl concurso busca fomentar el uso eficiente de la energía y el cuidado del medio ambiente en la comunidad educativa.'
	},
	{
		id: 'requisitos',
		titulo: 'Quiénes pueden participar',
		texto:
			'Pueden participar los establecimientos de la región que impartan educación básica, media o ambas.\n\nNo pueden participar los establecimientos que hayan obtenido el **1.er lugar** en ediciones anteriores.'
	},
	{
		id: 'plazos',
		titulo: 'Etapas y plazos',
		texto:
			'- Lanzamiento: {lanzamiento}\n- Consultas: hasta el {cierreConsultas}\n- Inscripción: hasta el {cierreInscripcion}\n- Capacitación: {capacitacion}\n- Firma de dirección: hasta el {cierreAutorizacion}\n- Plan de acción: hasta el {cierrePlan}\n- Competencia: desde el {inicioCompetencia} hasta el {finCompetencia}\n- Reporte de boletas: hasta el {cierreConsumos}\n- Publicación del ranking: {publicacionRanking}\n- Premiación: {premiacion}'
	},
	{
		id: 'periodos',
		titulo: 'Periodos y línea base',
		texto:
			'La **energía evaluada** corresponde a la lectura desde agosto hasta septiembre de {anio}. La **energía base** corresponde al mismo periodo de {anioAnterior}. Se considera el periodo de **lectura** de la boleta y no su fecha de facturación. También se acepta una lectura que comience el 31 de julio.\n\nSi la boleta base reúne el consumo de dos o tres meses, se usa una **línea base calculada**: el consumo promedio diario de la boleta multiplicado por {diasPeriodo} días. Es una estimación y se informará así al establecimiento antes de enviar su reporte.\n\nLos establecimientos que implementaron un plan de acción en ediciones anteriores pueden presentar como energía base el año inmediatamente anterior o posterior a esa implementación.'
	},
	{
		id: 'ganadores',
		titulo: 'Selección de ganadores',
		texto:
			'ahorro [%] = 100 × (energía base − energía evaluada) ÷ energía base\n\nLos establecimientos se ordenan de mayor a menor ahorro. Solo un ahorro positivo puede recibir premio. Un empate se resuelve con todos los decimales necesarios.\n\nEl ranking muestra únicamente el porcentaje de ahorro. Los consumos de cada establecimiento no se publican.'
	},
	{
		id: 'derechos',
		titulo: 'Reserva de derechos',
		texto:
			'La Seremi de Energía puede revocar el concurso hasta 120 días después de su lanzamiento, por fuerza mayor o caso fortuito, mediante comunicación pública.\n\nTambién puede modificar estas bases antes del inicio de la competencia de ahorro, por iniciativa propia o en respuesta a una consulta.'
	},
	{
		id: 'datos',
		titulo: 'Uso de los datos',
		texto:
			'Los datos entregados por los establecimientos se usan exclusivamente para el desarrollo del concurso y para análisis y estudio de la Seremi de Energía.'
	}
]
