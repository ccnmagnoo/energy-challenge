import type { ReactNode } from 'react'
import type { EdicionPublica } from '../../../shared/dominio/edicion.ts'
import {
	calcularCumplimiento,
	etapas,
	participa,
	plazoDe,
	type Participacion
} from '../../../shared/dominio/participacion.ts'
import { Portada, type Dato, type Escena } from '../Portada.tsx'

export interface Perfil {
	nombre: string
	cargo: string
	telefono: string
}

const DIA = 86_400_000
const dias = (plazo: string, ahora: Date) =>
	Math.max(0, Math.ceil((Date.parse(plazo) - ahora.getTime()) / DIA))

function escenaDe(p: Participacion | undefined): Escena {
	if (!p || p.baja || p.inscripcion === 'rechazada') return 'fiesta'
	if (participa(p)) return p.autorizacion === 'firmada' ? 'plan' : 'television'
	return 'luz'
}

/** Portada del panel del colegio: quién eres, qué sigue y cuánto falta. */
export default function Saludo({
	perfil,
	edicion,
	p,
	alEditar,
	children
}: {
	perfil: Perfil
	edicion: EdicionPublica | null | undefined
	p?: Participacion
	alEditar: () => void
	children?: ReactNode
}) {
	const ahora = new Date()
	const datos: Dato[] = []
	if (edicion && p && !p.baja) {
		const lista = etapas(edicion, p, ahora)
		datos.push({
			valor: `${lista.filter((e) => e.estado === 'lista').length} de ${lista.length}`,
			texto: 'etapas listas'
		})
		const proxima = lista
			.filter((e) => e.estado !== 'lista' && e.plazo && e.plazo > ahora.toISOString())
			.sort((a, b) => a.plazo!.localeCompare(b.plazo!))[0]
		if (proxima)
			datos.push({ valor: dias(proxima.plazo!, ahora), texto: `días para ${proxima.nombre}` })
	} else if (edicion && !p) {
		const cierre = plazoDe(edicion, null, 'cierreInscripcion')
		if (cierre > ahora.toISOString())
			datos.push({ valor: dias(cierre, ahora), texto: 'días para inscribirte' })
		const lugares = edicion.premios.length
		if (lugares) datos.push({ valor: lugares, texto: lugares === 1 ? 'premio' : 'premios' })
	}
	return (
		<Portada
			antetitulo={edicion ? `#EnergyChallenge ${edicion.anio}` : '#EnergyChallenge'}
			titulo="Hola,"
			destacado={perfil.nombre.split(' ')[0]}
			datos={datos}
			escena={escenaDe(p)}
			anillo={edicion && p && participa(p) ? calcularCumplimiento(p, edicion) : undefined}
		>
			{children && <div className="bajada">{children}</div>}
			<div className="acciones">
				{edicion && (
					<a className="boton secundario" href={`/rules/?anio=${edicion.anio}`}>
						Leer las bases
					</a>
				)}
				<button className="enlace" onClick={alEditar}>
					Editar mis datos
				</button>
			</div>
		</Portada>
	)
}
