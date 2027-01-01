import { collection, onSnapshot } from 'firebase/firestore'
import { useEffect, useState, type CSSProperties } from 'react'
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
	type Etapa,
	type Participacion
} from '../../../shared/dominio/participacion.ts'
import Constancia, { type DatosConstancia } from '../Constancia.tsx'
import { useDocumento } from '../datos.ts'
import HistorialColegio from '../HistorialColegio.tsx'
import { firebase, llamar } from '../firebase.ts'
import { TONO } from '../Portada.tsx'
import { Aviso, AvisoError, Campo, Cargando } from '../ui.tsx'
import { FormularioInscripcion } from './Inscribir.tsx'
import Saludo, { type Perfil } from './Saludo.tsx'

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
	correo,
	perfil,
	alEditar
}: {
	id: string
	edicion: EdicionPublica
	uid: string
	correo: string
	perfil: Perfil
	alEditar: () => void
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
	const mensaje = {
		borrador: `${p.nombre}: completa la inscripción para entrar al concurso.`,
		observada: `${p.nombre}: la organización pidió una corrección.`,
		enviada: `Estamos revisando tu inscripción de ${p.nombre}. Te avisaremos por correo cuando haya una respuesta.`,
		admitida: `${p.nombre} está en el concurso. ${
			p.autorizacion === 'firmada'
				? 'Lo siguiente será la capacitación y el plan de acción.'
				: 'Solo falta la autorización de dirección.'
		}`,
		rechazada: `La inscripción de ${p.nombre} no fue admitida.`
	}[p.inscripcion]
	return (
		<>
			<Saludo {...{ perfil, edicion, p, alEditar }}>{mensaje}</Saludo>
			{p.inscripcion === 'rechazada' ? (
				<section className="panel">
					<h2>Por qué no fue admitida</h2>
					<p className="saltos">{p.motivo}</p>
				</section>
			) : (
				<Etapas lista={etapas(edicion, p, new Date())} />
			)}
			{responsable && <Solicitudes id={id} />}
			{editable && (
				<FormularioInscripcion
					key={`${id}-${p.inscripcion}`}
					{...{ id, p, edicion, correo, responsable }}
					inicial={privado.datos}
				/>
			)}
			{p.inscripcion !== 'borrador' && p.inscripcion !== 'rechazada' && (
				<Autorizacion
					{...{ id, p, edicion, responsable }}
					correoDireccion={privado.datos.direccion.correo}
				/>
			)}
			{participa(p) && <Comparacion anio={edicion.anio} rbd={p.rbd} />}
			{historial}
			{responsable && sePuedeRetirar(edicion, p) && <Retirar id={id} nombre={p.nombre} />}
		</>
	)
}

const ICONO: Record<Etapa['clave'], string> = {
	inscripcion: '🚀',
	autorizacion: '✍️',
	capacitacion: '🎓',
	plan: '🗺️',
	ejecucion: '⚡',
	boletas: '🧾'
}

function Etapas({ lista }: { lista: Etapa[] }) {
	return (
		<section aria-labelledby="titulo-etapas">
			<h2 id="titulo-etapas">Tu misión, etapa por etapa</h2>
			<ol className="etapas">
				{lista.map((x) => {
					const actual = ['enCurso', 'enRevision', 'corregir'].includes(x.estado)
					return (
						<li
							key={x.clave}
							className={actual ? 'actual' : undefined}
							style={{ '--tono': `var(--t-${x.clave})` } as CSSProperties}
						>
							<span className="icono" aria-hidden="true">
								{x.estado === 'lista' ? '✅' : ICONO[x.clave]}
							</span>
							<span className="nombre">{x.nombre}</span>
							<span className="situacion">{NOMBRE[x.estado]}</span>
							{x.plazo && x.estado !== 'lista' && (
								<time dateTime={x.plazo}>{formatoFecha(new Date(x.plazo))}</time>
							)}
						</li>
					)
				})}
			</ol>
		</section>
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
				<section className="panel lima">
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
		<section className="panel rosa">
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
				className="desplegado"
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

const Medidor = ({ valor, tono }: { valor: number; tono?: string }) => (
	<span className="medidor" aria-hidden="true">
		<i style={{ width: `${valor}%`, '--tono': tono } as CSSProperties} />
	</span>
)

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
						{(Object.keys(COMPONENTES) as Componente[]).map((k) => (
							<th scope="col" key={k} style={{ '--tono': TONO[k] } as CSSProperties}>
								{COMPONENTES[k]}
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
								<Medidor valor={f.total} />
							</td>
							{(Object.keys(COMPONENTES) as Componente[]).map((k) => (
								<td key={k}>
									{Math.round(f.componentes[k])}&nbsp;%
									<Medidor valor={f.componentes[k]} tono={TONO[k]} />
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</section>
	)
}
