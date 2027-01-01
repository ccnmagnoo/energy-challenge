import { collection, onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import type { RespuestaPublicada } from '../../shared/dominio/consultas.ts'
import { firebase } from './firebase.ts'

export type Publicada = RespuestaPublicada & { id: string }

/** Respuestas públicas de una edición, de la más reciente a la más antigua. */
export function useRespuestas(anio: number) {
	const [lista, setLista] = useState<Publicada[] | undefined>(undefined)
	const [error, setError] = useState<Error | null>(null)
	useEffect(
		() =>
			onSnapshot(
				collection(firebase().db, 'ediciones', String(anio), 'respuestas'),
				(s) =>
					setLista(
						s.docs
							.map((d) => ({ ...(d.data() as RespuestaPublicada), id: d.id }))
							.sort((a, b) => b.publicadaEn.localeCompare(a.publicadaEn))
					),
				() => setError(new Error('No pudimos cargar las respuestas. Recarga la página.'))
			),
		[anio]
	)
	return { lista, error }
}

export function Respuestas({ lista }: { lista: Publicada[] }) {
	return (
		<div className="respuestas">
			{lista.map((r) => (
				<details key={r.id}>
					<summary>{r.pregunta}</summary>
					<p className="saltos">{r.respuesta}</p>
				</details>
			))}
		</div>
	)
}
