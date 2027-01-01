import type { Transaction } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import type { EdicionPublica } from '../../shared/dominio/edicion.ts'
import {
	aniosBase,
	detalleDe,
	type DetalleHistorial,
	type Historial,
	type RegistroHistorial
} from '../../shared/dominio/historial.ts'
import { calcularCumplimiento, type Participacion } from '../../shared/dominio/participacion.ts'
import { db, exigirSesion, invalido, opciones } from './base.ts'

/**
 * Al cerrar una edición, guarda cada participación admitida en el historial de su establecimiento.
 * Lee ahora y devuelve la escritura, porque en una transacción las lecturas van primero.
 */
export async function prepararHistorial(tx: Transaction, anio: number) {
	const e = (await tx.get(db.doc(`ediciones/${anio}`))).data() as EdicionPublica
	const s = await tx.get(
		db
			.collection('participaciones')
			.where('anio', '==', anio)
			.where('inscripcion', '==', 'admitida')
	)
	const refs = s.docs.map((d) => db.doc(`historial/${d.id}`))
	const previos = refs.length ? await tx.getAll(...refs) : []
	return () =>
		s.docs.forEach((d, i) => {
			const p = d.data() as Participacion
			const previo = previos[i].data() as RegistroHistorial | undefined
			const entregado = p.plan === 'entregado'
			const registro: RegistroHistorial = {
				anio,
				rbd: p.rbd,
				nombre: p.nombre,
				comuna: p.comuna,
				// El resultado lo escribe la publicación del ranking. Aquí solo se conserva.
				puesto: previo?.puesto ?? null,
				premio: previo?.premio ?? null,
				ahorro: previo?.ahorro ?? null,
				implemento: previo?.implemento ?? (entregado ? true : null)
			}
			tx.set(refs[i], registro)
			tx.set(
				refs[i].collection('privado').doc('detalle'),
				detalleDe(calcularCumplimiento(p, e), p.baja, entregado)
			)
		})
}

/** Historial del establecimiento de una participación. Lo privado, solo si ya fue admitida. */
export const verHistorial = onCall(opciones, async (req): Promise<Historial> => {
	const { uid } = exigirSesion(req)
	const id = req.data?.id
	if (typeof id !== 'string' || !/^\d{4}_\d{1,9}$/.test(id))
		throw invalido('La participación no es válida.')
	const p = (await db.doc(`participaciones/${id}`).get()).data() as Participacion | undefined
	const rol = (await getAuth().getUser(uid)).customClaims?.rol as string | undefined
	const equipo = rol === 'administrador' || rol === 'organizacion'
	if (!p || (!equipo && !p.miembros.includes(uid)))
		throw new HttpsError('permission-denied', 'No tienes permiso sobre este establecimiento.')
	const s = await db.collection('historial').where('rbd', '==', p.rbd).get()
	const conDetalle = equipo || p.inscripcion === 'admitida'
	const detalles =
		conDetalle && s.size
			? await db.getAll(...s.docs.map((d) => d.ref.collection('privado').doc('detalle')))
			: []
	const registros = s.docs
		.map((d, i) => ({
			...(d.data() as RegistroHistorial),
			detalle: (detalles[i]?.data() as DetalleHistorial | undefined) ?? null
		}))
		.filter((r) => r.anio !== p.anio)
		.sort((a, b) => b.anio - a.anio)
	return {
		registros,
		aniosBase: aniosBase(
			p.anio,
			registros.filter((r) => r.implemento).map((r) => r.anio)
		),
		ganoEn: registros.find((r) => r.puesto === 1 && r.anio < p.anio)?.anio ?? null
	}
})
