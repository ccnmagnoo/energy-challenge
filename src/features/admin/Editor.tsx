import { doc, getDoc } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'
import {
	reemplazar,
	valoresDeBases,
	VARIABLES,
	type Seccion
} from '../../../shared/dominio/bases.ts'
import {
	erroresDeOrden,
	erroresDePremios,
	ESTADOS_PREMIO,
	etiquetaPremio,
	faltaParaActivar,
	revisarCambio,
	type Contenido,
	type EdicionPublica,
	type EstadoEdicion,
	type EstadoPremio,
	type Premio
} from '../../../shared/dominio/edicion.ts'
import Texto from '../bases/Texto.tsx'
import { firebase, llamar } from '../firebase.ts'
import { Titulo } from '../Portada.tsx'
import { Aviso, AvisoError, Campo, Cargando } from '../ui.tsx'
import { NOMBRE_ESTADO } from './Admin.tsx'
import Plazos from './Plazos.tsx'

const NOMBRE_ESTADO_PREMIO: Record<EstadoPremio, string> = {
	borrador: 'Borrador: nadie lo ve',
	porConfirmar: 'Por confirmar: se anuncia sin detalle',
	sorpresa: 'Sorpresa: se anuncia sin revelar qué es',
	confirmado: 'Confirmado: visible completo'
}

interface Datos {
	edicion: EdicionPublica
	contenido: Contenido
	bases: { secciones: Seccion[]; revision: number }
}

async function cargar(anio: number): Promise<Datos | null> {
	const base = doc(firebase().db, 'ediciones', String(anio))
	const [e, p, b] = await Promise.all([
		getDoc(base),
		getDoc(doc(base, 'reservado', 'premios')),
		getDoc(doc(base, 'reservado', 'bases'))
	])
	if (!e.exists()) return null
	const edicion = e.data() as EdicionPublica
	const { hitos, feriados, parametros, auspiciadores } = edicion
	return {
		edicion,
		contenido: { hitos, feriados, parametros, auspiciadores, premios: p.data()?.lista ?? [] },
		bases: b.data() as Datos['bases']
	}
}

const PESTANAS = ['Plazos', 'Premios', 'Reglas', 'Auspiciadores', 'Bases'] as const

export default function Editor({ anio, admin }: { anio: number; admin: boolean }) {
	const [datos, setDatos] = useState<Datos | null | undefined>(undefined)
	const [borrador, setBorrador] = useState<Contenido | null>(null)
	const [secciones, setSecciones] = useState<Seccion[] | null>(null)
	const [pestana, setPestana] = useState<(typeof PESTANAS)[number]>('Plazos')
	const [motivo, setMotivo] = useState('')
	const [error, setError] = useState<unknown>(null)
	const [listo, setListo] = useState('')
	const [ocupado, setOcupado] = useState(false)

	const recargar = useCallback(async () => {
		const d = await cargar(anio).catch(() => {
			throw new Error('No pudimos cargar la edición. Recarga la página.')
		})
		setDatos(d)
		setBorrador(d?.contenido ?? null)
		setSecciones(d?.bases.secciones ?? null)
		setMotivo('')
	}, [anio])
	useEffect(() => {
		recargar().catch(setError)
	}, [recargar])

	const hayCambios = !!datos && JSON.stringify(borrador) !== JSON.stringify(datos.contenido)
	const hayCambiosBases =
		!!datos && JSON.stringify(secciones) !== JSON.stringify(datos.bases.secciones)
	const pendiente = hayCambios || hayCambiosBases
	useEffect(() => {
		if (!pendiente) return
		const f = (e: BeforeUnloadEvent) => e.preventDefault()
		addEventListener('beforeunload', f)
		return () => removeEventListener('beforeunload', f)
	}, [pendiente])

	if (datos === undefined) return error ? <AvisoError error={error} /> : <Cargando />
	if (datos === null || !borrador || !secciones)
		return (
			<Aviso tipo="error">
				La edición {anio} no existe. <a href="#ediciones">Volver a ediciones</a>
			</Aviso>
		)

	const { edicion } = datos
	const bloqueada = !admin || edicion.estado === 'cerrada' || edicion.estado === 'revocada'
	const revision =
		edicion.estado === 'activa'
			? revisarCambio(datos.contenido, borrador, new Date())
			: {
					errores: [...erroresDeOrden(borrador.hitos), ...erroresDePremios(borrador.premios)],
					requiereMotivo: false
				}
	const cambiar = (c: Partial<Contenido>) => {
		setListo('')
		setBorrador({ ...borrador, ...c })
	}

	async function hacer(f: () => Promise<unknown>, mensaje: string) {
		setOcupado(true)
		setError(null)
		setListo('')
		try {
			await f()
			await recargar()
			setListo(mensaje)
			return true
		} catch (e) {
			setError(e)
			return false
		} finally {
			setOcupado(false)
		}
	}

	return (
		<>
			<p>
				<a href="#ediciones">Ediciones</a>
			</p>
			<Titulo
				estado={<span className={`estado ${edicion.estado}`}>{NOMBRE_ESTADO[edicion.estado]}</span>}
			>
				#EC {anio}
			</Titulo>
			<AvisoError error={error} />
			{listo && <Aviso tipo="ok">{listo}</Aviso>}
			{edicion.estado === 'revocada' && (
				<Aviso tipo="info">Motivo: {edicion.motivoRevocacion}</Aviso>
			)}
			{admin && !bloqueada && (
				<Estado
					datos={datos}
					pendiente={pendiente}
					ocupado={ocupado}
					alCambiar={(estado, m) =>
						void hacer(
							() => llamar('cambiarEstadoEdicion', { anio, estado, motivo: m }),
							`La edición quedó en estado "${NOMBRE_ESTADO[estado]}".`
						)
					}
				/>
			)}

			<div className="pestanas interna" role="group" aria-label="Partes de la edición">
				{PESTANAS.map((p) => (
					<button key={p} aria-pressed={pestana === p} onClick={() => setPestana(p)}>
						{p}
					</button>
				))}
			</div>

			{pestana === 'Bases' ? (
				<EditorBases
					datos={datos}
					secciones={secciones}
					cambiar={(s) => {
						setListo('')
						setSecciones(s)
					}}
					bloqueada={bloqueada}
					hayCambios={hayCambiosBases}
					ocupado={ocupado}
					guardar={() =>
						void hacer(
							() => llamar('guardarBases', { anio, secciones, revision: datos.bases.revision }),
							'Borrador de las bases guardado.'
						)
					}
					publicar={(resumen) =>
						hacer(
							() => llamar('publicarBases', { anio, resumen, revision: datos.bases.revision }),
							'Bases publicadas.'
						)
					}
					sinGuardar={hayCambios}
				/>
			) : (
				<>
					<fieldset className="panel" disabled={bloqueada || ocupado}>
						<legend className="solo-lector">{pestana}</legend>
						{pestana === 'Plazos' && (
							<>
								<Plazos c={borrador} guardados={datos.contenido.hitos} cambiar={cambiar} />
								<Lista
									etiqueta="Feriados"
									ayuda="Una fecha por línea, como 2027-10-11. Ya están los de fecha fija; agrega los trasladables y los religiosos variables."
									valores={borrador.feriados}
									cambiar={(feriados) => cambiar({ feriados })}
								/>
							</>
						)}
						{pestana === 'Premios' && <Premios c={borrador} cambiar={cambiar} />}
						{pestana === 'Reglas' && <Reglas c={borrador} cambiar={cambiar} />}
						{pestana === 'Auspiciadores' && <Auspiciadores c={borrador} cambiar={cambiar} />}
					</fieldset>
				</>
			)}

			{hayCambios && !bloqueada && pestana !== 'Bases' && (
				<section className="guardar" aria-label="Cambios sin guardar">
					{revision.errores.length > 0 && (
						<Aviso tipo="error">
							<ul>
								{revision.errores.map((e) => (
									<li key={e}>{e}</li>
								))}
							</ul>
						</Aviso>
					)}
					<div className="acciones">
						{revision.requiereMotivo && (
							<Campo
								etiqueta="Motivo del cambio"
								ayuda="La edición está activa: el motivo queda en la auditoría."
							>
								{(a) => (
									<input
										{...a}
										maxLength={500}
										value={motivo}
										onChange={(e) => setMotivo(e.target.value)}
									/>
								)}
							</Campo>
						)}
						<button
							className="boton"
							disabled={
								ocupado ||
								revision.errores.length > 0 ||
								(revision.requiereMotivo && !motivo.trim())
							}
							onClick={() =>
								void hacer(
									() =>
										llamar('guardarEdicion', {
											anio,
											contenido: borrador,
											motivo,
											revision: edicion.revision
										}),
									'Cambios guardados.'
								)
							}
						>
							Guardar cambios
						</button>
						<button
							className="boton secundario"
							disabled={ocupado}
							onClick={() => setBorrador(datos.contenido)}
						>
							Descartar
						</button>
					</div>
				</section>
			)}
		</>
	)
}

function Estado({
	datos,
	pendiente,
	ocupado,
	alCambiar
}: {
	datos: Datos
	pendiente: boolean
	ocupado: boolean
	alCambiar: (e: EstadoEdicion, motivo?: string) => void
}) {
	const [pedido, setPedido] = useState<EstadoEdicion | null>(null)
	const [motivo, setMotivo] = useState('')
	const { edicion, contenido } = datos

	if (pedido) {
		const textos = {
			activa: 'Al activarla, la edición será pública y sus cambios necesitarán un motivo.',
			cerrada: 'Una edición cerrada no se puede modificar ni volver a abrir.',
			revocada:
				'Revocar cancela el concurso de este año. El motivo será público y no se puede deshacer.',
			preparacion: ''
		}
		const titulo = { activa: 'Activar', cerrada: 'Cerrar', revocada: 'Revocar', preparacion: '' }[
			pedido
		]
		return (
			<section className="panel">
				<h2>
					¿{titulo} #EC {edicion.anio}?
				</h2>
				<p>{textos[pedido]}</p>
				{pedido === 'revocada' && (
					<Campo etiqueta="Motivo público">
						{(a) => (
							<textarea
								{...a}
								maxLength={500}
								value={motivo}
								onChange={(e) => setMotivo(e.target.value)}
							/>
						)}
					</Campo>
				)}
				<div className="acciones">
					<button
						className={pedido === 'activa' ? 'boton' : 'boton peligro'}
						disabled={ocupado || (pedido === 'revocada' && !motivo.trim())}
						onClick={() => {
							alCambiar(pedido, motivo)
							setPedido(null)
						}}
					>
						{titulo} edición
					</button>
					<button className="boton secundario" onClick={() => setPedido(null)}>
						Volver
					</button>
				</div>
			</section>
		)
	}

	if (edicion.estado === 'activa')
		return (
			<div className="acciones" style={{ marginBottom: '1rem' }}>
				<button
					className="boton secundario"
					disabled={pendiente || ocupado}
					onClick={() => setPedido('cerrada')}
				>
					Cerrar edición
				</button>
				<button
					className="boton peligro"
					disabled={pendiente || ocupado}
					onClick={() => setPedido('revocada')}
				>
					Revocar edición
				</button>
			</div>
		)

	const falta = faltaParaActivar(contenido, edicion.basesVersion)
	return (
		<section className="panel">
			<h2>{falta.length ? 'Antes de activar' : 'Lista para activar'}</h2>
			{falta.length > 0 ? (
				<ul>
					{falta.map((f) => (
						<li key={f}>{f}</li>
					))}
				</ul>
			) : (
				<p>Revisa los plazos y las bases una última vez.</p>
			)}
			<button
				className="boton"
				disabled={falta.length > 0 || pendiente || ocupado}
				onClick={() => setPedido('activa')}
			>
				Activar edición
			</button>
			{pendiente && <p className="ayuda">Guarda o descarta tus cambios para poder activar.</p>}
		</section>
	)
}

interface Parte {
	c: Contenido
	cambiar: (c: Partial<Contenido>) => void
}

/** Lista de textos, uno por línea. Conserva lo que se escribe mientras se edita. */
function Lista({
	etiqueta,
	ayuda,
	valores,
	cambiar
}: {
	etiqueta: string
	ayuda?: string
	valores: string[]
	cambiar: (v: string[]) => void
}) {
	const [texto, setTexto] = useState(valores.join('\n'))
	const partes = (t: string) =>
		t
			.split('\n')
			.map((x) => x.trim())
			.filter(Boolean)
	const ajeno = JSON.stringify(partes(texto)) !== JSON.stringify(valores)
	return (
		<Campo etiqueta={etiqueta} ayuda={ayuda}>
			{(a) => (
				<textarea
					{...a}
					value={ajeno ? valores.join('\n') : texto}
					onChange={(e) => {
						setTexto(e.target.value)
						cambiar(partes(e.target.value))
					}}
				/>
			)}
		</Campo>
	)
}

function Premios({ c, cambiar }: Parte) {
	const poner = (id: string, p: Partial<Premio>) =>
		cambiar({ premios: c.premios.map((x) => (x.id === id ? { ...x, ...p } : x)) })
	const libres = [1, 2, 3, 4, 5].filter((n) => !c.premios.some((p) => p.puesto === n))
	const agregar = (p: Pick<Premio, 'tipo' | 'puesto'>) =>
		cambiar({
			premios: [
				...c.premios,
				{
					...p,
					id: `${p.tipo}-${p.puesto ?? crypto.randomUUID().slice(0, 8)}`,
					nombre: '',
					descripcion: '',
					estado: 'borrador' as const
				}
			].sort((a, b) => (a.puesto ?? 9) - (b.puesto ?? 9))
		})
	const visto = (p: Premio) => p.estado === 'confirmado' || p.estado === 'sorpresa'
	return (
		<>
			<p>
				Solo el 1.er lugar es obligatorio. Los demás se pueden sumar según los auspiciadores, hasta
				el cierre del reporte de boletas.
			</p>
			<ol className="podio-premios">
				{[1, 2, 3, 4, 5].map((n) => {
					const p = c.premios.find((x) => x.puesto === n)
					const etiqueta = etiquetaPremio({ tipo: 'lugar', puesto: n })
					return (
						<li key={n} className={`lugar-${n} ${p ? p.estado : 'vacio'}`}>
							<span className="medalla" aria-hidden="true">
								{['🥇', '🥈', '🥉', '🏅', '🏅'][n - 1]}
							</span>
							<strong>{etiqueta}</strong>
							{p ? (
								<>
									<span>{p.nombre || 'Sin nombre'}</span>
									<span className="situacion">{NOMBRE_ESTADO_PREMIO[p.estado].split(':')[0]}</span>
								</>
							) : n === libres[0] ? (
								<button
									type="button"
									className="enlace"
									aria-label={`Agregar ${etiqueta}`}
									onClick={() => agregar({ tipo: 'lugar', puesto: n })}
								>
									Agregar
								</button>
							) : (
								<span>Sin premio</span>
							)}
						</li>
					)
				})}
			</ol>
			<p className="ayuda" role="status">
				{c.premios.filter(visto).length} de {c.premios.length} premios listos para anunciar.
			</p>
			{c.premios.map((p) => (
				<section className="item" key={p.id}>
					<h2>{etiquetaPremio(p)}</h2>
					<div className="rejilla">
						<Campo etiqueta="Estado">
							{(a) => (
								<select
									{...a}
									value={p.estado}
									onChange={(e) => poner(p.id, { estado: e.target.value as EstadoPremio })}
								>
									{ESTADOS_PREMIO.map((e) => (
										<option key={e} value={e}>
											{NOMBRE_ESTADO_PREMIO[e]}
										</option>
									))}
								</select>
							)}
						</Campo>
						<Campo etiqueta="Premio">
							{(a) => (
								<input
									{...a}
									maxLength={160}
									value={p.nombre}
									onChange={(e) => poner(p.id, { nombre: e.target.value })}
								/>
							)}
						</Campo>
						<Campo etiqueta="Auspiciador (opcional)">
							{(a) => (
								<input
									{...a}
									maxLength={120}
									value={p.auspiciador ?? ''}
									onChange={(e) => poner(p.id, { auspiciador: e.target.value })}
								/>
							)}
						</Campo>
						{p.tipo === 'bono' && (
							<Campo etiqueta="Distribuidora (opcional)">
								{(a) => (
									<input
										{...a}
										maxLength={60}
										value={p.distribuidora ?? ''}
										onChange={(e) => poner(p.id, { distribuidora: e.target.value })}
									/>
								)}
							</Campo>
						)}
					</div>
					{p.tipo === 'bono' && (
						<Lista
							etiqueta="Comunas"
							ayuda="Una por línea."
							valores={p.comunas ?? []}
							cambiar={(comunas) => poner(p.id, { comunas })}
						/>
					)}
					<Campo etiqueta="Descripción">
						{(a) => (
							<textarea
								{...a}
								maxLength={1000}
								value={p.descripcion}
								onChange={(e) => poner(p.id, { descripcion: e.target.value })}
							/>
						)}
					</Campo>
					{p.puesto !== 1 && (
						<button
							type="button"
							className="enlace"
							onClick={() => cambiar({ premios: c.premios.filter((x) => x.id !== p.id) })}
						>
							Quitar este premio
						</button>
					)}
				</section>
			))}
			<div className="acciones">
				<button
					type="button"
					className="boton secundario"
					onClick={() => agregar({ tipo: 'bono' })}
				>
					Agregar bono territorial
				</button>
			</div>
		</>
	)
}

function Reglas({ c, cambiar }: Parte) {
	const p = c.parametros
	const poner = (x: Partial<typeof p>) => cambiar({ parametros: { ...p, ...x } })
	const casilla = (
		k: 'excluirGanadores' | 'capacitacionObligatoria' | 'publicarNegativos',
		texto: string
	) => (
		<label className="interruptor">
			<input
				type="checkbox"
				role="switch"
				checked={p[k]}
				onChange={(e) => poner({ [k]: e.target.checked })}
			/>
			<span>{texto}</span>
		</label>
	)
	return (
		<>
			<p>
				La app aplicará estas reglas en las próximas entregas. Quedan fijas al comenzar la
				competencia.
			</p>
			<div className="rejilla">
				<Campo
					etiqueta="Días del periodo del concurso"
					ayuda="Se usan para obtener la línea base calculada."
				>
					{(a) => (
						<input
							{...a}
							type="number"
							min={1}
							max={92}
							value={p.diasPeriodo || ''}
							onChange={(e) => poner({ diasPeriodo: Number(e.target.value) })}
						/>
					)}
				</Campo>
				<Campo etiqueta="Promedio diario para boletas de varios meses">
					{(a) => (
						<select
							{...a}
							value={p.ajustePorDias}
							onChange={(e) => poner({ ajustePorDias: e.target.value as 'soloBase' | 'ambas' })}
						>
							<option value="soloBase">Solo en la boleta base</option>
							<option value="ambas">En la boleta base y la evaluada</option>
						</select>
					)}
				</Campo>
			</div>
			<EjemploLineaBase dias={p.diasPeriodo} />
			{casilla('excluirGanadores', 'Quien ganó el 1.er lugar antes no puede participar')}
			{casilla('capacitacionObligatoria', 'La capacitación es requisito para entregar el plan')}
			{casilla('publicarNegativos', 'El ranking incluye a colegios que aumentaron su consumo')}
		</>
	)
}

/** Muestra el efecto de los días del periodo con una boleta inventada de dos meses. */
function EjemploLineaBase({ dias }: { dias: number }) {
	const BOLETA = { dias: 60, kwh: 1200 }
	if (!Number.isInteger(dias) || dias < 1 || dias > 92) return null
	const base = Math.round((BOLETA.kwh / BOLETA.dias) * dias)
	const maximo = Math.max(BOLETA.dias, dias)
	return (
		<figure className="ejemplo">
			<figcaption>
				Ejemplo: una boleta de {BOLETA.dias} días con {BOLETA.kwh.toLocaleString('es-CL')} kWh da
				una línea base de <strong>{base.toLocaleString('es-CL')} kWh</strong> para {dias} días.
			</figcaption>
			{[
				{ texto: 'Boleta', dias: BOLETA.dias, tono: 'boletas' },
				{ texto: 'Línea base', dias, tono: 'ejecucion' }
			].map((x) => (
				<div key={x.texto} aria-hidden="true">
					<span>{x.texto}</span>
					<span className="medidor" style={{ color: `var(--t-${x.tono})` }}>
						<i style={{ width: `${(x.dias / maximo) * 100}%`, background: 'currentcolor' }} />
					</span>
					<span>{x.dias} días</span>
				</div>
			))}
		</figure>
	)
}

function Auspiciadores({ c, cambiar }: Parte) {
	const poner = (i: number, x: object) =>
		cambiar({ auspiciadores: c.auspiciadores.map((a, j) => (i === j ? { ...a, ...x } : a)) })
	return (
		<>
			{c.auspiciadores.length === 0 && <p>Todavía no hay auspiciadores en esta edición.</p>}
			{c.auspiciadores.map((a, i) => (
				<section className="item" key={i}>
					<div className="logo-auspiciador">
						{/^https:\/\/.+/.test(a.logo) ? (
							<img
								key={a.logo}
								src={a.logo}
								alt={`Logo de ${a.nombre || 'auspiciador'}`}
								onError={(e) => e.currentTarget.parentElement?.classList.add('roto')}
								onLoad={(e) => e.currentTarget.parentElement?.classList.remove('roto')}
							/>
						) : null}
						<span>{a.logo ? 'No se pudo cargar el logo' : 'Aquí se verá el logo'}</span>
					</div>
					<div className="rejilla">
						<Campo etiqueta="Nombre">
							{(p) => (
								<input
									{...p}
									maxLength={120}
									value={a.nombre}
									onChange={(e) => poner(i, { nombre: e.target.value })}
								/>
							)}
						</Campo>
						<Campo etiqueta="Sitio web">
							{(p) => (
								<input
									{...p}
									type="url"
									placeholder="https://"
									value={a.url}
									onChange={(e) => poner(i, { url: e.target.value })}
								/>
							)}
						</Campo>
						<Campo etiqueta="Dirección del logo">
							{(p) => (
								<input
									{...p}
									type="url"
									placeholder="https://"
									value={a.logo}
									onChange={(e) => poner(i, { logo: e.target.value })}
								/>
							)}
						</Campo>
					</div>
					<button
						type="button"
						className="enlace"
						onClick={() => cambiar({ auspiciadores: c.auspiciadores.filter((_, j) => j !== i) })}
					>
						Quitar {a.nombre || 'auspiciador'}
					</button>
				</section>
			))}
			<button
				type="button"
				className="boton secundario"
				onClick={() =>
					cambiar({ auspiciadores: [...c.auspiciadores, { nombre: '', url: '', logo: '' }] })
				}
			>
				Agregar auspiciador
			</button>
		</>
	)
}

function EditorBases({
	datos,
	secciones,
	cambiar,
	bloqueada,
	hayCambios,
	sinGuardar,
	ocupado,
	guardar,
	publicar
}: {
	datos: Datos
	secciones: Seccion[]
	cambiar: (s: Seccion[]) => void
	bloqueada: boolean
	hayCambios: boolean
	sinGuardar: boolean
	ocupado: boolean
	guardar: () => void
	publicar: (resumen: string) => Promise<boolean>
}) {
	const [resumen, setResumen] = useState('')
	const { edicion } = datos
	const valores = valoresDeBases(edicion)
	const poner = (i: number, x: Partial<Seccion>) =>
		cambiar(secciones.map((s, j) => (i === j ? { ...s, ...x } : s)))
	const mover = (i: number, d: number) => {
		const s = [...secciones]
		;[s[i], s[i + d]] = [s[i + d], s[i]]
		cambiar(s)
	}
	return (
		<>
			<section className="panel">
				<p>
					{edicion.basesVersion ? (
						<>
							Está publicada la versión {edicion.basesVersion}.{' '}
							<a href={`/rules/?anio=${edicion.anio}`}>Ver bases publicadas</a>
						</>
					) : (
						'Las bases todavía no están publicadas.'
					)}
				</p>
				<details>
					<summary>Cómo dar formato e insertar plazos</summary>
					<p>
						Deja una línea en blanco entre párrafos. Comienza con "- " cada punto de una lista. Usa
						**dos asteriscos** para la negrita.
					</p>
					<p>
						Estas variables se reemplazan por los valores de la edición:{' '}
						{VARIABLES.map((v) => `{${v}}`).join(', ')}.
					</p>
				</details>
			</section>
			<fieldset disabled={bloqueada || ocupado}>
				<legend className="solo-lector">Secciones de las bases</legend>
				<ol className="indice" aria-label="Índice de las bases">
					{secciones.map((s, i) => (
						<li key={s.id}>
							<button
								type="button"
								onClick={() => document.getElementById(`seccion-${s.id}`)?.scrollIntoView()}
							>
								{i + 1}. {s.titulo || 'Sin título'}
							</button>
						</li>
					))}
				</ol>
				{secciones.map((s, i) => (
					<section className="panel" key={s.id} id={`seccion-${s.id}`}>
						<Campo etiqueta="Título">
							{(a) => (
								<input
									{...a}
									maxLength={160}
									value={s.titulo}
									onChange={(e) => poner(i, { titulo: e.target.value })}
								/>
							)}
						</Campo>
						<div className="lado-a-lado">
							<Campo etiqueta="Texto">
								{(a) => (
									<textarea
										{...a}
										rows={12}
										maxLength={10000}
										value={s.texto}
										onChange={(e) => poner(i, { texto: e.target.value })}
									/>
								)}
							</Campo>
							<div>
								<p className="rotulo">Así se verá</p>
								<div className="vista">
									<Texto>{reemplazar(s.texto, valores)}</Texto>
								</div>
							</div>
						</div>
						<div className="acciones" style={{ marginTop: '.75rem' }}>
							<button
								type="button"
								className="enlace"
								disabled={i === 0}
								onClick={() => mover(i, -1)}
							>
								Subir
							</button>
							<button
								type="button"
								className="enlace"
								disabled={i === secciones.length - 1}
								onClick={() => mover(i, 1)}
							>
								Bajar
							</button>
							<button
								type="button"
								className="enlace"
								onClick={() => cambiar(secciones.filter((_, j) => j !== i))}
							>
								Quitar sección
							</button>
						</div>
					</section>
				))}
				<div className="acciones" style={{ marginBottom: '1.5rem' }}>
					<button
						type="button"
						className="boton secundario"
						onClick={() =>
							cambiar([
								...secciones,
								{ id: `s-${crypto.randomUUID().slice(0, 8)}`, titulo: '', texto: '' }
							])
						}
					>
						Agregar sección
					</button>
				</div>
			</fieldset>
			{!bloqueada && (
				<section className="guardar" aria-label="Guardar o publicar las bases">
					{hayCambios ? (
						<div className="acciones">
							<button className="boton" disabled={ocupado} onClick={guardar}>
								Guardar borrador
							</button>
							<button
								className="boton secundario"
								disabled={ocupado}
								onClick={() => cambiar(datos.bases.secciones)}
							>
								Descartar
							</button>
						</div>
					) : (
						<div className="acciones">
							{!!edicion.basesVersion && (
								<Campo etiqueta="Qué cambió" ayuda="Se mostrará junto a la nueva versión.">
									{(a) => (
										<input
											{...a}
											maxLength={500}
											value={resumen}
											onChange={(e) => setResumen(e.target.value)}
										/>
									)}
								</Campo>
							)}
							<button
								className="boton"
								disabled={ocupado || sinGuardar || (!!edicion.basesVersion && !resumen.trim())}
								onClick={() => void publicar(resumen).then((ok) => ok && setResumen(''))}
							>
								Publicar versión {(edicion.basesVersion ?? 0) + 1}
							</button>
							{sinGuardar && (
								<p className="ayuda">Guarda antes los cambios de las otras pestañas.</p>
							)}
						</div>
					)}
				</section>
			)}
		</>
	)
}
