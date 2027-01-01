import type { ReactNode } from 'react'
import { NOMBRE_ROL } from '../../shared/dominio/edicion.ts'
import logo from '../assets/ec-logo.svg'
import { salir, type Sesion } from './sesion/useSesion.ts'

export default function Marco({
	sesion,
	nav,
	children
}: {
	sesion?: Extract<Sesion, { estado: 'dentro' }>
	nav?: ReactNode
	children: ReactNode
}) {
	const esEquipo = sesion?.rol === 'administrador' || sesion?.rol === 'organizacion'
	const enAdmin = typeof location !== 'undefined' && location.pathname.startsWith('/admin')
	return (
		<>
			<header className="barra">
				<a href="/" className="marca-sitio">
					<img src={logo.src} alt="#EnergyChallenge, ir al inicio" />
				</a>
				{sesion && (
					<div className="cuenta">
						<span className="correo">{sesion.usuario.email}</span>
						{sesion.rol && <span className="rol">{NOMBRE_ROL[sesion.rol]}</span>}
						{esEquipo && (
							<a href={enAdmin ? '/app/' : '/admin/'}>
								{enAdmin ? 'Vista del colegio' : 'Administración'}
							</a>
						)}
						<button className="enlace" onClick={() => void salir()}>
							Salir
						</button>
					</div>
				)}
			</header>
			{nav}
			<main>{children}</main>
		</>
	)
}
