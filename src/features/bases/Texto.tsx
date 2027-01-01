import type { ReactNode } from 'react'

const negrita = (t: string): ReactNode[] =>
	t.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x))

/** Texto simple con párrafos, listas "- " y **negrita**. Nunca interpreta HTML. */
export default function Texto({ children }: { children: string }) {
	return (
		<>
			{children.split(/\n\s*\n/).map((bloque, i) => {
				const lineas = bloque.split('\n').filter((l) => l.trim())
				const esLista = lineas.length > 0 && lineas.every((l) => l.trim().startsWith('- '))
				return esLista ? (
					<ul key={i}>
						{lineas.map((l, j) => (
							<li key={j}>{negrita(l.trim().slice(2))}</li>
						))}
					</ul>
				) : (
					<p key={i}>{negrita(lineas.join(' '))}</p>
				)
			})}
		</>
	)
}
