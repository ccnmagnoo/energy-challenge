import { useEffect, useState } from 'react'
import { llamar } from '../firebase.ts'
import { Aviso, AvisoError, Cargando } from '../ui.tsx'

interface Estado {
	cuenta: string | null
	pendientes: number
	fallidos: number
	detalle: string | null
}

export default function Correo() {
	const [estado, setEstado] = useState<Estado>()
	const [fallo, setFallo] = useState<unknown>(null)
	const [listo, setListo] = useState('')
	const [ocupado, setOcupado] = useState(false)

	useEffect(() => {
		llamar<Estado>('verCorreo', {}).then(setEstado, setFallo)
	}, [])

	async function probar() {
		setOcupado(true)
		setFallo(null)
		setListo('')
		try {
			const { para } = await llamar<{ para: string }>('probarCorreo', {})
			setListo(`Enviamos una prueba a ${para}. Si no la ves, revisa el correo no deseado.`)
		} catch (x) {
			setFallo(x)
		} finally {
			setOcupado(false)
		}
	}

	return (
		<section className="panel">
			<h2>Envío de correos</h2>
			<AvisoError error={fallo} />
			{listo && <Aviso tipo="ok">{listo}</Aviso>}
			{!estado && !fallo && <Cargando />}
			{estado && (
				<>
					<p>
						{estado.cuenta ? (
							<>
								Los correos salen desde <strong>{estado.cuenta}</strong>.
							</>
						) : (
							'Falta conectar la cuenta de Gmail. Mientras tanto, los avisos esperan en cola hasta 7 días.'
						)}
					</p>
					<p>
						En cola: {estado.pendientes}. No entregados: {estado.fallidos}.
					</p>
					{estado.detalle && <Aviso tipo="error">{estado.detalle}</Aviso>}
					{estado.cuenta && (
						<button className="boton" disabled={ocupado} onClick={() => void probar()}>
							Enviarme una prueba
						</button>
					)}
				</>
			)}
		</section>
	)
}
