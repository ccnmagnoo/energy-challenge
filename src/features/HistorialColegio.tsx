import { useEffect, useState } from 'react'
import type { Historial } from '../../shared/dominio/historial.ts'
import { llamar } from './firebase.ts'
import { AvisoError, Cargando } from './ui.tsx'

const SIN = 'Sin registro'
const siNo = (x: boolean | null) => (x === null ? SIN : x ? 'Sí' : 'No')

/** `version` cambia cuando conviene volver a pedir los datos, por ejemplo al ser admitido. */
export default function HistorialColegio({ id, version }: { id: string; version: string }) {
	const [h, setH] = useState<Historial | null>(null)
	const [error, setError] = useState<unknown>(null)
	useEffect(() => {
		let vigente = true
		llamar<Historial>('verHistorial', { id }).then(
			(r) => vigente && setH(r),
			(e) => vigente && setError(e)
		)
		return () => {
			vigente = false
		}
	}, [id, version])
	return (
		<section className="panel tabla oro">
			<h2>Participaciones anteriores</h2>
			{error ? <AvisoError error={error} /> : !h && <Cargando />}
			{h && h.registros.length === 0 && (
				<p>
					Aún no hay ediciones anteriores registradas para este establecimiento. Los resultados de
					2022 a 2026 están en revisión.
				</p>
			)}
			{h && h.registros.length > 0 && (
				<>
					{h.ganoEn && (
						<p>
							Obtuvo el 1.er lugar en {h.ganoEn}. Si las bases excluyen a los ganadores anteriores,
							no puede volver a competir.
						</p>
					)}
					<p>
						{h.aniosBase.length === 1
							? `Su línea base puede ser del año ${h.aniosBase[0]}.`
							: `Por los planes que ya implementó, su línea base puede ser de ${new Intl.ListFormat('es-CL', { type: 'disjunction' }).format(h.aniosBase.map(String))}.`}
					</p>
					<table>
						<thead>
							<tr>
								<th scope="col">Edición</th>
								<th scope="col">Lugar</th>
								<th scope="col">Premio</th>
								<th scope="col">Ahorro</th>
								<th scope="col">Implementó un plan</th>
								<th scope="col">Cumplimiento</th>
							</tr>
						</thead>
						<tbody>
							{h.registros.map((r) => (
								<tr key={r.anio}>
									<th scope="row">{r.anio}</th>
									<td>
										{r.detalle?.baja === 'retirada'
											? 'Se retiró'
											: r.detalle?.baja === 'descalificada'
												? 'Descalificado'
												: r.puesto
													? `${r.puesto}.º`
													: SIN}
									</td>
									<td>{r.premio ?? SIN}</td>
									<td>
										{r.ahorro === null
											? SIN
											: `${r.ahorro.toLocaleString('es-CL', { maximumFractionDigits: 1 })}\u00a0%`}
									</td>
									<td>{siNo(r.implemento)}</td>
									<td>
										{r.detalle?.cumplimiento == null
											? SIN
											: `${Math.round(r.detalle.cumplimiento)}\u00a0%`}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</>
			)}
		</section>
	)
}
