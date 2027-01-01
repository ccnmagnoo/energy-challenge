import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useState, type FormEvent } from 'react'
import {
	consultasAbiertas,
	LARGO_CONSULTA,
	parecidas,
	type Consulta,
	type TipoConsulta
} from '../../../shared/dominio/consultas.ts'
import type { EdicionPublica } from '../../../shared/dominio/edicion.ts'
import { formatoFecha } from '../../../shared/dominio/fechas.ts'
import { firebase, llamar } from '../firebase.ts'
import { Respuestas, useRespuestas } from '../Respuestas.tsx'
import { Aviso, AvisoError, Campo } from '../ui.tsx'

export default function Consultas({ edicion, uid }: { edicion: EdicionPublica; uid: string }) {
	const { lista, error: errorLista } = useRespuestas(edicion.anio)
	const [mias, setMias] = useState<(Consulta & { id: string })[]>([])
	const abiertas = consultasAbiertas(edicion, new Date())
	const [tipo, setTipo] = useState<TipoConsulta>(abiertas ? 'bases' : 'soporte')
	const [texto, setTexto] = useState('')
	const [ocupado, setOcupado] = useState(false)
	const [enviada, setEnviada] = useState(false)
	const [error, setError] = useState<unknown>(null)
	useEffect(
		() =>
			onSnapshot(
				query(collection(firebase().db, 'consultas'), where('uid', '==', uid)),
				(s) =>
					setMias(
						s.docs
							.map((d) => ({ ...(d.data() as Consulta), id: d.id }))
							.filter((c) => c.anio === edicion.anio)
							.sort((a, b) => b.creadaEn.localeCompare(a.creadaEn))
					),
				() => setError(new Error('No pudimos cargar tus consultas. Recarga la página.'))
			),
		[uid, edicion.anio]
	)
	const sugeridas = tipo === 'bases' ? parecidas(texto, lista ?? []) : []

	async function enviar(e: FormEvent) {
		e.preventDefault()
		setOcupado(true)
		setError(null)
		try {
			await llamar('enviarConsulta', { tipo, texto })
			setTexto('')
			setEnviada(true)
		} catch (x) {
			setError(x)
		} finally {
			setOcupado(false)
		}
	}

	return (
		<section className="panel rosa" id="consultas">
			<h2>Consultas</h2>
			<AvisoError error={errorLista} />
			{!!lista?.length && (
				<>
					<h3>Preguntas respondidas</h3>
					<Respuestas lista={lista} />
				</>
			)}
			{mias.length > 0 && (
				<>
					<h3>Tus consultas</h3>
					{mias.map((c) => (
						<div className="item" key={c.id}>
							<p className="saltos">
								<strong>{c.texto}</strong>
							</p>
							<p className="saltos">{c.respuesta ?? 'Esperando respuesta.'}</p>
						</div>
					))}
				</>
			)}
			<h3>Escribe a la organización</h3>
			<form onSubmit={enviar}>
				{abiertas ? (
					<fieldset>
						<legend>¿Sobre qué es?</legend>
						{(
							[
								['bases', 'Una duda sobre las bases. La respuesta se publicará sin tu nombre.'],
								['soporte', 'Mi caso particular. La respuesta será privada.']
							] as const
						).map(([v, t]) => (
							<label className="casilla" key={v}>
								<input
									type="radio"
									name="tipo-consulta"
									checked={tipo === v}
									onChange={() => setTipo(v)}
								/>
								<span>{t}</span>
							</label>
						))}
					</fieldset>
				) : (
					<p>
						El plazo para consultar sobre las bases ya terminó. Puedes pedir ayuda con tu caso; la
						respuesta será privada.
					</p>
				)}
				<Campo
					etiqueta="Tu consulta"
					ayuda={
						abiertas && edicion.hitos.cierreConsultas
							? `Las consultas sobre las bases se reciben hasta el ${formatoFecha(new Date(edicion.hitos.cierreConsultas))}.`
							: undefined
					}
				>
					{(a) => (
						<textarea
							{...a}
							required
							rows={4}
							minLength={5}
							maxLength={LARGO_CONSULTA}
							value={texto}
							onChange={(e) => {
								setTexto(e.target.value)
								setEnviada(false)
							}}
						/>
					)}
				</Campo>
				{sugeridas.length > 0 && (
					<Aviso tipo="info">
						<p>Quizás ya está respondida:</p>
						<Respuestas lista={sugeridas} />
					</Aviso>
				)}
				<AvisoError error={error} />
				{enviada && <Aviso tipo="ok">Recibimos tu consulta. Te avisaremos por correo.</Aviso>}
				<button className="boton" disabled={ocupado}>
					Enviar consulta
				</button>
			</form>
		</section>
	)
}
