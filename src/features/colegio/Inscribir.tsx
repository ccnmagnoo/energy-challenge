import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { EdicionPublica } from '../../../shared/dominio/edicion.ts'
import { formatoFecha } from '../../../shared/dominio/fechas.ts'
import {
	bloqueoDeEnvio,
	faltaParaEnviar,
	inscripcionAbierta,
	normalizar,
	type DatosInscripcion,
	type Establecimiento,
	type Participacion
} from '../../../shared/dominio/participacion.ts'
import { useDocumento } from '../datos.ts'
import { ErrorServidor, llamar } from '../firebase.ts'
import { Aviso, AvisoError, Campo, Cargando } from '../ui.tsx'

/** Primer paso: encontrar el establecimiento. */
export function ElegirColegio({ edicion }: { edicion: EdicionPublica }) {
	const { dato, error } = useDocumento<{ lista: Establecimiento[] }>('directorio/actual')
	const [texto, setTexto] = useState('')
	const [elegido, setElegido] = useState<Establecimiento | null>(null)
	const [ocupado, setOcupado] = useState(false)
	const [fallo, setFallo] = useState<unknown>(null)
	const [existe, setExiste] = useState(false)
	const [pedido, setPedido] = useState(false)

	const ahora = new Date()
	const abierta = inscripcionAbierta(edicion, ahora)
	if (!abierta) {
		const falta = ahora.toISOString() < (edicion.hitos.lanzamiento ?? '')
		return (
			<section className="panel">
				<h2>{falta ? 'La inscripción todavía no comienza' : 'La inscripción ya cerró'}</h2>
				<p>
					{falta
						? `Podrás inscribir a tu establecimiento desde el ${formatoFecha(new Date(edicion.hitos.lanzamiento!))}.`
						: 'Si tu establecimiento ya está inscrito, búscalo para pedir acceso.'}
				</p>
				{!falta && buscador()}
			</section>
		)
	}
	return (
		<section className="panel">
			<h2>Inscribe a tu establecimiento</h2>
			<p>Tienes plazo hasta el {formatoFecha(new Date(edicion.hitos.cierreInscripcion!))}.</p>
			{buscador()}
		</section>
	)

	function buscador() {
		if (error) return <AvisoError error={error} />
		if (dato === undefined) return <Cargando />
		const palabras = normalizar(texto).split(' ').filter(Boolean)
		const hallados =
			normalizar(texto).length < 2
				? []
				: (dato?.lista ?? []).filter((x) => {
						const t = `${x.rbd} ${normalizar(x.nombre)} ${normalizar(x.comuna)}`
						return palabras.every((w) => t.includes(w))
					})
		return (
			<>
				<AvisoError error={fallo} />
				{pedido ? (
					<Aviso tipo="ok">
						Pedimos acceso a {elegido!.nombre}. Te avisaremos por correo cuando lo aprueben.
					</Aviso>
				) : elegido ? (
					<>
						<p>
							<strong>{elegido.nombre}</strong>
							<br />
							{elegido.comuna} · RBD {elegido.rbd}
						</p>
						{existe && (
							<p>
								Este establecimiento ya tiene una inscripción. Puedes pedir acceso para participar
								en ella.
							</p>
						)}
						<div className="acciones">
							{abierta && !existe ? (
								<button
									className="boton"
									disabled={ocupado}
									onClick={() => void comenzar(elegido.rbd)}
								>
									Comenzar inscripción
								</button>
							) : (
								<button
									className="boton"
									disabled={ocupado}
									onClick={() => void pedir(elegido.rbd)}
								>
									Pedir acceso
								</button>
							)}
							<button
								className="boton secundario"
								onClick={() => {
									setElegido(null)
									setExiste(false)
									setFallo(null)
								}}
							>
								Elegir otro
							</button>
						</div>
					</>
				) : (
					<>
						<Campo etiqueta="Busca por nombre, comuna o RBD">
							{(a) => (
								<input
									{...a}
									type="search"
									value={texto}
									onChange={(e) => setTexto(e.target.value)}
								/>
							)}
						</Campo>
						<div aria-live="polite">
							{normalizar(texto).length >= 2 && hallados.length === 0 && (
								<p>
									No lo encontramos. Revisa el RBD o escribe a{' '}
									<a
										href={`mailto:EnergiaValpo@minenergia.cl?subject=${encodeURIComponent(`#EC ${edicion.anio}: no encuentro mi establecimiento`)}`}
									>
										EnergiaValpo@minenergia.cl
									</a>
									.
								</p>
							)}
							{hallados.length > 0 && (
								<ul className="resultados">
									{hallados.slice(0, 20).map((x) => (
										<li key={x.rbd}>
											<button onClick={() => setElegido(x)}>
												<strong>{x.nombre}</strong>
												<span>
													{x.comuna} · RBD {x.rbd}
												</span>
											</button>
										</li>
									))}
								</ul>
							)}
							{hallados.length > 20 && (
								<p className="ayuda">Hay {hallados.length} resultados. Escribe más para acotar.</p>
							)}
						</div>
					</>
				)}
			</>
		)
	}

	async function comenzar(rbd: number) {
		setOcupado(true)
		setFallo(null)
		try {
			await llamar('crearParticipacion', { rbd })
		} catch (e) {
			if (e instanceof ErrorServidor && /ya tiene una inscripción/.test(e.message)) setExiste(true)
			else setFallo(e)
			setOcupado(false)
		}
	}
	async function pedir(rbd: number) {
		setOcupado(true)
		setFallo(null)
		try {
			await llamar('solicitarAcceso', { rbd })
			setPedido(true)
		} catch (e) {
			setFallo(e)
		} finally {
			setOcupado(false)
		}
	}
}

/** Formulario de inscripción con guardado automático. */
export function FormularioInscripcion({
	id,
	p,
	edicion,
	inicial,
	correo,
	responsable
}: {
	id: string
	p: Participacion
	edicion: EdicionPublica
	inicial: DatosInscripcion
	correo: string
	responsable: boolean
}) {
	const [d, setD] = useState(inicial)
	const [guardado, setGuardado] = useState<'si' | 'pendiente' | 'guardando' | 'error'>('si')
	const [error, setError] = useState<unknown>(null)
	const [ocupado, setOcupado] = useState(false)
	const [intento, setIntento] = useState(false)
	const [descartar, setDescartar] = useState(false)
	const ultimo = useRef(d)
	ultimo.current = d
	const enCola = useRef<Promise<unknown>>(Promise.resolve())

	function guardar() {
		// En cola, para que una respuesta lenta no pise un guardado más nuevo.
		const tarea = enCola.current.then(async () => {
			const datos = ultimo.current
			setGuardado('guardando')
			try {
				await llamar('guardarInscripcion', { id, datos })
				if (ultimo.current === datos) setGuardado('si')
			} catch (e) {
				setGuardado('error')
				throw e
			}
		})
		enCola.current = tarea.catch(() => {})
		return tarea
	}
	useEffect(() => {
		if (d === inicial) return
		setGuardado('pendiente')
		const t = setTimeout(() => void guardar().catch(setError), 1200)
		return () => clearTimeout(t)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [d])
	useEffect(() => {
		if (guardado === 'si') return
		const f = (e: BeforeUnloadEvent) => e.preventDefault()
		addEventListener('beforeunload', f)
		return () => removeEventListener('beforeunload', f)
	}, [guardado])

	const poner = (x: Partial<DatosInscripcion>) => {
		setError(null)
		setD({ ...d, ...x })
	}
	const dir = (x: Partial<DatosInscripcion['direccion']>) =>
		poner({ direccion: { ...d.direccion, ...x } })
	const pendientes = faltaParaEnviar(
		{ ...d, direccion: { ...d.direccion, correo: d.direccion.correo.trim().toLowerCase() } },
		correo
	)
	const falta = intento ? pendientes : []
	const bloqueo = bloqueoDeEnvio(edicion, p, new Date())

	async function enviar(e: FormEvent) {
		e.preventDefault()
		setIntento(true)
		if (pendientes.length) return
		setOcupado(true)
		setError(null)
		try {
			await guardar()
			await llamar('enviarInscripcion', { id })
			scrollTo(0, 0)
		} catch (x) {
			setError(x)
			setOcupado(false)
		}
	}

	return (
		<section className="panel">
			<h2>
				{p.inscripcion === 'observada' ? 'Corrige tu inscripción' : 'Completa tu inscripción'}
			</h2>
			<p>
				{p.nombre}, {p.comuna}. Se guarda sola y puedes seguir después en otro dispositivo.
			</p>
			{p.motivo && (
				<Aviso tipo="info">
					<p>
						<strong>Qué corregir:</strong> {p.motivo}
					</p>
				</Aviso>
			)}
			<form onSubmit={enviar} noValidate>
				<fieldset disabled={ocupado}>
					<h3>Establecimiento</h3>
					<fieldset>
						<legend>Niveles que imparten</legend>
						<label className="casilla">
							<input
								type="checkbox"
								checked={d.basica}
								onChange={(e) => poner({ basica: e.target.checked })}
							/>
							<span>Educación básica</span>
						</label>
						<label className="casilla">
							<input
								type="checkbox"
								checked={d.media}
								onChange={(e) => poner({ media: e.target.checked })}
							/>
							<span>Educación media</span>
						</label>
					</fieldset>
					<div className="rejilla">
						<Numero
							etiqueta="Matrícula aproximada (opcional)"
							valor={d.matricula}
							cambiar={(matricula) => poner({ matricula })}
						/>
						<Numero
							etiqueta="Superficie en m² (opcional)"
							valor={d.superficie}
							cambiar={(superficie) => poner({ superficie })}
						/>
					</div>

					<h3>Suministro eléctrico</h3>
					<div className="rejilla">
						<Campo etiqueta="Distribuidora" ayuda="La empresa que emite la boleta de electricidad.">
							{(a) => (
								<>
									<input
										{...a}
										list="distribuidoras"
										maxLength={60}
										value={d.distribuidora}
										onChange={(e) => poner({ distribuidora: e.target.value })}
									/>
									<datalist id="distribuidoras">
										<option value="Chilquinta" />
										<option value="CGE" />
									</datalist>
								</>
							)}
						</Campo>
						<Campo
							etiqueta="Números de cliente (opcional por ahora)"
							ayuda="Uno por línea, si tienen varios medidores. Los necesitarás para reportar las boletas."
						>
							{(a) => (
								<textarea
									{...a}
									rows={3}
									value={d.suministros.join('\n')}
									onChange={(e) => poner({ suministros: e.target.value.split('\n') })}
								/>
							)}
						</Campo>
					</div>
					<Campo
						etiqueta="Paneles solares u obras importantes (opcional)"
						ayuda="Cuéntanos si tienen paneles o si hubo ampliaciones, cierres o cambios de equipos desde el año pasado. Pueden afectar la comparación."
					>
						{(a) => (
							<textarea
								{...a}
								rows={3}
								maxLength={1000}
								value={d.condiciones}
								onChange={(e) => poner({ condiciones: e.target.value })}
							/>
						)}
					</Campo>

					<h3>Dirección del establecimiento</h3>
					<p>
						Al enviar, mandaremos un enlace a este correo para que dirección autorice la
						participación.
					</p>
					<div className="rejilla">
						<Campo etiqueta="Nombre y apellido de dirección">
							{(a) => (
								<input
									{...a}
									maxLength={120}
									value={d.direccion.nombre}
									onChange={(e) => dir({ nombre: e.target.value })}
								/>
							)}
						</Campo>
						<Campo etiqueta="Cargo de dirección">
							{(a) => (
								<input
									{...a}
									maxLength={120}
									value={d.direccion.cargo}
									onChange={(e) => dir({ cargo: e.target.value })}
								/>
							)}
						</Campo>
						<Campo
							etiqueta="Correo de dirección"
							ayuda="Usa el institucional si es posible. Debe ser distinto al tuyo."
						>
							{(a) => (
								<input
									{...a}
									type="email"
									maxLength={254}
									value={d.direccion.correo}
									onChange={(e) => dir({ correo: e.target.value })}
								/>
							)}
						</Campo>
					</div>

					<h3>Línea base y bases del concurso</h3>
					<p>
						El ahorro se compara con el consumo del año anterior. Si tu boleta de ese periodo reúne
						dos o tres meses, usaremos una <strong>línea base calculada</strong>: el consumo
						promedio diario por {edicion.parametros.diasPeriodo} días. Por ejemplo, una boleta de
						3.720 kWh en 60 días equivale a{' '}
						{Math.round((3720 / 60) * edicion.parametros.diasPeriodo).toLocaleString('es-CL')} kWh.
					</p>
					<p className="ayuda">
						La Seremi de Energía usará estos datos solo para el concurso y su análisis. Para
						consultarlos, corregirlos o eliminarlos, escribe a EnergiaValpo@minenergia.cl.
					</p>
					<label className="casilla">
						<input
							type="checkbox"
							checked={d.aceptaBases}
							onChange={(e) => poner({ aceptaBases: e.target.checked })}
						/>
						<span>
							Leí y acepto las{' '}
							<a href={`/rules/?anio=${edicion.anio}`} target="_blank" rel="noopener">
								bases del concurso (se abre en otra pestaña)
							</a>
							.
						</span>
					</label>
				</fieldset>
				{falta.length > 0 && (
					<Aviso tipo="error">
						<p>Antes de enviar:</p>
						<ul>
							{falta.map((f) => (
								<li key={f}>{f}</li>
							))}
						</ul>
					</Aviso>
				)}
				{bloqueo && <Aviso tipo="error">{bloqueo} Tu borrador se conserva.</Aviso>}
				<AvisoError error={error} />
				<div className="acciones">
					{responsable ? (
						<button className="boton" disabled={ocupado || !!bloqueo}>
							{p.inscripcion === 'observada' ? 'Enviar corrección' : 'Enviar inscripción'}
						</button>
					) : (
						<p>La persona responsable del establecimiento debe enviar la inscripción.</p>
					)}
					<span className="ayuda" role="status">
						{
							{
								si: 'Borrador guardado',
								pendiente: 'Guardando…',
								guardando: 'Guardando…',
								error: 'Sin guardar'
							}[guardado]
						}
					</span>
					{guardado === 'error' && (
						<button
							type="button"
							className="enlace"
							onClick={() => {
								setError(null)
								void guardar().catch(setError)
							}}
						>
							Reintentar
						</button>
					)}
				</div>
			</form>
			{responsable && p.inscripcion === 'borrador' && (
				<div style={{ marginTop: '1.5rem' }}>
					{descartar ? (
						<div className="acciones">
							<span>Se borrará este borrador.</span>
							<button
								className="boton peligro"
								onClick={() => void llamar('descartarInscripcion', { id }).catch(setError)}
							>
								Descartar borrador
							</button>
							<button className="boton secundario" onClick={() => setDescartar(false)}>
								Volver
							</button>
						</div>
					) : (
						<button className="enlace" onClick={() => setDescartar(true)}>
							Elegí el establecimiento equivocado
						</button>
					)}
				</div>
			)}
		</section>
	)
}

function Numero({
	etiqueta,
	valor,
	cambiar
}: {
	etiqueta: string
	valor: number | null
	cambiar: (n: number | null) => void
}) {
	return (
		<Campo etiqueta={etiqueta}>
			{(a) => (
				<input
					{...a}
					inputMode="numeric"
					value={valor ?? ''}
					onChange={(e) => {
						const n = e.target.value.replace(/\D/g, '').slice(0, 6)
						cambiar(n && Number(n) ? Number(n) : null)
					}}
				/>
			)}
		</Campo>
	)
}
