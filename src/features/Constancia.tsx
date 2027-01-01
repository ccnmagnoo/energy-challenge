import { formatoFecha } from '../../shared/dominio/fechas.ts'
import Texto from './bases/Texto.tsx'

export interface DatosConstancia {
	establecimiento: string
	rbd: number
	anio: number
	texto: string
	versionTexto: number
	nombre: string
	cargo: string
	correo: string
	firmadaEn: string
	hash: string
}

export default function Constancia({ c }: { c: DatosConstancia }) {
	return (
		<section className="panel lectura constancia">
			<h1>Constancia de autorización</h1>
			<p>
				<strong>{c.establecimiento}</strong> (RBD {c.rbd}) · #EnergyChallenge {c.anio}
			</p>
			<Texto>{c.texto}</Texto>
			<dl>
				<dt>Firmó</dt>
				<dd>
					{c.nombre}, {c.cargo}
				</dd>
				<dt>Correo</dt>
				<dd>{c.correo}</dd>
				<dt>Fecha</dt>
				<dd>{formatoFecha(new Date(c.firmadaEn))}</dd>
				<dt>Código de verificación</dt>
				<dd className="codigo">{c.hash}</dd>
			</dl>
			<button className="boton secundario no-imprimir" onClick={() => print()}>
				Imprimir o guardar como PDF
			</button>
		</section>
	)
}
