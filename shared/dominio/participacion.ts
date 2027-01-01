import type { EdicionPublica, Hito } from './edicion.ts'

// ───────────── Establecimientos ─────────────

export const COMUNAS = [
	'Algarrobo',
	'Cabildo',
	'Calle Larga',
	'Cartagena',
	'Casablanca',
	'Catemu',
	'Concón',
	'El Quisco',
	'El Tabo',
	'Hijuelas',
	'Isla de Pascua',
	'Juan Fernández',
	'La Calera',
	'La Cruz',
	'La Ligua',
	'Limache',
	'Llay-Llay',
	'Los Andes',
	'Nogales',
	'Olmué',
	'Panquehue',
	'Papudo',
	'Petorca',
	'Puchuncaví',
	'Putaendo',
	'Quillota',
	'Quilpué',
	'Quintero',
	'Rinconada',
	'San Antonio',
	'San Esteban',
	'San Felipe',
	'Santa María',
	'Santo Domingo',
	'Valparaíso',
	'Villa Alemana',
	'Viña del Mar',
	'Zapallar'
]

export const normalizar = (t: string) =>
	t
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim()

const ALIAS: Record<string, string> = {
	calera: 'La Calera',
	llaillay: 'Llay-Llay',
	llayllay: 'Llay-Llay'
}

/** Nombre oficial de una comuna de la región, o null si no pertenece a ella. */
export function comunaDeLaRegion(t: string): string | null {
	const n = normalizar(t)
	return COMUNAS.find((c) => normalizar(c) === n) ?? ALIAS[n.replaceAll(' ', '')] ?? null
}

export interface Establecimiento {
	rbd: number
	nombre: string
	comuna: string
}

/** Lee un CSV separado por `;` o `,`, con comillas opcionales. */
export function leerCsv(texto: string): string[][] {
	const t = texto.replace(/^\uFEFF/, '')
	const cabecera = t.slice(0, t.search(/\r?\n|$/))
	const sep = cabecera.split(';').length >= cabecera.split(',').length ? ';' : ','
	const filas: string[][] = []
	let fila: string[] = []
	let celda = ''
	let comillas = false
	for (let i = 0; i < t.length; i++) {
		const c = t[i]
		if (comillas) {
			if (c !== '"') celda += c
			else if (t[i + 1] === '"') celda += t[i++]
			else comillas = false
		} else if (c === '"' && !celda) comillas = true
		else if (c === sep || c === '\n') {
			fila.push(celda.trim())
			celda = ''
			if (c === '\n') {
				filas.push(fila)
				fila = []
			}
		} else celda += c
	}
	if (celda || fila.length) filas.push([...fila, celda.trim()])
	return filas.filter((f) => f.some(Boolean))
}

/**
 * Extrae los establecimientos de un CSV del Mineduc (RBD, NOM_RBD, NOM_COM_RBD, COD_REG_RBD)
 * o de uno simple (rbd, nombre, comuna). Omite otras regiones y avisa las filas con problemas.
 */
export function leerDirectorio(csv: string): {
	lista: Establecimiento[]
	errores: string[]
	omitidas: number
} {
	const [cabecera, ...filas] = leerCsv(csv)
	const columna = (...nombres: string[]) =>
		(cabecera ?? []).findIndex((c) => nombres.includes(normalizar(c)))
	const [iRbd, iNombre, iComuna, iRegion, iEstado] = [
		columna('rbd'),
		columna('nom rbd', 'nombre', 'establecimiento'),
		columna('nom com rbd', 'comuna'),
		columna('cod reg rbd'),
		columna('estado estab')
	]
	if (iRbd < 0 || iNombre < 0 || iComuna < 0)
		throw new Error('El archivo necesita las columnas RBD, nombre y comuna.')
	const errores: string[] = []
	const lista = new Map<number, Establecimiento>()
	let omitidas = 0
	filas.forEach((f, i) => {
		const otraRegion = iRegion >= 0 && f[iRegion] !== '5'
		// En el directorio del Mineduc, 1 es un establecimiento en funcionamiento.
		if (otraRegion || (iEstado >= 0 && f[iEstado] !== '1')) return void omitidas++
		const rbd = Number(f[iRbd])
		const comuna = comunaDeLaRegion(f[iComuna] ?? '')
		const nombre = f[iNombre] ?? ''
		if (!comuna && iRegion < 0) return void omitidas++
		if (!Number.isInteger(rbd) || rbd <= 0 || !nombre || !comuna || nombre.length > 160)
			errores.push(`Fila ${i + 2}: revisa el RBD, el nombre y la comuna.`)
		else if (lista.has(rbd)) errores.push(`Fila ${i + 2}: el RBD ${rbd} está repetido.`)
		else lista.set(rbd, { rbd, nombre, comuna })
	})
	return { lista: [...lista.values()], errores, omitidas }
}

// ───────────── Inscripción ─────────────

export interface DatosInscripcion {
	basica: boolean
	media: boolean
	matricula: number | null
	superficie: number | null
	distribuidora: string
	suministros: string[]
	condiciones: string
	direccion: { nombre: string; cargo: string; correo: string }
	aceptaBases: boolean
}

export const inscripcionVacia = (): DatosInscripcion => ({
	basica: false,
	media: false,
	matricula: null,
	superficie: null,
	distribuidora: '',
	suministros: [],
	condiciones: '',
	direccion: { nombre: '', cargo: 'Director(a)', correo: '' },
	aceptaBases: false
})

export const ESTADOS_INSCRIPCION = [
	'borrador',
	'enviada',
	'admitida',
	'observada',
	'rechazada'
] as const
export type EstadoInscripcion = (typeof ESTADOS_INSCRIPCION)[number]
export type EstadoAutorizacion = 'pendiente' | 'solicitada' | 'firmada' | 'declinada'

/** Salida del concurso. La pide el colegio o la decide la organización. */
export interface Baja {
	tipo: 'retirada' | 'descalificada'
	motivo: string
	en: string
}

/** Documento `participaciones/{anio}_{rbd}`. No lleva cifras de energía ni datos de contacto. */
export interface Participacion {
	anio: number
	rbd: number
	nombre: string
	comuna: string
	responsable: string
	miembros: string[]
	inscripcion: EstadoInscripcion
	/** Motivo de la observación o del rechazo vigente. */
	motivo: string | null
	/** Hasta cuándo se puede corregir una inscripción observada. */
	corregirHasta: string | null
	autorizacion: EstadoAutorizacion
	plan: 'borrador' | 'entregado'
	consumos: 'borrador' | 'enviado' | 'validado' | 'observado'
	prorrogas: Partial<Record<HitoDeEntrega, string>>
	/** Instante de cada entrega. */
	entregas: Partial<Record<HitoDeEntrega, string>>
	baja: Baja | null
	revision: number
}

export const HITOS_DE_ENTREGA = [
	'cierreInscripcion',
	'cierreAutorizacion',
	'cierrePlan',
	'cierreConsumos'
] as const satisfies Hito[]
export type HitoDeEntrega = (typeof HITOS_DE_ENTREGA)[number]

export const correoValido = (c: string) =>
	c.length <= 254 && /^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/.test(c)

const PERSONALES = [
	'gmail.com',
	'hotmail.com',
	'outlook.com',
	'outlook.cl',
	'hotmail.cl',
	'yahoo.com',
	'yahoo.es',
	'live.com',
	'live.cl',
	'icloud.com'
]
export const correoPersonal = (c: string) =>
	PERSONALES.includes(c.split('@')[1]?.toLowerCase() ?? '')

/** Limpia un borrador: corrige tipos y largos, sin exigir que esté completo. */
export function leerInscripcion(x: unknown): DatosInscripcion {
	const d = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
	const dir = (
		typeof d.direccion === 'object' && d.direccion !== null ? d.direccion : {}
	) as Record<string, unknown>
	const texto = (v: unknown, max: number) => {
		if (v === undefined || v === null) return ''
		if (typeof v !== 'string' || v.length > max) throw new Error('Un campo es demasiado largo.')
		return v.trim()
	}
	const entero = (v: unknown, nombre: string) => {
		if (v === null || v === undefined || v === '') return null
		if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 1_000_000)
			throw new Error(`${nombre} debe ser un número entero mayor que 0.`)
		return v as number
	}
	const s = Array.isArray(d.suministros) ? d.suministros : []
	if (s.length > 20) throw new Error('Se pueden declarar hasta 20 suministros.')
	return {
		basica: d.basica === true,
		media: d.media === true,
		matricula: entero(d.matricula, 'La matrícula'),
		superficie: entero(d.superficie, 'La superficie'),
		distribuidora: texto(d.distribuidora, 60),
		suministros: [...new Set(s.map((v) => texto(v, 40)).filter(Boolean))],
		condiciones: texto(d.condiciones, 1000),
		direccion: {
			nombre: texto(dir.nombre, 120),
			cargo: texto(dir.cargo, 120),
			correo: texto(dir.correo, 254).toLowerCase()
		},
		aceptaBases: d.aceptaBases === true
	}
}

export function faltaParaEnviar(d: DatosInscripcion, correoDocente: string): string[] {
	const falta: string[] = []
	if (!d.basica && !d.media) falta.push('Indica si imparten educación básica, media o ambas.')
	if (!d.distribuidora) falta.push('Indica la distribuidora eléctrica.')
	if (!d.direccion.nombre) falta.push('Escribe el nombre de quien dirige el establecimiento.')
	if (!d.direccion.cargo) falta.push('Escribe el cargo de quien dirige el establecimiento.')
	if (!correoValido(d.direccion.correo)) falta.push('Escribe un correo válido de dirección.')
	else if (d.direccion.correo === correoDocente.toLowerCase())
		falta.push('El correo de dirección debe ser distinto al tuyo.')
	if (!d.aceptaBases) falta.push('Acepta las bases del concurso.')
	return falta
}

/** Plazo que rige para un colegio, considerando su prórroga. */
export const plazoDe = (
	e: Pick<EdicionPublica, 'hitos'>,
	p: Pick<Participacion, 'prorrogas'> | null,
	h: HitoDeEntrega
) => {
	const general = e.hitos[h] ?? ''
	const propio = p?.prorrogas[h] ?? ''
	return propio > general ? propio : general
}

export const inscripcionAbierta = (e: EdicionPublica, ahora: Date) =>
	e.estado === 'activa' &&
	ahora.toISOString() >= (e.hitos.lanzamiento ?? '9') &&
	ahora.toISOString() <= (e.hitos.cierreInscripcion ?? '')

/** Admitida y sin baja: aparece en la comparación y puede avanzar en el concurso. */
export const participa = (p: Pick<Participacion, 'inscripcion' | 'baja'>) =>
	p.inscripcion === 'admitida' && !p.baja

export const bloqueoPorBaja = (p: Pick<Participacion, 'baja'>): string | null =>
	p.baja
		? p.baja.tipo === 'retirada'
			? 'Este establecimiento se retiró del concurso.'
			: 'Este establecimiento fue descalificado.'
		: null

/** Solo se retira lo que ya se envió: un borrador se descarta y un rechazo ya está fuera. */
export const sePuedeRetirar = (e: EdicionPublica, p: Participacion) =>
	e.estado === 'activa' && !p.baja && ['enviada', 'observada', 'admitida'].includes(p.inscripcion)

/** Explica por qué no se puede enviar ahora, o null si se puede. */
export function bloqueoDeEnvio(e: EdicionPublica, p: Participacion, ahora: Date): string | null {
	if (e.estado !== 'activa') return 'Esta edición no está activa.'
	if (p.baja) return bloqueoPorBaja(p)
	if (p.inscripcion !== 'borrador' && p.inscripcion !== 'observada')
		return 'La inscripción ya fue enviada.'
	const t = ahora.toISOString()
	if (t < (e.hitos.lanzamiento ?? '9')) return 'La inscripción todavía no comienza.'
	const plazo = plazoDe(e, p, 'cierreInscripcion')
	const limite =
		p.inscripcion === 'observada' && p.corregirHasta && p.corregirHasta > plazo
			? p.corregirHasta
			: plazo
	return t > limite ? 'El plazo de inscripción ya terminó.' : null
}

export function bloqueoDeFirma(e: EdicionPublica, p: Participacion, ahora: Date): string | null {
	if (e.estado !== 'activa') return 'Esta edición no está activa.'
	if (p.baja) return bloqueoPorBaja(p)
	if (p.autorizacion === 'firmada') return 'La autorización ya está firmada.'
	if (!['enviada', 'admitida', 'observada'].includes(p.inscripcion))
		return 'Primero envía la inscripción.'
	return ahora.toISOString() > plazoDe(e, p, 'cierreAutorizacion')
		? 'El plazo para firmar la autorización ya terminó.'
		: null
}

// ───────────── Autorización ─────────────

export const VERSION_AUTORIZACION = 1
export const textoAutorizacion = (d: {
	anio: number
	nombre: string
	comuna: string
	docente: string
}) =>
	`Autorizo la participación de ${d.nombre}, de la comuna de ${d.comuna}, en el concurso #EnergyChallenge ${d.anio}, organizado por la Seremi de Energía de la Región de Valparaíso.

Conozco que ${d.docente} actuará como profesor(a) guía y representará al establecimiento ante la organización.

El establecimiento se compromete a:

- Facilitar la elaboración y ejecución de su plan de acción energético.
- Entregar las boletas de electricidad que respaldan sus consumos.
- Resguardar la seguridad de estudiantes y docentes, sin que estudiantes manipulen instalaciones eléctricas.
- Cumplir las bases del concurso.

Los consumos del establecimiento serán visibles solo para él y para la organización. El ranking publicará únicamente su porcentaje de ahorro.`

// ───────────── Cumplimiento (spec 09) ─────────────

export const COMPONENTES = {
	inscripcion: 'Inscripción',
	autorizacion: 'Autorización de dirección',
	plan: 'Plan de acción',
	fechas: 'Fechas clave',
	avance: 'Avance del plan',
	reporte: 'Reporte de resultados'
} as const
export type Componente = keyof typeof COMPONENTES

export interface Cumplimiento {
	rbd: number
	nombre: string
	comuna: string
	componentes: Record<Componente, number>
	total: number
}

export function calcularCumplimiento(
	p: Participacion,
	e: Pick<EdicionPublica, 'hitos'>,
	avance = 0,
	capitulos = 0
): Cumplimiento {
	const aTiempo = HITOS_DE_ENTREGA.filter(
		(h) => p.entregas[h] && p.entregas[h]! <= plazoDe(e, p, h)
	).length
	const componentes: Record<Componente, number> = {
		inscripcion: { borrador: 0, enviada: 50, observada: 50, admitida: 100, rechazada: 0 }[
			p.inscripcion
		],
		autorizacion: { pendiente: 0, solicitada: 50, declinada: 0, firmada: 100 }[p.autorizacion],
		plan: p.plan === 'entregado' ? 100 : Math.min(capitulos, 3) * 25,
		fechas: (aTiempo / HITOS_DE_ENTREGA.length) * 100,
		avance,
		reporte: { borrador: 0, enviado: 50, observado: 50, validado: 100 }[p.consumos]
	}
	const valores = Object.values(componentes)
	return {
		rbd: p.rbd,
		nombre: p.nombre,
		comuna: p.comuna,
		componentes,
		total: valores.reduce((a, b) => a + b, 0) / valores.length
	}
}

// ───────────── Recordatorios ─────────────

const HORA = 3_600_000
const TRAMOS = [
	['6h', 6 * HORA],
	['2d', 48 * HORA],
	['7d', 168 * HORA]
] as const

export interface Recordatorio {
	hito: HitoDeEntrega
	tramo: string
	plazo: string
}

/** Recordatorios que corresponden ahora. Solo mira las etapas que ya existen en la app. */
export function recordatorios(e: EdicionPublica, p: Participacion, ahora: Date): Recordatorio[] {
	if (p.baja) return []
	const pendientes: HitoDeEntrega[] = []
	if (p.inscripcion === 'borrador') pendientes.push('cierreInscripcion')
	if (['enviada', 'admitida', 'observada'].includes(p.inscripcion) && p.autorizacion !== 'firmada')
		pendientes.push('cierreAutorizacion')
	return pendientes.flatMap((hito) => {
		const plazo = plazoDe(e, p, hito)
		const resta = Date.parse(plazo) - ahora.getTime()
		const tramo = resta > 0 && TRAMOS.find(([, ms]) => resta <= ms)
		return tramo ? [{ hito, tramo: tramo[0], plazo }] : []
	})
}

// ───────────── Panel del colegio ─────────────

export type EstadoEtapa =
	| 'pendiente'
	| 'enCurso'
	| 'enRevision'
	| 'corregir'
	| 'lista'
	| 'vencida'
	| 'proximamente'

export interface Etapa {
	clave: 'inscripcion' | 'autorizacion' | 'capacitacion' | 'plan' | 'ejecucion' | 'boletas'
	nombre: string
	estado: EstadoEtapa
	plazo?: string
}

/** Las seis etapas del concurso. Las que aún no existen en la app aparecen como próximas. */
export function etapas(e: EdicionPublica, p: Participacion, ahora: Date): Etapa[] {
	const t = ahora.toISOString()
	const firma = plazoDe(e, p, 'cierreAutorizacion')
	const inscripcion = (): EstadoEtapa => {
		if (p.inscripcion === 'admitida') return 'lista'
		if (p.inscripcion === 'enviada') return 'enRevision'
		if (p.inscripcion === 'rechazada') return 'vencida'
		if (bloqueoDeEnvio(e, p, ahora)) return 'vencida'
		return p.inscripcion === 'observada' ? 'corregir' : 'enCurso'
	}
	const autorizacion = (): EstadoEtapa => {
		if (p.autorizacion === 'firmada') return 'lista'
		if (t > firma) return 'vencida'
		if (p.autorizacion === 'declinada') return 'corregir'
		return p.autorizacion === 'solicitada' ? 'enCurso' : 'pendiente'
	}
	return [
		{
			clave: 'inscripcion',
			nombre: 'Inscripción',
			estado: inscripcion(),
			plazo:
				(p.inscripcion === 'observada' && p.corregirHasta) || plazoDe(e, p, 'cierreInscripcion')
		},
		{
			clave: 'autorizacion',
			nombre: 'Autorización de dirección',
			estado: autorizacion(),
			plazo: firma
		},
		{
			clave: 'capacitacion',
			nombre: 'Capacitación',
			estado: 'proximamente',
			plazo: e.hitos.capacitacion
		},
		{
			clave: 'plan',
			nombre: 'Plan de acción',
			estado: 'proximamente',
			plazo: plazoDe(e, p, 'cierrePlan')
		},
		{
			clave: 'ejecucion',
			nombre: 'Ejecución del plan',
			estado: 'proximamente',
			plazo: e.hitos.inicioCompetencia
		},
		{
			clave: 'boletas',
			nombre: 'Reporte de boletas',
			estado: 'proximamente',
			plazo: plazoDe(e, p, 'cierreConsumos')
		}
	]
}
