import type { ReactNode } from 'react'
import {
	COMPONENTES,
	type Componente,
	type Cumplimiento
} from '../../shared/dominio/participacion.ts'
import luz from '../assets/app/gatitos-light.webp'
import plan from '../assets/app/gatitos-plan.webp'
import fiesta from '../assets/app/gatitos-rock.webp'
import ciencia from '../assets/app/gatitos-science.webp'
import television from '../assets/app/gatitos-tv.webp'
import desenchufar from '../assets/app/gatitos-unplug.webp'
import ganadores from '../assets/app/gatitos-winner.webp'

/** Escenas del concurso. Son decorativas: el texto de la pantalla nunca depende de ellas. */
const ESCENAS = { luz, plan, fiesta, ciencia, television, desenchufar, ganadores }
export type Escena = keyof typeof ESCENAS

export const Arte = ({ escena, children }: { escena: Escena; children?: ReactNode }) => (
	<figure className="arte">
		<img src={ESCENAS[escena].src} alt="" />
		{children}
	</figure>
)

export interface Dato {
	valor: ReactNode
	texto: string
}

/** Encabezado principal, en el estilo de /ranking/. */
export function Portada({
	antetitulo,
	titulo,
	destacado,
	datos = [],
	escena,
	anillo,
	children
}: {
	antetitulo: string
	titulo: string
	destacado: string
	datos?: Dato[]
	escena?: Escena
	anillo?: Cumplimiento
	children?: ReactNode
}) {
	return (
		<header className={`portada${escena ? '' : ' sin-arte'}`}>
			<div>
				<p className="antetitulo">⚡ {antetitulo}</p>
				<h1>
					{titulo} <span className="degradado">{destacado}</span>
				</h1>
				{children}
				{datos.length > 0 && (
					<dl className="datos">
						{datos.map((d) => (
							<div key={d.texto}>
								<dt>{d.texto}</dt>
								<dd>{d.valor}</dd>
							</div>
						))}
					</dl>
				)}
			</div>
			{escena && <Arte escena={escena}>{anillo && <Anillo c={anillo} />}</Arte>}
		</header>
	)
}

/** Título de las pantallas de administración. `estado` es una etiqueta junto al título. */
export const Titulo = ({ children, estado }: { children: ReactNode; estado?: ReactNode }) => (
	<header className="titulo">
		<h1>
			<span className="degradado">{children}</span>
			{estado}
		</h1>
	</header>
)

export const TONO: Record<Componente, string> = {
	inscripcion: 'var(--t-inscripcion)',
	autorizacion: 'var(--t-autorizacion)',
	plan: 'var(--t-plan)',
	fechas: 'var(--t-fechas)',
	avance: 'var(--t-ejecucion)',
	reporte: 'var(--t-boletas)'
}

const RADIO = 50
const punto = (grados: number) => {
	const a = ((grados - 90) * Math.PI) / 180
	return `${(60 + RADIO * Math.cos(a)).toFixed(2)} ${(60 + RADIO * Math.sin(a)).toFixed(2)}`
}
const arco = (desde: number, hasta: number) =>
	`M ${punto(desde)} A ${RADIO} ${RADIO} 0 0 1 ${punto(hasta)}`

/** El anillo del logo como medidor: un arco por componente, lleno según su porcentaje. */
function Anillo({ c }: { c: Cumplimiento }) {
	const LARGO = 46
	return (
		<div className="anillo">
			<svg viewBox="0 0 120 120" role="img" aria-label={`Cumplimiento: ${Math.round(c.total)} %`}>
				{(Object.keys(COMPONENTES) as Componente[]).map((k, i) => {
					const inicio = i * 60 + 7
					const lleno = (c.componentes[k] / 100) * LARGO
					return (
						<g key={k} fill="none" strokeWidth="9" strokeLinecap="round" stroke={TONO[k]}>
							<path d={arco(inicio, inicio + LARGO)} opacity="0.22" />
							{lleno > 0 && <path d={arco(inicio, inicio + lleno)} />}
						</g>
					)
				})}
				<text x="60" y="64">
					{Math.round(c.total)} %
				</text>
				<text className="sub" x="60" y="78">
					cumplimiento
				</text>
			</svg>
		</div>
	)
}
