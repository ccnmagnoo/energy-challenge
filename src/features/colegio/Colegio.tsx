import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { useEffect, useState, type FormEvent } from 'react'
import { LineaDePlazos, ListaDePremios, useEdicionActiva } from '../Edicion.tsx'
import { configurado, firebase } from '../firebase.ts'
import { useDocumento } from '../datos.ts'
import Entrar from '../sesion/Entrar.tsx'
import { useSesion } from '../sesion/useSesion.ts'
import { AvisoError, Campo, Cargando, SinConfigurar } from '../ui.tsx'
import Marco from '../Marco.tsx'
import Concurso from './Concurso.tsx'
import Consultas from './Consultas.tsx'
import { ElegirColegio } from './Inscribir.tsx'

interface Perfil {
	nombre: string
	cargo: string
	telefono: string
}

export default function Colegio() {
	const sesion = useSesion()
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
				<Entrar />
			</Marco>
		)
	return (
		<Marco sesion={sesion}>
			<Inicio
				correo={sesion.usuario.email ?? ''}
				uid={sesion.usuario.uid}
				nombre={sesion.usuario.displayName ?? ''}
				key={sesion.usuario.uid}
			/>
		</Marco>
	)
}

function Inicio({ uid, nombre, correo }: { uid: string; nombre: string; correo: string }) {
	const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined)
	const [editar, setEditar] = useState(false)
	const [error, setError] = useState<Error | null>(null)
	useEffect(() => {
		getDoc(doc(firebase().db, 'usuarios', uid)).then(
			(d) => setPerfil(d.exists() ? (d.data() as Perfil) : null),
			() =>
				setError(new Error('No pudimos cargar tus datos. Revisa tu conexión y recarga la página.'))
		)
	}, [uid])

	if (error) return <AvisoError error={error} />
	if (perfil === undefined) return <Cargando />
	if (!perfil || editar)
		return (
			<FormularioPerfil
				uid={uid}
				inicial={perfil ?? { nombre, cargo: '', telefono: '' }}
				nuevo={!perfil}
				alGuardar={(p) => {
					setPerfil(p)
					setEditar(false)
				}}
				alCancelar={perfil ? () => setEditar(false) : undefined}
			/>
		)
	return <Panel uid={uid} correo={correo} perfil={perfil} alEditar={() => setEditar(true)} />
}

function Panel({
	uid,
	correo,
	perfil,
	alEditar
}: {
	uid: string
	correo: string
	perfil: Perfil
	alEditar: () => void
}) {
	const { edicion, error } = useEdicionActiva()
	const { dato: miembro } = useDocumento<{ participacion: string }>(
		edicion ? `ediciones/${edicion.anio}/miembros/${uid}` : null
	)
	return (
		<>
			<header className="encabezado">
				<div>
					<h1>Hola, {perfil.nombre.split(' ')[0]}</h1>
					<p>
						{perfil.cargo}
						{perfil.cargo && ' · '}
						<button className="enlace" onClick={alEditar}>
							Editar mis datos
						</button>
					</p>
				</div>
			</header>
			<AvisoError error={error} />
			{edicion === undefined && !error && <Cargando />}
			{edicion === null && (
				<section className="panel">
					<h2>No hay una edición en curso</h2>
					<p>Cuando se abra la próxima edición, verás aquí sus plazos y premios.</p>
					<a className="boton secundario" href="/ranking/">
						Ver ganadores anteriores
					</a>
				</section>
			)}
			{edicion && miembro === undefined && <Cargando />}
			{edicion && miembro && (
				<Concurso id={miembro.participacion} edicion={edicion} uid={uid} correo={correo} />
			)}
			{edicion && miembro === null && (
				<>
					<ElegirColegio edicion={edicion} />
					<div className="dos-columnas">
						<section className="panel">
							<h2>Plazos de #EC {edicion.anio}</h2>
							<LineaDePlazos edicion={edicion} />
							<a href={`/rules/?anio=${edicion.anio}`}>Leer las bases</a>
						</section>
						<section className="panel">
							<h2>Premios</h2>
							<ListaDePremios edicion={edicion} />
						</section>
					</div>
				</>
			)}
			{edicion && miembro !== undefined && <Consultas edicion={edicion} uid={uid} />}
		</>
	)
}

function FormularioPerfil({
	uid,
	inicial,
	nuevo,
	alGuardar,
	alCancelar
}: {
	uid: string
	inicial: Perfil
	nuevo: boolean
	alGuardar: (p: Perfil) => void
	alCancelar?: () => void
}) {
	const [p, setP] = useState(inicial)
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<Error | null>(null)
	async function guardar(e: FormEvent) {
		e.preventDefault()
		const limpio = { nombre: p.nombre.trim(), cargo: p.cargo.trim(), telefono: p.telefono.trim() }
		if (!limpio.nombre) return setError(new Error('Escribe tu nombre.'))
		setOcupado(true)
		setError(null)
		try {
			await setDoc(doc(firebase().db, 'usuarios', uid), {
				...limpio,
				actualizadoEn: serverTimestamp()
			})
			alGuardar(limpio)
		} catch {
			setError(new Error('No pudimos guardar. Lo que escribiste sigue aquí; inténtalo de nuevo.'))
			setOcupado(false)
		}
	}
	return (
		<section className="panel angosto">
			<h1>{nuevo ? 'Cuéntanos quién eres' : 'Mis datos'}</h1>
			<p>La organización usará estos datos solo para contactarte por el concurso.</p>
			<AvisoError error={error} />
			<form onSubmit={guardar}>
				<Campo etiqueta="Nombre y apellido">
					{(a) => (
						<input
							{...a}
							required
							maxLength={120}
							autoComplete="name"
							value={p.nombre}
							onChange={(e) => setP({ ...p, nombre: e.target.value })}
						/>
					)}
				</Campo>
				<Campo etiqueta="Cargo" ayuda="Por ejemplo, docente de ciencias.">
					{(a) => (
						<input
							{...a}
							maxLength={120}
							autoComplete="organization-title"
							value={p.cargo}
							onChange={(e) => setP({ ...p, cargo: e.target.value })}
						/>
					)}
				</Campo>
				<Campo etiqueta="Teléfono institucional (opcional)">
					{(a) => (
						<input
							{...a}
							type="tel"
							maxLength={30}
							autoComplete="tel"
							value={p.telefono}
							onChange={(e) => setP({ ...p, telefono: e.target.value })}
						/>
					)}
				</Campo>
				<div className="acciones">
					<button className="boton" disabled={ocupado}>
						Guardar
					</button>
					{alCancelar && (
						<button type="button" className="boton secundario" onClick={alCancelar}>
							Cancelar
						</button>
					)}
				</div>
			</form>
		</section>
	)
}
