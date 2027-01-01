import { collection, onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import type { EdicionPublica } from '../../../shared/dominio/edicion.ts'
import { formatoFecha } from '../../../shared/dominio/fechas.ts'
import {
	bloqueoDeFirma,
	COMPONENTES,
	etapas,
	participa,
	sePuedeRetirar,
	type Componente,
	type Cumplimiento,
	type DatosInscripcion,
	type EstadoEtapa,
	type Participacion
} from '../../../shared/dominio/participacion.ts'
import Constancia, { type DatosConstancia } from '../Constancia.tsx'
import { useDocumento } from '../datos.ts'
import HistorialColegio from '../HistorialColegio.tsx'
import { firebase, llamar } from '../firebase.ts'
import { Aviso, AvisoError, Campo, Cargando } from '../ui.tsx'
import { FormularioInscripcion } from './Inscribir.tsx'

const NOMBRE: Record<EstadoEtapa, string> = {
	pendiente: 'Pendiente',
	enCurso: 'En curso',
	enRevision: 'En revisión',
	corregir: 'Requiere corrección',
	lista: 'Lista',
	vencida: 'Cerrada',
	proximamente: 'Próximamente'
}

export default function Concurso({
	id,
	edicion,
	uid,
	correo
}: {
	id: string
	edicion: EdicionPublica
	uid: string
	correo: string
}) {
	const { dato: p, error } = useDocumento<Participacion>(`participaciones/${id}`)
	const { dato: privado } = useDocumento<{ datos: DatosInscripcion }>(
		`participaciones/${id}/privado/inscripcion`
	)
	if (error) return <AvisoError error={error} />
	if (!p || !privado) return <Cargando />
	const responsable = p.responsable === uid
	const historial = <HistorialColegio id={id} version={p.inscripcion} />
	if (p.baja)
		return (
			<>
				<section className="panel">
					<h2>
						{p.nombre} {p.baja.tipo === 'retirada' ? 'se retiró del concurso' : 'fue descalificado'}
					</h2>
					{p.baja.motivo && <p className="saltos">Motivo: {p.baja.motivo}</p>}
					<p>Si crees que es un error, escribe a la organización en Consultas.</p>
				</section>
				{historial}
			</>
		)
	const editable = p.inscripcion === 'borrador' || p.inscripcion === 'observada'
	return (
		<>
			<div className="dos-columnas">
				<div>
					{editable && (
						<FormularioInscripcion
							key={`${id}-${p.inscripcion}`}
							{...{ id, p, edicion, correo, responsable }}
							inicial={privado.datos}
						/>
					)}
					{p.inscripcion === 'enviada' && (
						<section className="panel">
							<h2>Estamos revisando tu inscripción</h2>
							<p>Te avisaremos por correo cuando haya una respuesta.</p>
						</section>
					)}
					{p.inscripcion === 'admitida' && (
						<section className="panel">
							<h2>{p.nombre} está en el concurso</h2>
							<p>
								{p.autorizacion === 'firmada'
									? 'La inscripción y la autorización están listas. Lo siguiente será la capacitación y el plan de acción.'
									: 'Solo falta la autorización de dirección.'}
							</p>
						</section>
					)}
					{p.inscripcion === 'rechazada' && (
						<section className="panel">
							<h2>La inscripción no fue admitida</h2>
							<p>{p.motivo}</p>
						</section>
					)}
					{p.inscripcion !== 'borrador' && p.inscripcion !== 'rechazada' && (
						<Autorizacion
							{...{ id, p, edicion, responsable }}
							correoDireccion={privado.datos.direccion.correo}
						/>
					)}
					{responsable && <Solicitudes id={id} />}
					{responsable && sePuedeRetirar(edicion, p) && <Retirar id={id} nombre={p.nombre} />}
				</div>
				<section className="panel">
					<h2>Etapas</h2>
					<ol className="plazos">
						{etapas(edicion, p, new Date()).map((x) => (
							<li
								key={x.clave}
								className={
									{ lista: 'pasado', enCurso: 'proximo', corregir: 'proximo' }[x.estado as string]
								}
							>
								<span className="nombre">{x.nombre}</span>
								<span>{NOMBRE[x.estado]}</span>
								{x.plazo && x.estado !== 'lista' && (
									<time dateTime={x.plazo}>{formatoFecha(new Date(x.plazo))}</time>
								)}
							</li>
						))}
					</ol>
					<a href={`/rules/?anio=${edicion.anio}`}>Leer las bases</a>
				</section>
			</div>
			{participa(p) && <Comparacion anio={edicion.anio} rbd={p.rbd} />}
			{historial}
		</>
	)
}

function Autorizacion({
	id,
	p,
	edicion,
	responsable,
	correoDireccion
}: {
	id: string
	p: Participacion
	edicion: EdicionPublica
	responsable: boolean
	correoDireccion: string
}) {
	const { dato: constancia } = useDocumento<DatosConstancia>(
		p.autorizacion === 'firmada' ? `participaciones/${id}/privado/autorizacion` : null
	)
	const [correo, setCorreo] = useState(correoDireccion)
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<unknown>(null)
	const [listo, setListo] = useState(false)
	const [ver, setVer] = useState(false)

	if (p.autorizacion === 'firmada')
		return (
			<>
				<section className="panel">
					<h2>Autorización firmada</h2>
					{constancia && (
						<>
							<p>
								{constancia.nombre}, {constancia.cargo}, la firmó el{' '}
								{formatoFecha(new Date(constancia.firmadaEn))}.
							</p>
							<button className="boton secundario" aria-expanded={ver} onClick={() => setVer(!ver)}>
								{ver ? 'Ocultar constancia' : 'Ver constancia'}
							</button>
						</>
					)}
				</section>
				{ver && constancia && <Constancia c={constancia} />}
			</>
		)
	const bloqueo = bloqueoDeFirma(edicion, p, new Date())
	async function enviar() {
		setOcupado(true)
		setError(null)
		setListo(false)
		try {
			await llamar('solicitarAutorizacion', { id, correo: correo.trim() })
			setListo(true)
		} catch (e) {
			setError(e)
		} finally {
			setOcupado(false)
		}
	}
	return (
		<section className="panel">
			<h2>
				{p.autorizacion === 'declinada'
					? 'Dirección no autorizó la participación'
					: 'Falta la firma de dirección'}
			</h2>
			{bloqueo ? (
				<p>{bloqueo}</p>
			) : (
				<>
					<p>
						{p.autorizacion === 'declinada'
							? 'Conversen y, si cambia la decisión, envía un enlace nuevo.'
							: p.autorizacion === 'solicitada'
								? `Enviamos un enlace a ${correoDireccion}. Si no llegó, revisen spam o envíalo otra vez.`
								: 'Envía a dirección el enlace para firmar.'}
					</p>
					<AvisoError error={error} />
					{listo && <Aviso tipo="ok">Enlace enviado. El anterior dejó de funcionar.</Aviso>}
					{responsable && (
						<form
							onSubmit={(e) => {
								e.preventDefault()
								void enviar()
							}}
						>
							<Campo etiqueta="Correo de dirección">
								{(a) => (
									<input
										{...a}
										type="email"
										required
										value={correo}
										onChange={(e) => setCorreo(e.target.value)}
									/>
								)}
							</Campo>
							<button className="boton secundario" disabled={ocupado}>
								Enviar un enlace nuevo
							</button>
						</form>
					)}
				</>
			)}
		</section>
	)
}

function Retirar({ id, nombre }: { id: string; nombre: string }) {
	const [motivo, setMotivo] = useState('')
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<unknown>(null)
	return (
		<details className="panel">
			<summary>Retirar a {nombre} del concurso</summary>
			<form
				style={{ marginTop: '1rem' }}
				onSubmit={(e) => {
					e.preventDefault()
					setOcupado(true)
					setError(null)
					llamar('cambiarBaja', { id, accion: 'retirar', motivo }).catch((x) => {
						setError(x)
						setOcupado(false)
					})
				}}
			>
				<p>
					Dejará de competir y de aparecer en la comparación. Solo la organización puede
					reincorporarlo.
				</p>
				<Campo etiqueta="Motivo (opcional)">
					{(a) => (
						<textarea
							{...a}
							maxLength={500}
							value={motivo}
							onChange={(e) => setMotivo(e.target.value)}
						/>
					)}
				</Campo>
				<AvisoError error={error} />
				<button className="boton peligro" disabled={ocupado}>
					Retirar del concurso
				</button>
			</form>
		</details>
	)
}

interface Solicitud {
	uid: string
	nombre: string
	correo: string
}

function Solicitudes({ id }: { id: string }) {
	const [lista, setLista] = useState<Solicitud[]>([])
	const [error, setError] = useState<unknown>(null)
	useEffect(
		() =>
			onSnapshot(
				collection(firebase().db, 'participaciones', id, 'solicitudes'),
				(s) => setLista(s.docs.map((d) => d.data() as Solicitud)),
				() => {}
			),
		[id]
	)
	if (!lista.length) return null
	return (
		<section className="panel">
			<h2>Piden acceso a tu establecimiento</h2>
			<p>
				Aprueba solo a personas adultas que conozcas. Podrán editar, pero no enviar en tu nombre.
			</p>
			<AvisoError error={error} />
			{lista.map((s) => (
				<div className="item" key={s.uid}>
					<p>
						<strong>{s.nombre}</strong>
						<br />
						{s.correo}
					</p>
					<div className="acciones">
						{[true, false].map((aprobar) => (
							<button
								key={String(aprobar)}
								className={aprobar ? 'boton' : 'boton secundario'}
								onClick={() =>
									void llamar('resolverAcceso', { id, uid: s.uid, aprobar }).catch(setError)
								}
							>
								{aprobar ? 'Aprobar' : 'Rechazar'}
							</button>
						))}
					</div>
				</div>
			))}
		</section>
	)
}

function Comparacion({ anio, rbd }: { anio: number; rbd: number }) {
	const [filas, setFilas] = useState<Cumplimiento[] | null>(null)
	const [error, setError] = useState<Error | null>(null)
	useEffect(
		() =>
			onSnapshot(
				collection(firebase().db, 'ediciones', String(anio), 'cumplimiento'),
				(s) =>
					setFilas(
						s.docs
							.map((d) => d.data() as Cumplimiento)
							.sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'))
					),
				() => setError(new Error('No pudimos cargar la comparación. Recarga la página.'))
			),
		[anio]
	)
	if (error) return <AvisoError error={error} />
	if (!filas) return <Cargando />
	const promedio = filas.reduce((a, f) => a + f.total, 0) / (filas.length || 1)
	return (
		<section className="panel tabla">
			<h2>Cumplimiento de etapas</h2>
			<p>
				No indica ahorro de energía ni posición en el ranking. Promedio de participantes:{' '}
				{Math.round(promedio)}&nbsp;%.
			</p>
			<table className="comparacion">
				<thead>
					<tr>
						<th scope="col">Establecimiento</th>
						<th scope="col">Total</th>
						{Object.values(COMPONENTES).map((c) => (
							<th scope="col" key={c}>
								{c}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{filas.map((f) => (
						<tr key={f.rbd} className={f.rbd === rbd ? 'propia' : undefined}>
							<th scope="row">
								{f.nombre}
								{f.rbd === rbd && ' (tú)'}
								<span>{f.comuna}</span>
							</th>
							<td>
								<strong>{Math.round(f.total)}&nbsp;%</strong>
							</td>
							{(Object.keys(COMPONENTES) as Componente[]).map((k) => (
								<td key={k}>{Math.round(f.componentes[k])}&nbsp;%</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</section>
	)
}
