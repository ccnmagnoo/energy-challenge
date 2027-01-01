import { collection, collectionGroup, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useState, type FormEvent } from 'react'
import { HITOS, type EdicionPublica } from '../../../shared/dominio/edicion.ts'
import { aLocal, desdeLocal, formatoFecha } from '../../../shared/dominio/fechas.ts'
import {
	correoPersonal,
	ESTADOS_INSCRIPCION,
	HITOS_DE_ENTREGA,
	participa,
	plazoDe,
	type DatosInscripcion,
	type EstadoInscripcion,
	type HitoDeEntrega,
	type Participacion
} from '../../../shared/dominio/participacion.ts'
import type { DatosConstancia } from '../Constancia.tsx'
import { useDocumento } from '../datos.ts'
import { useEdicionActiva } from '../Edicion.tsx'
import { firebase, llamar } from '../firebase.ts'
import HistorialColegio from '../HistorialColegio.tsx'
import { Portada, Titulo } from '../Portada.tsx'
import { Aviso, AvisoError, Campo, Cargando } from '../ui.tsx'

const NOMBRE: Record<EstadoInscripcion, string> = {
	borrador: 'Borrador',
	enviada: 'Por revisar',
	admitida: 'Admitida',
	observada: 'Observada',
	rechazada: 'Rechazada'
}
const Estado = ({ p }: { p: Participacion }) =>
	p.baja ? (
		<span className="estado rechazada">
			{p.baja.tipo === 'retirada' ? 'Retirada' : 'Descalificada'}
		</span>
	) : (
		<span className={`estado ${p.inscripcion}`}>{NOMBRE[p.inscripcion]}</span>
	)
const FIRMA = {
	pendiente: 'Sin solicitar',
	solicitada: 'Enviada a dirección',
	firmada: 'Firmada',
	declinada: 'Declinada'
}

interface Solicitud {
	uid: string
	nombre: string
	correo: string
	anio: number
	participacion: string
	establecimiento: string
}

export default function Inscripciones({ id }: { id?: string }) {
	const { edicion, error } = useEdicionActiva()
	if (error) return <AvisoError error={error} />
	if (edicion === undefined) return <Cargando />
	if (edicion === null)
		return (
			<>
				<Portada
					antetitulo="Administración"
					titulo="Prepara la"
					destacado="próxima edición"
					escena="fiesta"
				>
					<p className="bajada">
						No hay una edición activa. Créala, define sus plazos, premios y bases, y actívala para
						recibir inscripciones.
					</p>
					<div className="acciones">
						<a className="boton" href="#ediciones">
							Ir a Ediciones
						</a>
					</div>
				</Portada>
			</>
		)
	return id ? <Ficha id={id} edicion={edicion} /> : <Lista edicion={edicion} />
}

function Lista({ edicion }: { edicion: EdicionPublica }) {
	const [filas, setFilas] = useState<Participacion[] | null>(null)
	const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
	const [filtro, setFiltro] = useState<EstadoInscripcion | ''>('')
	const [error, setError] = useState<unknown>(null)
	useEffect(() => {
		const { db } = firebase()
		const falla = () =>
			setError(new Error('No pudimos cargar las inscripciones. Recarga la página.'))
		const a = onSnapshot(
			query(collection(db, 'participaciones'), where('anio', '==', edicion.anio)),
			(s) => setFilas(s.docs.map((d) => d.data() as Participacion)),
			falla
		)
		const b = onSnapshot(
			collectionGroup(db, 'solicitudes'),
			(s) => setSolicitudes(s.docs.map((d) => d.data() as Solicitud)),
			falla
		)
		return () => {
			a()
			b()
		}
	}, [edicion.anio])
	if (!filas) return error ? <AvisoError error={error} /> : <Cargando />
	const cuenta = (f: (p: Participacion) => boolean) => filas.filter(f).length
	const pedidas = solicitudes.filter((s) => s.anio === edicion.anio)
	// Primero lo que espera una decisión y, dentro de eso, lo más antiguo.
	const visibles = filas
		.filter((p) => !filtro || p.inscripcion === filtro)
		.sort(
			(a, b) =>
				Number(b.inscripcion === 'enviada' && !b.baja) -
					Number(a.inscripcion === 'enviada' && !a.baja) ||
				(a.entregas.cierreInscripcion ?? '9').localeCompare(b.entregas.cierreInscripcion ?? '9') ||
				a.nombre.localeCompare(b.nombre, 'es')
		)
	return (
		<>
			<Portada
				antetitulo="Administración"
				titulo="Inscripciones"
				destacado={String(edicion.anio)}
				escena="fiesta"
				datos={[
					{ texto: 'Por revisar', valor: cuenta((p) => p.inscripcion === 'enviada' && !p.baja) },
					{ texto: 'Admitidas', valor: cuenta(participa) },
					{ texto: 'Con firma', valor: cuenta((p) => p.autorizacion === 'firmada' && !p.baja) },
					{ texto: 'Borradores', valor: cuenta((p) => p.inscripcion === 'borrador') }
				]}
			/>
			<AvisoError error={error} />
			<Aviso tipo="info">
				El histórico de ganadores aún no está cargado. Antes de admitir, revisa a mano que el
				establecimiento no haya obtenido el 1.er lugar.
			</Aviso>
			{pedidas.length > 0 && (
				<section className="panel">
					<h2>Solicitudes de acceso</h2>
					<p>También puede resolverlas la persona responsable de cada establecimiento.</p>
					{pedidas.map((s) => (
						<div className="item" key={s.participacion + s.uid}>
							<p>
								<strong>{s.nombre}</strong> ({s.correo}) pide acceso a {s.establecimiento}.
							</p>
							<div className="acciones">
								<Accion
									texto="Aprobar"
									alPulsar={() =>
										llamar('resolverAcceso', { id: s.participacion, uid: s.uid, aprobar: true })
									}
									alFallar={setError}
								/>
								<Accion
									texto="Aprobar como responsable"
									alPulsar={() =>
										llamar('resolverAcceso', {
											id: s.participacion,
											uid: s.uid,
											aprobar: true,
											comoResponsable: true
										})
									}
									alFallar={setError}
								/>
								<Accion
									texto="Rechazar"
									alPulsar={() =>
										llamar('resolverAcceso', { id: s.participacion, uid: s.uid, aprobar: false })
									}
									alFallar={setError}
								/>
							</div>
						</div>
					))}
				</section>
			)}
			<section className="panel tabla">
				<Campo etiqueta="Mostrar">
					{(a) => (
						<select
							{...a}
							value={filtro}
							onChange={(e) => setFiltro(e.target.value as EstadoInscripcion | '')}
							style={{ maxWidth: 260 }}
						>
							<option value="">Todas</option>
							{ESTADOS_INSCRIPCION.map((x) => (
								<option key={x} value={x}>
									{NOMBRE[x]}
								</option>
							))}
						</select>
					)}
				</Campo>
				{visibles.length === 0 ? (
					<p>No hay inscripciones para mostrar.</p>
				) : (
					<table>
						<thead>
							<tr>
								<th>Establecimiento</th>
								<th>Comuna</th>
								<th>Inscripción</th>
								<th>Firma</th>
							</tr>
						</thead>
						<tbody>
							{visibles.map((p) => (
								<tr key={p.rbd}>
									<td>
										<a href={`#inscripciones/${p.anio}_${p.rbd}`}>{p.nombre}</a>
									</td>
									<td>{p.comuna}</td>
									<td>
										<Estado p={p} />
									</td>
									<td>{FIRMA[p.autorizacion]}</td>
								</tr>
							))}
						</tbody>
					</table>
				)}
			</section>
		</>
	)
}

function Accion({
	texto,
	alPulsar,
	alFallar
}: {
	texto: string
	alPulsar: () => Promise<unknown>
	alFallar: (e: unknown) => void
}) {
	const [ocupado, setOcupado] = useState(false)
	return (
		<button
			className="boton secundario"
			disabled={ocupado}
			onClick={() => {
				setOcupado(true)
				alPulsar()
					.catch(alFallar)
					.finally(() => setOcupado(false))
			}}
		>
			{texto}
		</button>
	)
}

interface Privado {
	datos: DatosInscripcion
	docente: { nombre: string; cargo: string; correo: string; telefono: string } | null
	basesAceptadas?: number
	enviadaEn?: string
}

function Ficha({ id, edicion }: { id: string; edicion: EdicionPublica }) {
	const { dato: p, error } = useDocumento<Participacion>(`participaciones/${id}`)
	const { dato: x } = useDocumento<Privado>(`participaciones/${id}/privado/inscripcion`)
	const { dato: firma } = useDocumento<DatosConstancia>(
		`participaciones/${id}/privado/autorizacion`
	)
	if (error) return <AvisoError error={error} />
	if (p === undefined || x === undefined) return <Cargando />
	if (!p || !x)
		return (
			<Aviso tipo="error">
				No encontramos esta inscripción. <a href="#inscripciones">Volver a la lista</a>
			</Aviso>
		)
	const { datos: d, docente } = x
	const filas: [string, string][] = [
		['Comuna', p.comuna],
		['RBD', String(p.rbd)],
		['Niveles', [d.basica && 'Básica', d.media && 'Media'].filter(Boolean).join(' y ')],
		['Matrícula', d.matricula?.toLocaleString('es-CL') ?? ''],
		['Superficie', d.superficie ? `${d.superficie.toLocaleString('es-CL')} m²` : ''],
		['Distribuidora', d.distribuidora],
		['Números de cliente', d.suministros.join(', ')],
		['Paneles u obras', d.condiciones],
		[
			'Profesor(a) guía',
			docente
				? [docente.nombre, docente.cargo, docente.correo, docente.telefono]
						.filter(Boolean)
						.join(', ')
				: ''
		],
		[
			'Dirección',
			[d.direccion.nombre, d.direccion.cargo, d.direccion.correo].filter(Boolean).join(', ')
		],
		['Bases aceptadas', x.basesAceptadas ? `Versión ${x.basesAceptadas}` : ''],
		[
			'Firma de dirección',
			firma
				? `${firma.nombre}, ${firma.cargo}, el ${formatoFecha(new Date(firma.firmadaEn))}`
				: FIRMA[p.autorizacion]
		]
	]
	return (
		<>
			<p>
				<a href="#inscripciones">Inscripciones</a>
			</p>
			<Titulo estado={<Estado p={p} />}>{p.nombre}</Titulo>
			{p.baja?.motivo && <Aviso tipo="info">Motivo de la baja: {p.baja.motivo}</Aviso>}
			{p.motivo && <Aviso tipo="info">Motivo comunicado: {p.motivo}</Aviso>}
			{d.direccion.correo && correoPersonal(d.direccion.correo) && (
				<Aviso tipo="error">
					El correo de dirección es personal. Confirma por otra vía que pertenece a quien dirige el
					establecimiento.
				</Aviso>
			)}
			<section className="panel">
				<dl className="ficha">
					{filas.map(([k, v]) => (
						<div key={k}>
							<dt>{k}</dt>
							<dd>{v || 'Sin información'}</dd>
						</div>
					))}
				</dl>
			</section>
			<HistorialColegio id={id} version="" />
			{p.inscripcion === 'enviada' && !p.baja && <Resolver id={id} revision={p.revision} />}
			{!p.baja && <Prorroga key={p.revision} id={id} p={p} edicion={edicion} />}
			{(p.baja || participa(p)) && <Baja key={`baja-${p.revision}`} id={id} p={p} />}
		</>
	)
}

function Resolver({ id, revision }: { id: string; revision: number }) {
	const [decision, setDecision] = useState<'admitida' | 'observada' | 'rechazada'>('admitida')
	const [motivo, setMotivo] = useState('')
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<unknown>(null)
	async function enviar(e: FormEvent) {
		e.preventDefault()
		setOcupado(true)
		setError(null)
		try {
			await llamar('resolverInscripcion', {
				id,
				revision,
				decision,
				motivo: decision === 'admitida' ? '' : motivo
			})
		} catch (x) {
			setError(x)
			setOcupado(false)
		}
	}
	return (
		<section className="panel">
			<h2>Resolver inscripción</h2>
			<AvisoError error={error} />
			<form onSubmit={enviar}>
				<fieldset>
					<legend className="solo-lector">Decisión</legend>
					{(
						[
							['admitida', 'Admitir'],
							['observada', 'Pedir una corrección'],
							['rechazada', 'Rechazar']
						] as const
					).map(([v, t]) => (
						<label className="casilla" key={v}>
							<input
								type="radio"
								name="decision"
								checked={decision === v}
								onChange={() => setDecision(v)}
							/>
							<span>{t}</span>
						</label>
					))}
				</fieldset>
				{decision !== 'admitida' && (
					<Campo
						etiqueta={decision === 'observada' ? 'Qué debe corregir' : 'Motivo'}
						ayuda="El colegio recibirá este texto por correo."
					>
						{(a) => (
							<textarea
								{...a}
								required
								maxLength={500}
								value={motivo}
								onChange={(e) => setMotivo(e.target.value)}
							/>
						)}
					</Campo>
				)}
				<button className="boton" disabled={ocupado}>
					Confirmar y avisar al colegio
				</button>
			</form>
		</section>
	)
}

function Baja({ id, p }: { id: string; p: Participacion }) {
	const [motivo, setMotivo] = useState('')
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<unknown>(null)
	const titulo = p.baja ? 'Reincorporar al concurso' : 'Descalificar'
	return (
		<details className="panel">
			<summary>{p.baja ? titulo : 'Descalificar a este establecimiento'}</summary>
			<form
				className="desplegado"
				onSubmit={(e) => {
					e.preventDefault()
					setOcupado(true)
					setError(null)
					llamar('cambiarBaja', {
						id,
						revision: p.revision,
						accion: p.baja ? 'reincorporar' : 'descalificar',
						motivo
					}).catch((x) => {
						setError(x)
						setOcupado(false)
					})
				}}
			>
				<p>
					{p.baja
						? 'Recuperará su estado anterior y volverá a la comparación si estaba admitido.'
						: 'Dejará de competir y saldrá de la comparación. Puedes reincorporarlo después.'}
				</p>
				<AvisoError error={error} />
				<Campo etiqueta="Motivo" ayuda="El colegio recibirá este texto por correo.">
					{(a) => (
						<textarea
							{...a}
							required
							maxLength={500}
							value={motivo}
							onChange={(e) => setMotivo(e.target.value)}
						/>
					)}
				</Campo>
				<button className={p.baja ? 'boton' : 'boton peligro'} disabled={ocupado}>
					{titulo} y avisar al colegio
				</button>
			</form>
		</details>
	)
}

function Prorroga({ id, p, edicion }: { id: string; p: Participacion; edicion: EdicionPublica }) {
	const [hito, setHito] = useState<HitoDeEntrega>('cierreInscripcion')
	const actual = plazoDe(edicion, p, hito)
	const [hasta, setHasta] = useState('')
	const [motivo, setMotivo] = useState('')
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<unknown>(null)
	async function enviar(e: FormEvent) {
		e.preventDefault()
		setOcupado(true)
		setError(null)
		try {
			await llamar('otorgarProrroga', { id, hito, hasta: desdeLocal(hasta)?.toISOString(), motivo })
		} catch (x) {
			setError(x)
			setOcupado(false)
		}
	}
	return (
		<details className="panel">
			<summary>Dar más plazo a este establecimiento</summary>
			<form onSubmit={enviar} className="desplegado">
				<AvisoError error={error} />
				<div className="rejilla">
					<Campo
						etiqueta="Etapa"
						ayuda={`Plazo actual: ${formatoFecha(new Date(actual))}${p.prorrogas[hito] ? ' (ya tiene prórroga)' : ''}.`}
					>
						{(a) => (
							<select
								{...a}
								value={hito}
								onChange={(e) => setHito(e.target.value as HitoDeEntrega)}
							>
								{HITOS_DE_ENTREGA.map((h) => (
									<option key={h} value={h}>
										{HITOS[h]}
									</option>
								))}
							</select>
						)}
					</Campo>
					<Campo etiqueta="Nuevo plazo">
						{(a) => (
							<input
								{...a}
								type="datetime-local"
								required
								min={aLocal(new Date())}
								value={hasta}
								onChange={(e) => setHasta(e.target.value)}
							/>
						)}
					</Campo>
					<Campo etiqueta="Motivo de la prórroga">
						{(a) => (
							<input
								{...a}
								required
								maxLength={500}
								value={motivo}
								onChange={(e) => setMotivo(e.target.value)}
							/>
						)}
					</Campo>
				</div>
				<button className="boton secundario" disabled={ocupado}>
					Dar prórroga y avisar
				</button>
			</form>
		</details>
	)
}
