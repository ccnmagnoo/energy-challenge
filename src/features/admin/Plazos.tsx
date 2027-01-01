import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import {
	CLAVES_HITO,
	HITOS,
	moverHito,
	type Contenido,
	type Hito,
	type Hitos
} from '../../../shared/dominio/edicion.ts'
import {
	aLocal,
	desdeLocal,
	diasEntre,
	esHabil,
	formatoCorto,
	formatoFecha,
	siguienteHabil,
	sumarDias
} from '../../../shared/dominio/fechas.ts'
import { Campo } from '../ui.tsx'

/** Delimitan la competencia; no son plazos de entrega. */
const SIN_AJUSTE: Hito[] = ['inicioCompetencia', 'finCompetencia']

/** El color de la etapa a la que pertenece cada plazo (specs/10-diseno). */
const TONO_HITO: Record<Hito, string> = {
	lanzamiento: 'inscripcion',
	cierreConsultas: 'inscripcion',
	cierreInscripcion: 'inscripcion',
	capacitacion: 'capacitacion',
	cierreAutorizacion: 'autorizacion',
	cierrePlan: 'plan',
	inicioCompetencia: 'ejecucion',
	finCompetencia: 'ejecucion',
	cierreConsumos: 'boletas',
	publicacionRanking: 'fechas',
	premiacion: 'fechas'
}

const diaDe = (iso: string) => aLocal(new Date(iso)).slice(0, 10)
const plural = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`
const nombreMes = (dia: string, largo = false) =>
	new Intl.DateTimeFormat('es-CL', {
		timeZone: 'UTC',
		month: largo ? 'long' : 'short',
		...(largo ? { year: 'numeric' } : {})
	}).format(new Date(`${dia}T00:00:00Z`))
const mesSiguiente = (mes: string, n: number) => {
	const d = new Date(`${mes}-01T00:00:00Z`)
	d.setUTCMonth(d.getUTCMonth() + n)
	return d.toISOString().slice(0, 7)
}

/** Meses completos que cubren todos los plazos. */
function escala(hitos: Hitos) {
	const dias = Object.values(hitos).map(diaDe).sort()
	if (!dias.length) return null
	const desde = `${dias[0].slice(0, 7)}-01`
	const hasta = `${mesSiguiente(dias.at(-1)!.slice(0, 7), 1)}-01`
	const largo = diasEntre(desde, hasta) - 1
	const meses: { dia: string; en: number }[] = []
	for (let m = desde; m < hasta; m = `${mesSiguiente(m.slice(0, 7), 1)}-01`)
		meses.push({ dia: m, en: diasEntre(desde, m) / largo })
	return { desde, largo, meses }
}

const distancia = (dias: number) =>
	dias === 0 ? 'Mismo día' : dias > 0 ? `+${plural(dias)}` : `${plural(-dias)} antes`

export default function Plazos({
	c,
	guardados,
	cambiar
}: {
	c: Contenido
	guardados: Hitos
	cambiar: (c: Partial<Contenido>) => void
}) {
	const [abierto, setAbierto] = useState<Hito | null>(null)
	const [juntos, setJuntos] = useState(false)
	// Durante el arrastre se calcula desde las fechas iniciales y la escala queda quieta.
	const [inicial, setInicial] = useState<Hitos | null>(null)

	const { hitos } = c
	const eje = escala(inicial ?? hitos)
	const base = inicial ?? hitos
	const llevar = (k: Hito, dia: string) =>
		cambiar({ hitos: moverHito(base, k, diasEntre(diaDe(base[k]!), dia), juntos) })
	const tomar = () => {
		setInicial(hitos)
		const soltar = () => {
			setInicial(null)
			removeEventListener('pointerup', soltar)
			removeEventListener('pointercancel', soltar)
		}
		addEventListener('pointerup', soltar)
		addEventListener('pointercancel', soltar)
	}

	const entre = (a: Hito, b: Hito) =>
		hitos[a] && hitos[b] ? plural(diasEntre(diaDe(hitos[a]!), diaDe(hitos[b]!))) : '—'
	const hoy = eje ? diasEntre(eje.desde, diaDe(new Date().toISOString())) / eje.largo : -1

	return (
		<>
			<dl className="datos duraciones">
				<div>
					<dt>para inscribirse</dt>
					<dd>{entre('lanzamiento', 'cierreInscripcion')}</dd>
				</div>
				<div>
					<dt>de competencia, de inicio a término</dt>
					<dd>{entre('inicioCompetencia', 'finCompetencia')}</dd>
				</div>
				<div>
					<dt>desde el lanzamiento a la premiación</dt>
					<dd>{entre('lanzamiento', 'premiacion')}</dd>
				</div>
			</dl>
			<p>
				Arrastra un punto para cambiar su fecha, o abre la etapa para elegirla en el calendario.
				Cada barra muestra los días desde la etapa anterior. Las horas son de Chile continental.
			</p>
			<label className="casilla">
				<input type="checkbox" checked={juntos} onChange={(e) => setJuntos(e.target.checked)} />
				<span>Al mover una etapa, mover también las siguientes</span>
			</label>

			{eje && (
				<div className="meses" aria-hidden="true">
					<div>
						{eje.meses.map((m) => (
							<span key={m.dia} style={{ left: `${m.en * 100}%` }}>
								{nombreMes(m.dia)}
							</span>
						))}
					</div>
				</div>
			)}
			<ol className="cronograma">
				{CLAVES_HITO.map((k, i) => {
					const valor = hitos[k]
					const previo = CLAVES_HITO.slice(0, i).findLast((p) => hitos[p])
					const dia = valor && diaDe(valor)
					const diaPrevio = previo && diaDe(hitos[previo]!)
					const dias = dia && diaPrevio ? diasEntre(diaPrevio, dia) : null
					const local = valor ? aLocal(new Date(valor)) : ''
					const habil = local && !SIN_AJUSTE.includes(k) ? siguienteHabil(local, c.feriados) : local
					const pos = (d: string) => (eje ? (diasEntre(eje.desde, d) / eje.largo) * 100 : 0)
					const antes = guardados[k]
					const movido = !!antes && !!valor && antes !== valor
					return (
						<li
							key={k}
							className={abierto === k ? 'abierto' : undefined}
							style={{ '--tono': `var(--t-${TONO_HITO[k]})` } as CSSProperties}
						>
							<div className="fila">
								<button
									type="button"
									className="etapa"
									aria-expanded={abierto === k}
									onClick={() => setAbierto(abierto === k ? null : k)}
								>
									<span className="nombre">{HITOS[k]}</span>
									<span className="fecha">
										{valor ? formatoCorto(new Date(valor)) : 'Sin fecha: elígela aquí'}
									</span>
								</button>
								<span className={`dias ${dias !== null && dias < 0 ? 'negativo' : ''}`}>
									{dias === null ? (valor && i === 0 ? 'Partida' : '') : distancia(dias)}
								</span>
								<div className="pista">
									{eje && dia && (
										<>
											<div className="trazos" aria-hidden="true">
												{eje.meses.map((m) => (
													<i key={m.dia} className="mes" style={{ left: `${m.en * 100}%` }} />
												))}
												{hoy >= 0 && hoy <= 1 && (
													<i className="hoy" style={{ left: `${hoy * 100}%` }} />
												)}
												{diaPrevio && (
													<i
														className={dias! < 0 ? 'tramo negativo' : 'tramo'}
														style={{
															left: `${Math.min(pos(diaPrevio), pos(dia))}%`,
															width: `${Math.abs(pos(dia) - pos(diaPrevio))}%`
														}}
													/>
												)}
												{movido && (
													<i className="antes" style={{ left: `${pos(diaDe(antes))}%` }} />
												)}
											</div>
											<input
												type="range"
												min={0}
												max={eje.largo}
												value={diasEntre(eje.desde, dia)}
												aria-label={`Mover ${HITOS[k]}`}
												aria-valuetext={`${formatoFecha(new Date(valor))}${
													dias === null ? '' : `, ${distancia(dias)}`
												}`}
												onPointerDown={tomar}
												onChange={(e) => llevar(k, sumarDias(eje.desde, Number(e.target.value)))}
											/>
										</>
									)}
								</div>
							</div>
							{movido && (
								<p className="ayuda">
									Antes: {formatoCorto(new Date(antes))}.{' '}
									<button
										type="button"
										className="enlace"
										aria-label={`Volver a la fecha anterior de ${HITOS[k]}`}
										onClick={() => cambiar({ hitos: { ...hitos, [k]: antes } })}
									>
										Volver a esa fecha
									</button>
								</p>
							)}
							{habil !== local && (
								<p className="ayuda">
									Cae en fin de semana o feriado.{' '}
									<button
										type="button"
										className="enlace"
										onClick={() => llevar(k, habil.slice(0, 10))}
									>
										Mover al {formatoCorto(desdeLocal(habil) ?? new Date(valor!))}
									</button>
								</p>
							)}
							{abierto === k && (
								<Ajuste
									k={k}
									c={c}
									previo={previo}
									dias={dias}
									local={local}
									llevar={(d) => llevar(k, d)}
									fijar={(iso) => cambiar({ hitos: { ...hitos, [k]: iso } })}
								/>
							)}
						</li>
					)
				})}
			</ol>
		</>
	)
}

function Ajuste({
	k,
	c,
	previo,
	dias,
	local,
	llevar,
	fijar
}: {
	k: Hito
	c: Contenido
	previo?: Hito
	dias: number | null
	local: string
	llevar: (dia: string) => void
	fijar: (iso: string) => void
}) {
	const dia = local.slice(0, 10)
	const diaPrevio = previo && diaDe(c.hitos[previo]!)
	const referencia = dia || diaPrevio || aLocal(new Date()).slice(0, 10)
	// Sin fecha previa, el calendario asigna el final del día.
	const elegir = (d: string) => (local ? llevar(d) : fijar(desdeLocal(`${d}T23:59`)!.toISOString()))
	return (
		<div className="ajuste">
			<Calendario
				k={k}
				c={c}
				dia={dia}
				diaPrevio={diaPrevio}
				mesInicial={referencia.slice(0, 7)}
				elegir={elegir}
			/>
			<div>
				{dias !== null && (
					<Campo etiqueta={`Días desde "${HITOS[previo!]}"`}>
						{(a) => (
							<Exacto
								{...a}
								type="number"
								valor={String(dias)}
								confirmar={(v) => {
									const n = Number(v)
									if (!v || !Number.isInteger(n) || Math.abs(n) > 366) return false
									llevar(sumarDias(diaPrevio!, n))
									return true
								}}
							/>
						)}
					</Campo>
				)}
				{local && (
					<div className="pasos" role="group" aria-label="Mover por días">
						{[-7, -1, 1, 7].map((n) => (
							<button
								key={n}
								type="button"
								className="boton secundario"
								aria-label={`${n > 0 ? 'Sumar' : 'Restar'} ${plural(Math.abs(n))}`}
								onClick={() => llevar(sumarDias(dia, n))}
							>
								{n > 0 ? `+${n}` : `−${-n}`}
							</button>
						))}
					</div>
				)}
				<Campo etiqueta="Fecha y hora exactas">
					{(a) => (
						<Exacto
							{...a}
							type="datetime-local"
							valor={local}
							confirmar={(v) => {
								const d = desdeLocal(v)
								const anios = Math.abs(Number(v.slice(0, 4)) - Number(referencia.slice(0, 4)))
								if (!d || anios > 1) return false
								// Un cambio de día sigue la opción de mover las etapas siguientes.
								if (local && v.slice(10) === local.slice(10)) llevar(v.slice(0, 10))
								else fijar(d.toISOString())
								return true
							}}
						/>
					)}
				</Campo>
			</div>
		</div>
	)
}

/** Entrada que se aplica al salir o con Enter, para no mover fechas mientras se escribe. */
function Exacto({
	valor,
	confirmar,
	...props
}: {
	id: string
	type: string
	valor: string
	confirmar: (v: string) => boolean
}) {
	const aplicar = (e: HTMLInputElement) => {
		if (e.value !== valor && !confirmar(e.value)) e.value = valor
	}
	return (
		<input
			{...props}
			key={valor}
			defaultValue={valor}
			onBlur={(e) => aplicar(e.currentTarget)}
			onKeyDown={(e) => e.key === 'Enter' && aplicar(e.currentTarget)}
		/>
	)
}

const FLECHAS: Record<string, number> = {
	ArrowLeft: -1,
	ArrowRight: 1,
	ArrowUp: -7,
	ArrowDown: 7
}

function Calendario({
	k,
	c,
	dia,
	diaPrevio,
	mesInicial,
	elegir
}: {
	k: Hito
	c: Contenido
	dia: string
	diaPrevio?: string
	mesInicial: string
	elegir: (dia: string) => void
}) {
	const [mes, setMes] = useState(mesInicial)
	const [foco, setFoco] = useState('')
	const caja = useRef<HTMLDivElement>(null)
	useEffect(() => {
		if (dia) setMes(dia.slice(0, 7))
	}, [dia])
	useEffect(() => {
		if (foco) caja.current?.querySelector<HTMLElement>(`[data-dia="${foco}"]`)?.focus()
	}, [foco, mes])

	const primero = `${mes}-01`
	const total = diasEntre(primero, `${mesSiguiente(mes, 1)}-01`)
	const vacios = (new Date(`${primero}T00:00:00Z`).getUTCDay() + 6) % 7
	const dias = Array.from({ length: total }, (_, i) => sumarDias(primero, i))
	const tabulable = [foco, dia].find((d) => d.startsWith(mes)) || primero

	function mover(e: KeyboardEvent, d: string) {
		if (!FLECHAS[e.key]) return
		e.preventDefault()
		const nuevo = sumarDias(d, FLECHAS[e.key])
		setMes(nuevo.slice(0, 7))
		setFoco(nuevo)
	}

	return (
		<div className="calendario" ref={caja}>
			<div className="mes-actual">
				<button
					type="button"
					aria-label="Mes anterior"
					onClick={() => setMes(mesSiguiente(mes, -1))}
				>
					‹
				</button>
				<strong aria-live="polite">{nombreMes(primero, true)}</strong>
				<button
					type="button"
					aria-label="Mes siguiente"
					onClick={() => setMes(mesSiguiente(mes, 1))}
				>
					›
				</button>
			</div>
			<div className="cuadricula" role="group" aria-label={`Fecha de ${HITOS[k]}`}>
				{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
					<span key={d} className="semana" aria-hidden="true">
						{d}
					</span>
				))}
				{dias.map((d, i) => {
					const otros = CLAVES_HITO.filter((h) => h !== k && c.hitos[h] && diaDe(c.hitos[h]!) === d)
					const libre = !esHabil(d, c.feriados)
					const clases = [
						libre && 'libre',
						diaPrevio && dia && d >= diaPrevio && d <= dia && 'tramo'
					].filter(Boolean)
					return (
						<button
							key={d}
							type="button"
							data-dia={d}
							className={clases.join(' ')}
							style={i === 0 ? { gridColumnStart: vacios + 1 } : undefined}
							tabIndex={d === tabulable ? 0 : -1}
							aria-pressed={d === dia}
							aria-label={[
								`${i + 1} de ${nombreMes(d, true)}`,
								libre && 'fin de semana o feriado',
								...otros.map((h) => HITOS[h])
							]
								.filter(Boolean)
								.join(', ')}
							title={otros.map((h) => HITOS[h]).join(', ') || undefined}
							onKeyDown={(e) => mover(e, d)}
							onClick={() => elegir(d)}
						>
							{i + 1}
							<span className="puntos" aria-hidden="true">
								{otros.map((h) => (
									<i key={h} style={{ background: `var(--t-${TONO_HITO[h]})` }} />
								))}
							</span>
						</button>
					)
				})}
			</div>
			<p className="ayuda">
				Los puntos son otras etapas. Los días tachados son fines de semana o feriados.
			</p>
		</div>
	)
}
