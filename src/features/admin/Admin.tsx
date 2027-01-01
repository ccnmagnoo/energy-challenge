import type { User } from 'firebase/auth'
import { collection, limit, onSnapshot, orderBy, query, type Timestamp } from 'firebase/firestore'
import { useEffect, useState, type FormEvent } from 'react'
import {
	NOMBRE_ROL,
	type EdicionPublica,
	type EstadoEdicion,
	type Rol
} from '../../../shared/dominio/edicion.ts'
import { configurado, firebase, llamar } from '../firebase.ts'
import Marco from '../Marco.tsx'
import Entrar from '../sesion/Entrar.tsx'
import { salir, useSesion } from '../sesion/useSesion.ts'
import { Titulo } from '../Portada.tsx'
import { Aviso, AvisoError, Campo, Cargando, SinConfigurar } from '../ui.tsx'
import Consultas from './Consultas.tsx'
import Correo from './Correo.tsx'
import Directorio from './Directorio.tsx'
import Editor from './Editor.tsx'
import Inscripciones from './Inscripciones.tsx'

export const NOMBRE_ESTADO: Record<EstadoEdicion, string> = {
	preparacion: 'En preparación',
	activa: 'Activa',
	cerrada: 'Cerrada',
	revocada: 'Revocada'
}

function useHash() {
	const [hash, setHash] = useState(location.hash.slice(1))
	useEffect(() => {
		const f = () => setHash(location.hash.slice(1))
		addEventListener('hashchange', f)
		return () => removeEventListener('hashchange', f)
	}, [])
	return hash
}

export default function Admin() {
	const sesion = useSesion()
	const hash = useHash()
	if (!configurado)
		return (
			<Marco>
				<SinConfigurar />
			</Marco>
		)
	if (sesion.estado === 'cargando')
		return (
			<Marco>
				<Cargando />
			</Marco>
		)
	if (sesion.estado === 'fuera')
		return (
			<Marco>
				<Entrar titulo="Administración del concurso" />
			</Marco>
		)
	if (sesion.rol !== 'administrador' && sesion.rol !== 'organizacion')
		return (
			<Marco sesion={sesion}>
				<SinAcceso usuario={sesion.usuario} />
			</Marco>
		)
	const admin = sesion.rol === 'administrador'
	const [seccion, parametro] = hash.split('/')
	const secciones = [
		['inscripciones', 'Inscripciones'],
		['consultas', 'Consultas'],
		['ediciones', 'Ediciones'],
		...(admin
			? [
					['directorio', 'Directorio'],
					['equipo', 'Equipo']
				]
			: []),
		['auditoria', 'Auditoría']
	]
	const actual = secciones.some(([k]) => k === seccion) ? seccion : 'inscripciones'
	const nav = (
		<nav className="pestanas" aria-label="Administración">
			{secciones.map(([k, t]) => (
				<a key={k} href={`#${k}`} aria-current={actual === k ? 'page' : undefined}>
					{t}
				</a>
			))}
		</nav>
	)
	return (
		<Marco sesion={sesion} nav={nav}>
			{actual === 'inscripciones' && (
				<Inscripciones id={/^\d{4}_\d+$/.test(parametro ?? '') ? parametro : undefined} />
			)}
			{actual === 'consultas' && <Consultas />}
			{actual === 'directorio' && <Directorio />}
			{actual === 'equipo' && <Equipo />}
			{actual === 'auditoria' && <Auditoria />}
			{actual === 'ediciones' &&
				(/^\d{4}$/.test(parametro ?? '') ? (
					<Editor key={parametro} anio={Number(parametro)} admin={admin} />
				) : (
					<Ediciones admin={admin} />
				))}
		</Marco>
	)
}

/** La primera vez, la cuenta definida en la configuración recibe aquí su rol de administración. */
function SinAcceso({ usuario }: { usuario: User }) {
	const [revisando, setRevisando] = useState(true)
	useEffect(() => {
		llamar('activarAdministracion', {})
			.then(() => usuario.getIdToken(true))
			.catch(() => setRevisando(false))
	}, [usuario])
	if (revisando) return <Cargando />
	return (
		<section className="panel angosto">
			<h1>Tu cuenta no tiene acceso</h1>
			<p>Pide a la administración que asigne un rol a {usuario.email}. Después, vuelve a entrar.</p>
			<button className="boton" onClick={() => void salir()}>
				Salir
			</button>
		</section>
	)
}

/** Escucha una colección. undefined mientras carga. */
function useLista<T>(nombre: string, campo: string, maximo = 100) {
	const [filas, setFilas] = useState<(T & { id: string })[] | undefined>(undefined)
	const [error, setError] = useState<Error | null>(null)
	useEffect(
		() =>
			onSnapshot(
				query(collection(firebase().db, nombre), orderBy(campo, 'desc'), limit(maximo)),
				(s) => setFilas(s.docs.map((d) => ({ ...(d.data() as T), id: d.id }))),
				() => setError(new Error('No pudimos cargar esta lista. Recarga la página.'))
			),
		[nombre, campo, maximo]
	)
	return { filas, error }
}

function Ediciones({ admin }: { admin: boolean }) {
	const { filas, error } = useLista<EdicionPublica>('ediciones', 'anio')
	const [fallo, setFallo] = useState<unknown>(null)
	const [ocupado, setOcupado] = useState(false)
	const [anio, setAnio] = useState('')
	const [origen, setOrigen] = useState('')
	if (error) return <AvisoError error={error} />
	if (!filas) return <Cargando />
	const sugerido = String((filas[0]?.anio ?? new Date().getFullYear() - 1) + 1)

	async function crear(e: FormEvent) {
		e.preventDefault()
		setOcupado(true)
		setFallo(null)
		const nuevo = Number(anio || sugerido)
		try {
			await llamar('crearEdicion', { anio: nuevo, copiarDe: origen ? Number(origen) : null })
			location.hash = `ediciones/${nuevo}`
		} catch (x) {
			setFallo(x)
			setOcupado(false)
		}
	}

	return (
		<>
			<Titulo>Ediciones</Titulo>
			{filas.length > 0 && (
				<section className="panel tabla">
					<table>
						<thead>
							<tr>
								<th>Edición</th>
								<th>Estado</th>
								<th>Bases</th>
							</tr>
						</thead>
						<tbody>
							{filas.map((e) => (
								<tr key={e.id}>
									<td>
										<a href={`#ediciones/${e.anio}`}>#EC {e.anio}</a>
									</td>
									<td>
										<span className={`estado ${e.estado}`}>{NOMBRE_ESTADO[e.estado]}</span>
									</td>
									<td>{e.basesVersion ? `Versión ${e.basesVersion}` : 'Sin publicar'}</td>
								</tr>
							))}
						</tbody>
					</table>
				</section>
			)}
			{admin && (
				<section className="panel">
					<h2>Crear una edición</h2>
					<p>Nadie fuera del equipo la verá hasta que la actives.</p>
					<AvisoError error={fallo} />
					<form onSubmit={crear}>
						<div className="rejilla">
							<Campo etiqueta="Año">
								{(a) => (
									<input
										{...a}
										type="number"
										min={2022}
										max={2100}
										value={anio || sugerido}
										onChange={(e) => setAnio(e.target.value)}
									/>
								)}
							</Campo>
							<Campo etiqueta="Punto de partida">
								{(a) => (
									<select {...a} value={origen} onChange={(e) => setOrigen(e.target.value)}>
										<option value="">Plazos y bases de 2026</option>
										{filas.map((e) => (
											<option key={e.id} value={e.anio}>
												Copiar #EC {e.anio}
											</option>
										))}
									</select>
								)}
							</Campo>
						</div>
						<button className="boton" disabled={ocupado}>
							Crear edición
						</button>
					</form>
				</section>
			)}
		</>
	)
}

function Equipo() {
	const { filas, error } = useLista<{ correo: string; rol: Rol; asignadoPor: string }>(
		'roles',
		'en'
	)
	const [correo, setCorreo] = useState('')
	const [rol, setRol] = useState<Rol>('organizacion')
	const [ocupado, setOcupado] = useState(false)
	const [fallo, setFallo] = useState<unknown>(null)
	const [listo, setListo] = useState('')
	const propio = firebase().auth.currentUser?.email

	async function asignar(c: string, r: Rol | null) {
		setOcupado(true)
		setFallo(null)
		setListo('')
		try {
			await llamar('asignarRol', { correo: c, rol: r })
			setListo(
				r
					? `${c} ahora tiene el rol ${NOMBRE_ROL[r]}. Debe volver a entrar.`
					: `${c} ya no tiene acceso.`
			)
			if (r) setCorreo('')
		} catch (x) {
			setFallo(x)
		} finally {
			setOcupado(false)
		}
	}

	return (
		<>
			<Titulo>Equipo</Titulo>
			<AvisoError error={error ?? fallo} />
			{listo && <Aviso tipo="ok">{listo}</Aviso>}
			<section className="panel">
				<h2>Dar acceso</h2>
				<form
					onSubmit={(e) => {
						e.preventDefault()
						void asignar(correo.trim(), rol)
					}}
				>
					<div className="rejilla">
						<Campo etiqueta="Correo">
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
						<Campo etiqueta="Rol">
							{(a) => (
								<select {...a} value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
									<option value="organizacion">Organización: revisa y comunica</option>
									<option value="administrador">
										Administrador: además configura ediciones y roles
									</option>
									<option value="mentor">Mentor: acompaña colegios</option>
								</select>
							)}
						</Campo>
					</div>
					<button className="boton" disabled={ocupado}>
						Dar acceso
					</button>
				</form>
			</section>
			{filas === undefined && !error && <Cargando />}
			{!!filas?.length && (
				<section className="panel tabla">
					<table>
						<thead>
							<tr>
								<th>Persona</th>
								<th>Rol</th>
								<th>
									<span className="solo-lector">Acciones</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{filas.map((f) => (
								<tr key={f.id}>
									<td>{f.correo}</td>
									<td>{NOMBRE_ROL[f.rol]}</td>
									<td>
										{f.correo !== propio && (
											<button
												className="enlace"
												disabled={ocupado}
												aria-label={`Quitar acceso a ${f.correo}`}
												onClick={() => void asignar(f.correo, null)}
											>
												Quitar acceso
											</button>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</section>
			)}
			<Correo />
		</>
	)
}

const ACCIONES: Record<string, string> = {
	crearEdicion: 'Creó la edición',
	guardarEdicion: 'Modificó la edición',
	cambiarEstadoEdicion: 'Cambió el estado',
	guardarBases: 'Editó el borrador de las bases',
	publicarBases: 'Publicó las bases',
	asignarRol: 'Cambió un rol',
	importarDirectorio: 'Actualizó el directorio',
	crearParticipacion: 'Comenzó una inscripción',
	descartarInscripcion: 'Descartó un borrador',
	enviarInscripcion: 'Envió la inscripción',
	solicitarAutorizacion: 'Envió un enlace de firma',
	firmarAutorizacion: 'Firmó la autorización',
	declinarAutorizacion: 'No autorizó la participación',
	resolverInscripcion: 'Resolvió la inscripción',
	otorgarProrroga: 'Dio una prórroga',
	retirarParticipacion: 'Retiró al establecimiento',
	descalificarParticipacion: 'Descalificó al establecimiento',
	reincorporarParticipacion: 'Reincorporó al establecimiento',
	responderConsulta: 'Respondió una consulta',
	solicitarAcceso: 'Pidió acceso',
	resolverAcceso: 'Resolvió una solicitud de acceso',
	primerAdministrador: 'Registró la primera administración'
}

interface Registro {
	actor: { correo: string }
	accion: string
	objeto: string
	antes: unknown
	despues: unknown
	motivo: string | null
	en: Timestamp | null
}

function Auditoria() {
	const { filas, error } = useLista<Registro>('auditoria', 'en')
	if (error) return <AvisoError error={error} />
	if (!filas) return <Cargando />
	return (
		<>
			<Titulo>Auditoría</Titulo>
			<p>Últimos 100 cambios registrados.</p>
			{filas.length === 0 ? (
				<p>Todavía no hay cambios.</p>
			) : (
				<section className="panel tabla">
					<table>
						<thead>
							<tr>
								<th>Cuándo</th>
								<th>Quién</th>
								<th>Qué</th>
							</tr>
						</thead>
						<tbody>
							{filas.map((f) => (
								<tr key={f.id}>
									<td>
										{f.en?.toDate().toLocaleString('es-CL', {
											timeZone: 'America/Santiago',
											dateStyle: 'short',
											timeStyle: 'short'
										})}
									</td>
									<td>{f.actor.correo}</td>
									<td>
										{ACCIONES[f.accion] ?? f.accion} ({f.objeto})
										{f.motivo && <div>Motivo: {f.motivo}</div>}
										{(f.antes !== null || f.despues !== null) && (
											<details>
												<summary>Ver detalle</summary>
												<pre>{JSON.stringify({ antes: f.antes, después: f.despues }, null, 2)}</pre>
											</details>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</section>
			)}
		</>
	)
}
