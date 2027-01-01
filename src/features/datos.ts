import { doc, onSnapshot, type DocumentData } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { firebase } from './firebase.ts'

/** Escucha un documento. `dato` es undefined mientras carga y null si no existe. */
export function useDocumento<T = DocumentData>(ruta: string | null) {
	const [r, setR] = useState<{ ruta: string | null; dato?: T | null; error?: Error }>({ ruta })
	useEffect(() => {
		if (!ruta) return
		return onSnapshot(
			doc(firebase().db, ruta),
			(d) => setR({ ruta, dato: d.exists() ? (d.data() as T) : null }),
			() =>
				setR({
					ruta,
					error: new Error('No pudimos cargar los datos. Revisa tu conexión y recarga la página.')
				})
		)
	}, [ruta])
	// Evita mostrar por un instante los datos de la ruta anterior.
	return r.ruta === ruta ? { dato: r.dato, error: r.error } : { dato: undefined, error: undefined }
}
