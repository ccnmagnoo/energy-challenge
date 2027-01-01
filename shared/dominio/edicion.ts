import { aLocal, desdeLocal, feriadosFijos, sumarDias } from './fechas.ts'

export const ROLES = ['administrador', 'organizacion', 'mentor'] as const
export type Rol = (typeof ROLES)[number]
export const NOMBRE_ROL: Record<Rol, string> = {
	administrador: 'Administrador',
	organizacion: 'Organización',
	mentor: 'Mentor'
}

export const ESTADOS = ['preparacion', 'activa', 'cerrada', 'revocada'] as const
export type EstadoEdicion = (typeof ESTADOS)[number]

const TRANSICIONES: Record<EstadoEdicion, EstadoEdicion[]> = {
	preparacion: ['activa'],
	activa: ['cerrada', 'revocada'],
	cerrada: [],
	revocada: []
}
export const puedePasar = (de: EstadoEdicion, a: EstadoEdicion) => TRANSICIONES[de].includes(a)

/** Hitos de una edición, en el orden en que se muestran. */
export const HITOS = {
	lanzamiento: 'Lanzamiento e inicio de inscripción',
	cierreConsultas: 'Cierre de consultas sobre las bases',
	cierreInscripcion: 'Cierre de inscripción',
	capacitacion: 'Capacitación',
	cierreAutorizacion: 'Plazo de firma de dirección',
	cierrePlan: 'Entrega del plan de acción',
	inicioCompetencia: 'Inicio de la competencia',
	finCompetencia: 'Término de la competencia',
	cierreConsumos: 'Reporte de boletas',
	publicacionRanking: 'Publicación del ranking',
	premiacion: 'Premiación'
} as const
export type Hito = keyof typeof HITOS
export const CLAVES_HITO = Object.keys(HITOS) as Hito[]
/** Instantes ISO en UTC. */
export type Hitos = Partial<Record<Hito, string>>

/** Pares [antes, después]. `capacitacion` y `cierreConsultas` tienen más libertad que el resto. */
const ORDEN: [Hito, Hito][] = [
	['lanzamiento', 'cierreConsultas'],
	['lanzamiento', 'cierreInscripcion'],
	['lanzamiento', 'capacitacion'],
	['cierreConsultas', 'inicioCompetencia'],
	['capacitacion', 'inicioCompetencia'],
	['cierreInscripcion', 'cierreAutorizacion'],
	['cierreInscripcion', 'cierrePlan'],
	// Si el plazo cae en fin de semana, pasa al día hábil siguiente, con la competencia ya iniciada.
	['cierreAutorizacion', 'finCompetencia'],
	['cierrePlan', 'finCompetencia'],
	['inicioCompetencia', 'finCompetencia'],
	['finCompetencia', 'cierreConsumos'],
	['cierreConsumos', 'publicacionRanking'],
	['publicacionRanking', 'premiacion']
]

export interface Parametros {
	/** Días del periodo del concurso, usados en la línea base calculada. */
	diasPeriodo: number
	ajustePorDias: 'soloBase' | 'ambas'
	excluirGanadores: boolean
	capacitacionObligatoria: boolean
	publicarNegativos: boolean
}

export const ESTADOS_PREMIO = ['borrador', 'porConfirmar', 'sorpresa', 'confirmado'] as const
export type EstadoPremio = (typeof ESTADOS_PREMIO)[number]

export interface Premio {
	id: string
	tipo: 'lugar' | 'bono'
	/** Solo para tipo `lugar`, de 1 a 5. */
	puesto?: number
	nombre: string
	descripcion: string
	auspiciador?: string
	/** Solo para tipo `bono`. */
	comunas?: string[]
	distribuidora?: string
	estado: EstadoPremio
}

/** Lo que puede leer cualquier persona. Un premio sorpresa o por confirmar no lleva su contenido. */
export type PremioPublico = Pick<Premio, 'id' | 'tipo' | 'puesto' | 'estado'> &
	Partial<Pick<Premio, 'nombre' | 'descripcion' | 'auspiciador' | 'comunas' | 'distribuidora'>>

export interface Auspiciador {
	nombre: string
	url: string
	logo: string
}

/** Parte editable de una edición. */
export interface Contenido {
	hitos: Hitos
	feriados: string[]
	parametros: Parametros
	premios: Premio[]
	auspiciadores: Auspiciador[]
}

/** Documento público `ediciones/{anio}`. */
export interface EdicionPublica {
	anio: number
	estado: EstadoEdicion
	hitos: Hitos
	feriados: string[]
	parametros: Parametros
	premios: PremioPublico[]
	auspiciadores: Auspiciador[]
	basesVersion: number | null
	revision: number
	motivoRevocacion?: string
}

export const anioValido = (anio: unknown): anio is number =>
	Number.isInteger(anio) && (anio as number) >= 2022 && (anio as number) <= 2100

export const etiquetaPremio = (p: Pick<Premio, 'tipo' | 'puesto'>) =>
	p.tipo === 'bono'
		? 'Bono territorial'
		: `${p.puesto}.${[1, 3].includes(p.puesto ?? 0) ? 'er' : 'º'} lugar`

// ───────────── Validación ─────────────

const objeto = (x: unknown): x is Record<string, unknown> =>
	typeof x === 'object' && x !== null && !Array.isArray(x)
const texto = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max
const fechaCivil = (x: unknown): x is string =>
	typeof x === 'string' &&
	/^\d{4}-\d{2}-\d{2}$/.test(x) &&
	!Number.isNaN(Date.parse(x)) &&
	new Date(x).toISOString().startsWith(x)
const urlHttps = (x: unknown): x is string => {
	if (!texto(x, 500)) return false
	try {
		return new URL(x).protocol === 'https:'
	} catch {
		return false
	}
}

/**
 * Convierte datos no confiables en un Contenido limpio, sin campos desconocidos.
 * Lanza Error con un mensaje para la persona si algo no tiene la forma esperada.
 */
export function leerContenido(x: unknown): Contenido {
	if (!objeto(x)) throw new Error('Faltan los datos de la edición.')

	const hitos: Hitos = {}
	if (!objeto(x.hitos)) throw new Error('Faltan los plazos.')
	for (const k of CLAVES_HITO) {
		const v = x.hitos[k]
		if (v === undefined || v === null || v === '') continue
		const t = typeof v === 'string' ? Date.parse(v) : NaN
		if (Number.isNaN(t)) throw new Error(`La fecha de "${HITOS[k]}" no es válida.`)
		hitos[k] = new Date(t).toISOString()
	}

	if (!Array.isArray(x.feriados) || x.feriados.length > 60 || !x.feriados.every(fechaCivil))
		throw new Error('La lista de feriados no es válida.')

	const p = x.parametros
	if (
		!objeto(p) ||
		!Number.isInteger(p.diasPeriodo) ||
		(p.diasPeriodo as number) < 1 ||
		(p.diasPeriodo as number) > 92
	)
		throw new Error('Los días del periodo deben ser un entero entre 1 y 92.')
	if (p.ajustePorDias !== 'soloBase' && p.ajustePorDias !== 'ambas')
		throw new Error('El ajuste por días no es válido.')
	for (const k of ['excluirGanadores', 'capacitacionObligatoria', 'publicarNegativos'])
		if (typeof p[k] !== 'boolean') throw new Error('Los parámetros no son válidos.')

	if (!Array.isArray(x.premios) || x.premios.length > 20)
		throw new Error('Los premios no son válidos.')
	const premios = x.premios.map(leerPremio)
	if (new Set(premios.map((q) => q.id)).size !== premios.length)
		throw new Error('Hay premios repetidos.')

	if (!Array.isArray(x.auspiciadores) || x.auspiciadores.length > 40)
		throw new Error('Los auspiciadores no son válidos.')
	const auspiciadores = x.auspiciadores.map((a): Auspiciador => {
		if (!objeto(a) || !texto(a.nombre, 120) || !a.nombre.trim())
			throw new Error('Cada auspiciador necesita un nombre.')
		if (!urlHttps(a.url) || !urlHttps(a.logo))
			throw new Error(`El sitio y el logo de ${a.nombre} deben comenzar con https://.`)
		return { nombre: a.nombre.trim(), url: a.url, logo: a.logo }
	})

	return {
		hitos,
		feriados: [...new Set(x.feriados as string[])].sort(),
		parametros: {
			diasPeriodo: p.diasPeriodo as number,
			ajustePorDias: p.ajustePorDias,
			excluirGanadores: p.excluirGanadores as boolean,
			capacitacionObligatoria: p.capacitacionObligatoria as boolean,
			publicarNegativos: p.publicarNegativos as boolean
		},
		premios,
		auspiciadores
	}
}

function leerPremio(x: unknown): Premio {
	if (!objeto(x) || !texto(x.id, 40) || !/^[\w-]+$/.test(x.id))
		throw new Error('Un premio no es válido.')
	if (!ESTADOS_PREMIO.includes(x.estado as EstadoPremio))
		throw new Error('El estado de un premio no es válido.')
	if (!texto(x.nombre, 160) || !texto(x.descripcion, 1000))
		throw new Error('El nombre o la descripción de un premio es demasiado largo.')
	const base = {
		id: x.id,
		nombre: x.nombre.trim(),
		descripcion: x.descripcion.trim(),
		estado: x.estado as EstadoPremio,
		...(texto(x.auspiciador, 120) && x.auspiciador.trim()
			? { auspiciador: x.auspiciador.trim() }
			: {})
	}
	if (x.tipo === 'lugar') {
		if (!Number.isInteger(x.puesto) || (x.puesto as number) < 1 || (x.puesto as number) > 5)
			throw new Error('El lugar de un premio debe estar entre 1 y 5.')
		return { ...base, tipo: 'lugar', puesto: x.puesto as number }
	}
	if (x.tipo !== 'bono') throw new Error('El tipo de un premio no es válido.')
	const comunas = Array.isArray(x.comunas) ? x.comunas : []
	if (comunas.length > 40 || !comunas.every((c) => texto(c, 60)))
		throw new Error('Las comunas del bono no son válidas.')
	return {
		...base,
		tipo: 'bono',
		comunas: (comunas as string[]).map((c) => c.trim()).filter(Boolean),
		...(texto(x.distribuidora, 60) && x.distribuidora.trim()
			? { distribuidora: x.distribuidora.trim() }
			: {})
	}
}

/** Hitos presentes que están en desorden. */
export function erroresDeOrden(hitos: Hitos): string[] {
	return ORDEN.filter(([a, b]) => hitos[a] && hitos[b] && hitos[a]! > hitos[b]!).map(
		([a, b]) => `"${HITOS[a]}" no puede ser posterior a "${HITOS[b]}".`
	)
}

/** Mueve un plazo en días y conserva su hora local. `conSiguientes` arrastra también los posteriores. */
export function moverHito(hitos: Hitos, k: Hito, dias: number, conSiguientes = false): Hitos {
	const nuevos = { ...hitos }
	const i = CLAVES_HITO.indexOf(k)
	for (const h of conSiguientes ? CLAVES_HITO.slice(i) : [k]) {
		if (!hitos[h]) continue
		const [dia, hora] = aLocal(new Date(hitos[h]!)).split('T')
		// Al adelantar el reloj no existen las 00:00: ese día se usa la 01:00 y luego se recupera.
		const original = hora === '01:00' && !desdeLocal(`${dia}T00:00`) ? '00:00' : hora
		const destino = sumarDias(dia, dias)
		const instante = desdeLocal(`${destino}T${original}`) ?? desdeLocal(`${destino}T01:00`)
		if (instante) nuevos[h] = instante.toISOString()
	}
	return nuevos
}

/** Coherencia de la lista de premios (PRE-2). */
export function erroresDePremios(premios: Premio[]): string[] {
	const errores: string[] = []
	const puestos = premios.filter((p) => p.tipo === 'lugar').map((p) => p.puesto!)
	if (new Set(puestos).size !== puestos.length) errores.push('Hay dos premios para el mismo lugar.')
	const visibles = premios
		.filter((p) => p.tipo === 'lugar' && p.estado !== 'borrador')
		.map((p) => p.puesto!)
	for (const n of visibles)
		if (n > 1 && !visibles.includes(n - 1))
			errores.push(`No se puede anunciar el ${n}.º lugar sin el ${n - 1}.º.`)
	for (const p of premios)
		if ((p.estado === 'confirmado' || p.estado === 'sorpresa') && !p.nombre)
			errores.push(`Falta el nombre del premio: ${etiquetaPremio(p)}.`)
	return errores
}

/** Lo que falta para activar una edición (ADM-2). */
export function faltaParaActivar(c: Contenido, basesVersion: number | null): string[] {
	const falta = CLAVES_HITO.filter((k) => !c.hitos[k]).map(
		(k) => `Falta la fecha de "${HITOS[k]}".`
	)
	falta.push(...erroresDeOrden(c.hitos), ...erroresDePremios(c.premios))
	if (!c.premios.some((p) => p.tipo === 'lugar' && p.puesto === 1 && p.estado === 'confirmado'))
		falta.push('El premio del 1.er lugar debe estar confirmado.')
	if (!basesVersion) falta.push('Falta publicar las bases.')
	return falta
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Reglas para modificar una edición que ya está activa.
 * `requiereMotivo` indica cambios permitidos que deben quedar justificados.
 */
export function revisarCambio(
	antes: Contenido,
	despues: Contenido,
	ahora: Date
): { errores: string[]; requiereMotivo: boolean } {
	const errores = [
		...CLAVES_HITO.filter((k) => !despues.hitos[k]).map((k) => `Falta la fecha de "${HITOS[k]}".`),
		...erroresDeOrden(despues.hitos),
		...erroresDePremios(despues.premios)
	]
	const vencio = (k: Hito) => !!antes.hitos[k] && ahora.toISOString() >= antes.hitos[k]!
	let requiereMotivo = !igual(antes.hitos, despues.hitos)

	if (!igual(antes.parametros, despues.parametros)) {
		requiereMotivo = true
		if (vencio('inicioCompetencia'))
			errores.push(
				'Los parámetros de cálculo no se pueden cambiar desde el inicio de la competencia.'
			)
	}
	// Moverlos al futuro una vez vencidos reabriría reglas que ya quedaron fijas.
	for (const k of ['inicioCompetencia', 'cierreConsumos'] as const)
		if (vencio(k) && despues.hitos[k] && despues.hitos[k]! > ahora.toISOString())
			errores.push(`"${HITOS[k]}" ya pasó y no se puede mover al futuro.`)

	const cerrada = vencio('cierreConsumos')
	for (const p of antes.premios) {
		const q = despues.premios.find((x) => x.id === p.id)
		const anunciado = p.estado === 'confirmado' || p.estado === 'sorpresa'
		if (anunciado) {
			if (!q || q.estado === 'borrador' || q.estado === 'porConfirmar')
				errores.push(`El premio ya anunciado no se puede quitar: ${etiquetaPremio(p)}.`)
			else if (p.estado === 'confirmado' && q.estado === 'sorpresa')
				errores.push(`Un premio confirmado no puede volver a ser sorpresa: ${etiquetaPremio(p)}.`)
			else if (q.tipo !== p.tipo || q.puesto !== p.puesto)
				errores.push(`No se puede cambiar el lugar de un premio anunciado: ${etiquetaPremio(p)}.`)
			else if (!igual({ ...p, estado: 0 }, { ...q, estado: 0 })) requiereMotivo = true
		} else if (p.estado === 'porConfirmar' && (!q || q.estado === 'borrador')) requiereMotivo = true
	}
	if (cerrada)
		for (const q of despues.premios) {
			const p = antes.premios.find((x) => x.id === q.id)
			if (q.estado !== 'borrador' && (!p || p.estado === 'borrador'))
				errores.push(`El plazo para agregar premios ya cerró: ${etiquetaPremio(q)}.`)
		}
	return { errores, requiereMotivo }
}

export function premiosPublicos(premios: Premio[]): PremioPublico[] {
	return premios
		.filter((p) => p.estado !== 'borrador')
		.map((p) =>
			p.estado === 'confirmado'
				? p
				: {
						id: p.id,
						tipo: p.tipo,
						estado: p.estado,
						...(p.puesto ? { puesto: p.puesto } : {})
					}
		)
}

// ───────────── Punto de partida ─────────────

/** Plazos publicados en /rules/2026, en hora local. */
const REFERENCIA_2026: Record<Hito, string> = {
	lanzamiento: '06-08T10:00',
	cierreConsultas: '06-29T18:00',
	cierreInscripcion: '07-17T10:00',
	capacitacion: '07-24T10:00',
	cierreAutorizacion: '07-31T23:59',
	cierrePlan: '07-31T23:59',
	inicioCompetencia: '08-01T00:00',
	finCompetencia: '09-30T23:59',
	cierreConsumos: '10-31T23:59',
	publicacionRanking: '11-04T12:00',
	premiacion: '11-11T12:00'
}

export function contenidoInicial(anio: number): Contenido {
	return {
		hitos: Object.fromEntries(
			CLAVES_HITO.map((k) => [k, desdeLocal(`${anio}-${REFERENCIA_2026[k]}`)!.toISOString()])
		),
		feriados: feriadosFijos(anio),
		parametros: {
			diasPeriodo: 31,
			ajustePorDias: 'soloBase',
			excluirGanadores: true,
			capacitacionObligatoria: false,
			publicarNegativos: true
		},
		premios: [
			{
				id: 'lugar-1',
				tipo: 'lugar',
				puesto: 1,
				nombre: '',
				descripcion: '',
				estado: 'porConfirmar'
			}
		],
		auspiciadores: []
	}
}

/** Copia una edición a otro año: mismas fechas y horas locales, y premios por confirmar. */
export function copiarContenido(c: Contenido, anio: number): Contenido {
	const hitos: Hitos = {}
	for (const k of CLAVES_HITO) {
		if (!c.hitos[k]) continue
		const nuevo = desdeLocal(`${anio}${aLocal(new Date(c.hitos[k]!)).slice(4)}`)
		if (nuevo) hitos[k] = nuevo.toISOString()
	}
	return {
		...c,
		hitos,
		feriados: feriadosFijos(anio),
		premios: c.premios.map((p) => ({
			...p,
			estado: p.tipo === 'lugar' && p.puesto === 1 ? 'porConfirmar' : 'borrador'
		}))
	}
}
