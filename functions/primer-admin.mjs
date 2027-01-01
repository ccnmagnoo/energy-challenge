// Registra a la primera persona con administración. Después, los roles se asignan desde /admin/.
// Uso: node functions/primer-admin.mjs <id-del-proyecto> <correo>
// Requiere credenciales: gcloud auth application-default login
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const [projectId, correoCrudo] = process.argv.slice(2)
const correo = correoCrudo?.trim().toLowerCase()
if (!projectId || !correo?.includes('@')) {
	console.error('Uso: node functions/primer-admin.mjs <id-del-proyecto> <correo>')
	process.exit(1)
}
initializeApp({ projectId })
const auth = getAuth()
const db = getFirestore()

const existentes = await db.collection('roles').where('rol', '==', 'administrador').limit(1).get()
if (!existentes.empty) {
	console.error(`Ya hay una persona con administración: ${existentes.docs[0].data().correo}`)
	process.exit(1)
}
const cuenta = await auth.getUserByEmail(correo).catch((e) => {
	if (e.code !== 'auth/user-not-found') throw e
	return auth.createUser({ email: correo })
})
await auth.setCustomUserClaims(cuenta.uid, { ...cuenta.customClaims, rol: 'administrador' })
await auth.revokeRefreshTokens(cuenta.uid)
const actor = { uid: 'consola', correo: 'consola' }
const en = FieldValue.serverTimestamp()
await db
	.doc(`roles/${cuenta.uid}`)
	.set({ correo, rol: 'administrador', asignadoPor: 'consola', en })
await db.collection('auditoria').add({
	actor,
	accion: 'primerAdministrador',
	objeto: `usuarios/${cuenta.uid}`,
	antes: null,
	despues: 'administrador',
	motivo: null,
	en
})
console.log(`${correo} ya puede entrar en /admin/.`)
