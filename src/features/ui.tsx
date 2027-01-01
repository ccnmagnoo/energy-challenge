import { useId, type ReactNode } from 'react'
import { ErrorServidor } from './firebase.ts'

/** Códigos que el servidor usa para señalar un campo; no son mensajes. */
const CAMPOS = ['motivo', 'resumen']

export function Aviso({ tipo, children }: { tipo: 'error' | 'ok' | 'info'; children: ReactNode }) {
	return (
		<div className={`aviso ${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>
			{children}
		</div>
	)
}

export function AvisoError({ error }: { error: unknown }) {
	if (!error) return null
	const detalles =
		error instanceof ErrorServidor ? error.detalles.filter((d) => !CAMPOS.includes(d)) : []
	return (
		<Aviso tipo="error">
			<p>{error instanceof Error ? error.message : 'Algo no funcionó. Inténtalo de nuevo.'}</p>
			{detalles.length > 0 && (
				<ul>
					{detalles.map((d) => (
						<li key={d}>{d}</li>
					))}
				</ul>
			)}
		</Aviso>
	)
}

export function Campo({
	etiqueta,
	ayuda,
	children
}: {
	etiqueta: string
	ayuda?: ReactNode
	children: (p: { id: string; 'aria-describedby'?: string }) => ReactNode
}) {
	const id = useId()
	return (
		<div className="campo">
			<label htmlFor={id}>{etiqueta}</label>
			{children({ id, ...(ayuda ? { 'aria-describedby': `${id}-ayuda` } : {}) })}
			{ayuda && (
				<div className="ayuda" id={`${id}-ayuda`}>
					{ayuda}
				</div>
			)}
		</div>
	)
}

export const Cargando = () => (
	<p className="cargando" role="status">
		Cargando…
	</p>
)

export const SinConfigurar = () => (
	<section className="panel angosto">
		<h1>Esta zona aún no está disponible</h1>
		<p>
			Falta conectar la app con su base de datos. Mientras tanto, puedes revisar la información del
			concurso.
		</p>
		<a className="boton" href="/">
			Ir al inicio
		</a>
	</section>
)
