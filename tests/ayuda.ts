import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const PROYECTO = process.env.GCLOUD_PROJECT ?? 'demo-ec'
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
export const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')

initializeApp()
export const db = getFirestore()

export async function token(correo: string, rol?: string, emailVerified = true): Promise<string> {
	const auth = getAuth()
	const u = await auth
		.getUserByEmail(correo)
		.catch(() => auth.createUser({ email: correo, emailVerified }))
	if (rol) await auth.setCustomUserClaims(u.uid, { rol })
	const r = await fetch(
		`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=x`,
		{
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ token: await auth.createCustomToken(u.uid), returnSecureToken: true })
		}
	)
	return (await r.json()).idToken
}

export async function llamar(nombre: string, data: unknown, idToken?: string) {
	const r = await fetch(`http://127.0.0.1:5001/${PROYECTO}/southamerica-west1/${nombre}`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			...(idToken ? { authorization: `Bearer ${idToken}` } : {})
		},
		body: JSON.stringify({ data })
	})
	return r.json()
}

/** Entorno de reglas, con la base de datos vacía. */
export async function entorno(): Promise<RulesTestEnvironment> {
	const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':')
	const env = await initializeTestEnvironment({
		projectId: PROYECTO,
		firestore: { host, port: Number(port), rules: readFileSync('firestore.rules', 'utf8') }
	})
	await env.clearFirestore()
	return env
}
