import { collection, limit, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import {
	CLAVES_HITO,
	etiquetaPremio,
	HITOS,
	type EdicionPublica
} from '../../shared/dominio/edicion.ts'
import { formatoFecha } from '../../shared/dominio/fechas.ts'
import { firebase } from './firebase.ts'

/** undefined mientras carga, null si no hay edición activa. */
export function useEdicionActiva() {
	const [edicion, setEdicion] = useState<EdicionPublica | null | undefined>(undefined)
	const [error, setError] = useState<Error | null>(null)
	useEffect(
		() =>
			onSnapshot(
				query(collection(firebase().db, 'ediciones'), where('estado', '==', 'activa'), limit(1)),
				(s) => setEdicion(s.empty ? null : (s.docs[0].data() as EdicionPublica)),
				() =>
					setError(
						new Error('No pudimos cargar la edición. Revisa tu conexión y recarga la página.')
					)
			),
		[]
	)
	return { edicion, error }
}

export function LineaDePlazos({ edicion }: { edicion: EdicionPublica }) {
	const ahora = new Date().toISOString()
	const claves = CLAVES_HITO.filter((k) => edicion.hitos[k]).sort((a, b) =>
		edicion.hitos[a]!.localeCompare(edicion.hitos[b]!)
	)
	const proximo = claves.find((k) => edicion.hitos[k]! > ahora)
	return (
		<ol className="plazos">
			{claves.map((k) => {
				const estado = k === proximo ? 'proximo' : edicion.hitos[k]! <= ahora ? 'pasado' : 'futuro'
				return (
					<li key={k} className={estado} aria-current={estado === 'proximo' ? 'step' : undefined}>
						<span className="nombre">
							{HITOS[k]}
							{estado === 'proximo' && <span className="marca">Próximo</span>}
							{estado === 'pasado' && <span className="solo-lector"> (ya pasó)</span>}
						</span>
						<time dateTime={edicion.hitos[k]}>{formatoFecha(new Date(edicion.hitos[k]!))}</time>
					</li>
				)
			})}
		</ol>
	)
}

export function ListaDePremios({ edicion }: { edicion: EdicionPublica }) {
	if (!edicion.premios.length) return <p>Los premios se anunciarán pronto.</p>
	return (
		<ul className="premios">
			{edicion.premios.map((p) => (
				<li key={p.id}>
					<h3>{etiquetaPremio(p)}</h3>
					{p.estado === 'confirmado' ? (
						<>
							<p className="premio">{p.nombre}</p>
							{p.descripcion && <p>{p.descripcion}</p>}
							{p.tipo === 'bono' && !!p.comunas?.length && (
								<p>
									Para {p.comunas.join(', ')}
									{p.distribuidora && `, con boleta ${p.distribuidora}`}.
								</p>
							)}
							{p.auspiciador && <p className="ayuda">Con el apoyo de {p.auspiciador}</p>}
						</>
					) : (
						<p>
							{p.estado === 'sorpresa'
								? 'Premio sorpresa'
								: 'Por confirmar: depende de los auspiciadores'}
						</p>
					)}
				</li>
			))}
		</ul>
	)
}
