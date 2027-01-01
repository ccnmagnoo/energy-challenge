import { useEffect, useState, type FormEvent } from 'react'
import { formatoFecha } from '../../../shared/dominio/fechas.ts'
import Texto from '../bases/Texto.tsx'
import Constancia, { type DatosConstancia } from '../Constancia.tsx'
import { configurado, llamar } from '../firebase.ts'
import Marco from '../Marco.tsx'
import { Aviso, AvisoError, Campo, Cargando, SinConfigurar } from '../ui.tsx'

type Estado =
	| {
			estado: 'pendiente'
			nombre: string
			texto: string
			venceEn: string
			direccion: { nombre: string; cargo: string }
	  }
	| { estado: 'firmada'; constancia: DatosConstancia }
	| { estado: 'declinada'; nombre: string }

export default function Firma() {
	// El código va después de # para que no llegue a los registros del servidor web.
	const [codigo] = useState(() => location.hash.slice(1))
	const [datos, setDatos] = useState<Estado | null>(null)
	const [inicial, setInicial] = useState<unknown>(null)
	useEffect(() => {
		if (configurado) llamar<Estado>('verAutorizacion', { codigo }).then(setDatos, setInicial)
	}, [codigo])

	if (!configurado)
		return (
			<Marco>
				<SinConfigurar />
			</Marco>
		)
	return (
		<Marco>
			{inicial ? (
				<section className="angosto">
					<AvisoError error={inicial} />
				</section>
			) : (
				!datos && <Cargando />
			)}
			{datos?.estado === 'firmada' && (
				<>
					<Aviso tipo="ok">La autorización está firmada. No necesitas hacer nada más.</Aviso>
					<Constancia c={datos.constancia} />
				</>
			)}
			{datos?.estado === 'declinada' && (
				<section className="panel angosto">
					<h1>No se autorizó la participación</h1>
					<p>
						Avisamos a quien inscribió a {datos.nombre}. Si cambias de opinión, pídele un enlace
						nuevo.
					</p>
				</section>
			)}
			{datos?.estado === 'pendiente' && (
				<Formulario codigo={codigo} d={datos} alTerminar={setDatos} />
			)}
		</Marco>
	)
}

function Formulario({
	codigo,
	d,
	alTerminar
}: {
	codigo: string
	d: Extract<Estado, { estado: 'pendiente' }>
	alTerminar: (e: Estado) => void
}) {
	const [nombre, setNombre] = useState(d.direccion.nombre)
	const [cargo, setCargo] = useState(d.direccion.cargo)
	const [acepta, setAcepta] = useState(false)
	const [declinar, setDeclinar] = useState(false)
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<unknown>(null)
	async function enviar(datos: object) {
		setOcupado(true)
		setError(null)
		try {
			alTerminar(await llamar<Estado>('firmarAutorizacion', { codigo, ...datos }))
		} catch (e) {
			setError(e)
			setOcupado(false)
		}
	}
	return (
		<section className="panel lectura">
			<h1>Autorización de {d.nombre}</h1>
			<Texto>{d.texto}</Texto>
			<AvisoError error={error} />
			{declinar ? (
				<>
					<h2>¿No autorizas la participación?</h2>
					<p>Avisaremos a quien inscribió el establecimiento y este enlace dejará de funcionar.</p>
					<div className="acciones">
						<button
							className="boton peligro"
							disabled={ocupado}
							onClick={() => void enviar({ declina: true })}
						>
							No autorizo
						</button>
						<button className="boton secundario" onClick={() => setDeclinar(false)}>
							Volver
						</button>
					</div>
				</>
			) : (
				<form
					onSubmit={(e: FormEvent) => {
						e.preventDefault()
						void enviar({ nombre, cargo, acepta })
					}}
				>
					<div className="rejilla">
						<Campo etiqueta="Nombre y apellido">
							{(a) => (
								<input
									{...a}
									required
									maxLength={120}
									autoComplete="name"
									value={nombre}
									onChange={(e) => setNombre(e.target.value)}
								/>
							)}
						</Campo>
						<Campo etiqueta="Cargo">
							{(a) => (
								<input
									{...a}
									required
									maxLength={120}
									value={cargo}
									onChange={(e) => setCargo(e.target.value)}
								/>
							)}
						</Campo>
					</div>
					<label className="casilla">
						<input
							type="checkbox"
							required
							checked={acepta}
							onChange={(e) => setAcepta(e.target.checked)}
						/>
						<span>
							Dirijo este establecimiento o tengo facultades para representarlo, y autorizo su
							participación.
						</span>
					</label>
					<div className="acciones">
						<button className="boton" disabled={ocupado}>
							Firmar autorización
						</button>
						<button type="button" className="enlace" onClick={() => setDeclinar(true)}>
							No autorizo
						</button>
					</div>
					<p className="ayuda">
						Este enlace vence el {formatoFecha(new Date(d.venceEn))}. Guardaremos tu nombre, cargo,
						correo y la fecha de firma.
					</p>
				</form>
			)}
		</section>
	)
}
