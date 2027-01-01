import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useState, type FormEvent } from 'react'
import {
	LARGO_CONSULTA,
	type Consulta,
	type TipoConsulta
} from '../../../shared/dominio/consultas.ts'
import type { EdicionPublica } from '../../../shared/dominio/edicion.ts'
import { formatoFecha } from '../../../shared/dominio/fechas.ts'
import { useEdicionActiva } from '../Edicion.tsx'
import { firebase, llamar } from '../firebase.ts'
import { useRespuestas } from '../Respuestas.tsx'
import { Titulo } from '../Portada.tsx'
import { AvisoError, Campo, Cargando } from '../ui.tsx'

type Fila = Consulta & { id: string }

export default function Consultas() {
	const { edicion, error } = useEdicionActiva()
	if (error) return <AvisoError error={error} />
	if (edicion === undefined) return <Cargando />
	if (edicion === null)
		return (
			<>
				<Titulo>Consultas</Titulo>
				<p>No hay una edición activa.</p>
			</>
		)
	return <Lista edicion={edicion} />
}

function Lista({ edicion }: { edicion: EdicionPublica }) {
	const [filas, setFilas] = useState<Fila[] | null>(null)
	const [error, setError] = useState<Error | null>(null)
	const { lista: publicadas } = useRespuestas(edicion.anio)
	useEffect(
		() =>
			onSnapshot(
				query(collection(firebase().db, 'consultas'), where('anio', '==', edicion.anio)),
				(s) => setFilas(s.docs.map((d) => ({ ...(d.data() as Consulta), id: d.id }))),
				() => setError(new Error('No pudimos cargar las consultas. Recarga la página.'))
			),
		[edicion.anio]
	)
	if (error) return <AvisoError error={error} />
	if (!filas) return <Cargando />
	// Primero las más antiguas sin responder; luego las últimas respondidas.
	const pendientes = filas
		.filter((c) => c.respuesta === null)
		.sort((a, b) => a.creadaEn.localeCompare(b.creadaEn))
	const respondidas = filas
		.filter((c) => c.respuesta !== null)
		.sort((a, b) => b.respondidaEn!.localeCompare(a.respondidaEn!))
	return (
		<>
			<Titulo>Consultas #EC {edicion.anio}</Titulo>
			<h2>Por responder ({pendientes.length})</h2>
			{pendientes.length === 0 && <p>No hay consultas pendientes.</p>}
			{pendientes.map((c) => (
				<section className="panel" key={c.id}>
					<Encabezado c={c} />
					<Responder c={c} publicada="" />
				</section>
			))}
			{respondidas.length > 0 && <h2>Respondidas</h2>}
			{respondidas.map((c) => (
				<section className="panel" key={c.id}>
					<Encabezado c={c} />
					<p className="saltos">{c.respuesta}</p>
					<p className="ayuda">{c.tipo === 'bases' ? 'Publicada para todos' : 'Privada'}</p>
					{(c.tipo === 'soporte' || publicadas) && (
						<details>
							<summary>Corregir la respuesta</summary>
							<Responder
								key={c.revision}
								c={c}
								publicada={publicadas?.find((r) => r.id === c.id)?.pregunta ?? ''}
							/>
						</details>
					)}
				</section>
			))}
		</>
	)
}

const Encabezado = ({ c }: { c: Fila }) => (
	<>
		<p className="saltos">
			<strong>{c.texto}</strong>
		</p>
		<p className="ayuda">
			{[c.nombre, c.establecimiento, c.correo].filter(Boolean).join(' · ')} ·{' '}
			{formatoFecha(new Date(c.creadaEn))}
		</p>
	</>
)

function Responder({ c, publicada }: { c: Fila; publicada: string }) {
	const yaPublica = c.respuesta !== null && c.tipo === 'bases'
	const [tipo, setTipo] = useState<TipoConsulta>(c.tipo)
	const [pregunta, setPregunta] = useState(publicada || c.texto)
	const [respuesta, setRespuesta] = useState(c.respuesta ?? '')
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<unknown>(null)
	async function enviar(e: FormEvent) {
		e.preventDefault()
		setOcupado(true)
		setError(null)
		try {
			await llamar('responderConsulta', {
				id: c.id,
				revision: c.revision,
				tipo,
				pregunta,
				respuesta
			})
		} catch (x) {
			setError(x)
		} finally {
			setOcupado(false)
		}
	}
	return (
		<form onSubmit={enviar}>
			{!yaPublica && (
				<fieldset>
					<legend>Quién verá la respuesta</legend>
					{(
						[
							['bases', 'Todos: interpreta las bases'],
							['soporte', 'Solo quien preguntó: es un caso particular']
						] as const
					).map(([v, t]) => (
						<label className="casilla" key={v}>
							<input
								type="radio"
								name={`tipo-${c.id}`}
								checked={tipo === v}
								onChange={() => setTipo(v)}
							/>
							<span>{t}</span>
						</label>
					))}
				</fieldset>
			)}
			{tipo === 'bases' && (
				<Campo
					etiqueta="Pregunta que se publicará"
					ayuda="Quita cualquier dato que permita reconocer a la persona o al colegio."
				>
					{(a) => (
						<textarea
							{...a}
							required
							maxLength={LARGO_CONSULTA}
							value={pregunta}
							onChange={(e) => setPregunta(e.target.value)}
						/>
					)}
				</Campo>
			)}
			<Campo etiqueta="Respuesta">
				{(a) => (
					<textarea
						{...a}
						required
						rows={4}
						maxLength={LARGO_CONSULTA}
						value={respuesta}
						onChange={(e) => setRespuesta(e.target.value)}
					/>
				)}
			</Campo>
			<AvisoError error={error} />
			<button className="boton" disabled={ocupado}>
				{tipo === 'bases' ? 'Publicar respuesta' : 'Responder en privado'}
			</button>
		</form>
	)
}
