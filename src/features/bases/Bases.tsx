import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { reemplazar, valoresDeBases, type BasesPublicadas } from '../../../shared/dominio/bases.ts'
import type { EdicionPublica } from '../../../shared/dominio/edicion.ts'
import { ListaDePremios } from '../Edicion.tsx'
import { configurado, firebase } from '../firebase.ts'
import Marco from '../Marco.tsx'
import { Aviso, AvisoError, Cargando, SinConfigurar } from '../ui.tsx'
import { Respuestas, useRespuestas } from '../Respuestas.tsx'
import Texto from './Texto.tsx'

function anioPedido(): number | null {
	const t =
		/^\/rules\/(\d{4})\/?$/.exec(location.pathname)?.[1] ??
		new URLSearchParams(location.search).get('anio')
	return t && /^\d{4}$/.test(t) ? Number(t) : null
}

async function cargar(pedida: number | null) {
	const { db } = firebase()
	const anio = anioPedido()
	const edicion = anio
		? (
				await getDoc(doc(db, 'ediciones', String(anio))).catch((e) => {
					// Una edición en preparación o inexistente no es legible para el público.
					if (e?.code === 'permission-denied') return null
					throw e
				})
			)?.data()
		: (
				await getDocs(query(collection(db, 'ediciones'), where('estado', '==', 'activa'), limit(1)))
			).docs[0]?.data()
	const e = edicion as EdicionPublica | undefined
	if (!e?.basesVersion) return null
	const version = pedida ?? e.basesVersion
	const b = await getDoc(doc(db, 'ediciones', String(e.anio), 'bases', `v${version}`))
	return b.exists() ? { edicion: e, bases: b.data() as BasesPublicadas } : null
}

export default function Bases() {
	const [datos, setDatos] = useState<Awaited<ReturnType<typeof cargar>> | undefined>(undefined)
	const [version, setVersion] = useState<number | null>(null)
	const [error, setError] = useState<Error | null>(null)
	useEffect(() => {
		if (!configurado) return
		let vigente = true
		cargar(version).then(
			(d) => vigente && setDatos(d),
			() =>
				vigente &&
				setError(new Error('No pudimos cargar las bases. Revisa tu conexión y recarga la página.'))
		)
		return () => {
			vigente = false
		}
	}, [version])

	if (!configurado)
		return (
			<Marco>
				<SinConfigurar />
			</Marco>
		)
	if (error)
		return (
			<Marco>
				<AvisoError error={error} />
			</Marco>
		)
	if (datos === undefined)
		return (
			<Marco>
				<Cargando />
			</Marco>
		)
	if (datos === null)
		return (
			<Marco>
				<section className="panel angosto">
					<h1>Las bases aún no están publicadas</h1>
					<p>Puedes revisar las de la edición 2026 mientras tanto.</p>
					<a className="boton" href="/rules/2026/">
						Bases 2026
					</a>
				</section>
			</Marco>
		)

	const { edicion, bases } = datos
	const actual = bases.version === edicion.basesVersion
	// La versión vigente muestra siempre los plazos actuales; las antiguas, los de su publicación.
	const valores = actual ? valoresDeBases(edicion) : bases.valores
	return (
		<Marco>
			<article className="panel lectura">
				<h1>Bases #EC {edicion.anio}</h1>
				<p className="ayuda">
					Versión {bases.version}, publicada el{' '}
					{new Date(bases.publicadaEn).toLocaleDateString('es-CL', {
						dateStyle: 'long',
						timeZone: 'America/Santiago'
					})}
					. {bases.resumen}
				</p>
				{edicion.estado === 'revocada' && (
					<Aviso tipo="error">Esta edición fue revocada. {edicion.motivoRevocacion}</Aviso>
				)}
				{!actual && (
					<Aviso tipo="info">Estás leyendo una versión anterior. Ya no está vigente.</Aviso>
				)}
				{bases.secciones.map((s) => (
					<section key={s.id}>
						<h2>{reemplazar(s.titulo, valores)}</h2>
						<Texto>{reemplazar(s.texto, valores)}</Texto>
					</section>
				))}
				{actual && edicion.premios.length > 0 && (
					<section>
						<h2>Premios</h2>
						<ListaDePremios edicion={edicion} />
					</section>
				)}
				{actual && <PreguntasRespondidas anio={edicion.anio} />}
				{edicion.basesVersion! > 1 && (
					<nav aria-label="Versiones de las bases" className="acciones">
						{Array.from({ length: edicion.basesVersion! }, (_, i) => i + 1).map((v) => (
							<button
								key={v}
								className="boton secundario"
								disabled={v === bases.version}
								onClick={() => {
									setVersion(v)
									scrollTo(0, 0)
								}}
							>
								Versión {v}
							</button>
						))}
					</nav>
				)}
			</article>
		</Marco>
	)
}

function PreguntasRespondidas({ anio }: { anio: number }) {
	const { lista, error } = useRespuestas(anio)
	if (error) return <AvisoError error={error} />
	if (!lista?.length) return null
	return (
		<section>
			<h2>Preguntas respondidas</h2>
			<Respuestas lista={lista} />
		</section>
	)
}
