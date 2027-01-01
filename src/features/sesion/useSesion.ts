import { onIdTokenChanged, signOut, type User } from 'firebase/auth'
import { useEffect, useState } from 'react'
import type { Rol } from '../../../shared/dominio/edicion.ts'
import { configurado, firebase } from '../firebase.ts'

export type Sesion =
	| { estado: 'cargando' }
	| { estado: 'fuera' }
	| { estado: 'dentro'; usuario: User; rol: Rol | null }

export function useSesion(): Sesion {
	const [sesion, setSesion] = useState<Sesion>({ estado: 'cargando' })
	useEffect(() => {
		if (!configurado) return
		return onIdTokenChanged(firebase().auth, async (usuario) => {
			if (!usuario) return setSesion({ estado: 'fuera' })
			try {
				const { claims } = await usuario.getIdTokenResult()
				setSesion({ estado: 'dentro', usuario, rol: (claims.rol as Rol | undefined) ?? null })
			} catch {
				setSesion({ estado: 'fuera' })
			}
		})
	}, [])
	return sesion
}

export const salir = () => signOut(firebase().auth)
