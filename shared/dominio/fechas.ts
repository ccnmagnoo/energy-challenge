export const ZONA = 'America/Santiago'

const partes = new Intl.DateTimeFormat('en-CA', {
	timeZone: ZONA,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23'
})

/** Instante a hora local de Chile, en el formato de `<input type="datetime-local">`. */
export function aLocal(instante: Date): string {
	const p = Object.fromEntries(partes.formatToParts(instante).map((x) => [x.type, x.value]))
	return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/**
 * Hora local de Chile (`AAAA-MM-DDTHH:mm`) a instante UTC.
 * Devuelve null si el texto no es válido o si esa hora no existe por el cambio de horario.
 */
export function desdeLocal(local: string): Date | null {
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null
	const comoUtc = Date.parse(`${local}:00Z`)
	if (Number.isNaN(comoUtc)) return null
	// Chile continental usa UTC-3 en verano y UTC-4 en invierno.
	for (const horas of [3, 4]) {
		const candidato = new Date(comoUtc + horas * 3_600_000)
		if (aLocal(candidato) === local) return candidato
	}
	return null
}

/** Feriados nacionales de fecha fija. Los trasladables se agregan a mano en cada edición. */
export function feriadosFijos(anio: number): string[] {
	return [
		'01-01',
		'05-01',
		'05-21',
		'07-16',
		'08-15',
		'09-18',
		'09-19',
		'11-01',
		'12-08',
		'12-25'
	].map((d) => `${anio}-${d}`)
}

export const esHabil = (dia: string, feriados: string[]) => {
	const semana = new Date(`${dia}T00:00:00Z`).getUTCDay()
	return semana !== 0 && semana !== 6 && !feriados.includes(dia)
}

/** Suma días a una fecha civil `AAAA-MM-DD`. */
export function sumarDias(dia: string, n: number): string {
	const d = new Date(`${dia}T00:00:00Z`)
	d.setUTCDate(d.getUTCDate() + n)
	return d.toISOString().slice(0, 10)
}

/** Días de calendario entre dos fechas civiles. Negativo si `b` es anterior. */
export const diasEntre = (a: string, b: string) =>
	Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)

/** Si cae en fin de semana o feriado, propone el siguiente día hábil a la misma hora local. */
export function siguienteHabil(local: string, feriados: string[]): string {
	const [inicio, hora] = local.split('T')
	let dia = inicio
	while (!esHabil(dia, feriados)) dia = sumarDias(dia, 1)
	return `${dia}T${hora}`
}

export function formatoFecha(instante: Date): string {
	return new Intl.DateTimeFormat('es-CL', {
		timeZone: ZONA,
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(instante)
}

export function formatoCorto(instante: Date): string {
	return new Intl.DateTimeFormat('es-CL', {
		timeZone: ZONA,
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(instante)
}
