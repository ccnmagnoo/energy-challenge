import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore, type Transaction } from 'firebase-admin/firestore'
import { setGlobalOptions } from 'firebase-functions/v2'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { anioValido, type Rol } from '../../shared/dominio/edicion.ts'

initializeApp()
export const db = getFirestore()

setGlobalOptions({ region: 'southamerica-west1', maxInstances: 5 })
export const opciones = { enforceAppCheck: process.env.EXIGIR_APP_CHECK === 'true' }

export interface Actor {
	uid: string
	correo: string
	rol: Rol | null
}

export const falla = (mensaje: string, detalles?: string[]) =>
	new HttpsError('failed-precondition', mensaje, detalles)
export const invalido = (mensaje: string) => new HttpsError('invalid-argument', mensaje)

/** Ejecuta una lectura de datos no confiables y convierte sus errores en respuesta 400. */
export function leer<T>(f: () => T): T {
	try {
		return f()
	} catch (e) {
		throw invalido(e instanceof Error ? e.message : 'Datos no válidos.')
	}
}

/** Exige una sesión con correo verificado, sin importar el rol. */
export function exigirSesion(req: CallableRequest): { uid: string; correo: string } {
	if (!req.auth || req.auth.token.email_verified !== true)
		throw new HttpsError('unauthenticated', 'Inicia sesión para continuar.')
	return { uid: req.auth.uid, correo: req.auth.token.email ?? '' }
}

/** El rol se lee de la cuenta y no del token, para que una baja rija de inmediato. */
export async function exigir(req: CallableRequest, ...roles: Rol[]): Promise<Actor> {
	const cuenta = await getAuth().getUser(exigirSesion(req).uid)
	const rol = (cuenta.customClaims?.rol as Rol | undefined) ?? null
	if (cuenta.disabled || !rol || !roles.includes(rol))
		throw new HttpsError('permission-denied', 'No tienes permiso para esta acción.')
	return { uid: cuenta.uid, correo: cuenta.email ?? '', rol }
}

export function auditar(
	tx: Transaction,
	actor: Pick<Actor, 'uid' | 'correo'>,
	accion: string,
	objeto: string,
	datos: { antes?: unknown; despues?: unknown; motivo?: string }
) {
	tx.create(db.collection('auditoria').doc(), {
		actor: { uid: actor.uid, correo: actor.correo },
		accion,
		objeto,
		antes: datos.antes ?? null,
		despues: datos.despues ?? null,
		motivo: datos.motivo ?? null,
		en: FieldValue.serverTimestamp()
	})
}

export function leerMotivo(x: unknown): string {
	if (x === undefined || x === null) return ''
	if (typeof x !== 'string' || x.length > 500) throw invalido('El motivo no es válido.')
	return x.trim()
}

export function leerAnio(x: unknown): number {
	if (!anioValido(x)) throw invalido('El año no es válido.')
	return x
}
