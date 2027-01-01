import { initializeApp, type FirebaseApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'
import {
	connectFunctionsEmulator,
	getFunctions,
	httpsCallable,
	type Functions
} from 'firebase/functions'

const env = import.meta.env
const emulador = env.PUBLIC_EMULADOR === '1'

/** Sin esta configuración el sitio público funciona igual y las zonas con sesión lo avisan. */
export const configurado =
	emulador || Boolean(env.PUBLIC_FIREBASE_API_KEY && env.PUBLIC_FIREBASE_PROJECT_ID)

interface Servicios {
	app: FirebaseApp
	auth: Auth
	db: Firestore
	functions: Functions
}
let servicios: Servicios | null = null

export function firebase(): Servicios {
	if (servicios) return servicios
	const app = initializeApp(
		emulador
			? { apiKey: 'demo', projectId: 'demo-ec', authDomain: 'localhost' }
			: {
					apiKey: env.PUBLIC_FIREBASE_API_KEY,
					authDomain: env.PUBLIC_FIREBASE_AUTH_DOMAIN,
					projectId: env.PUBLIC_FIREBASE_PROJECT_ID,
					appId: env.PUBLIC_FIREBASE_APP_ID
				}
	)
	if (!emulador && env.PUBLIC_RECAPTCHA_SITE_KEY)
		initializeAppCheck(app, {
			provider: new ReCaptchaEnterpriseProvider(env.PUBLIC_RECAPTCHA_SITE_KEY),
			isTokenAutoRefreshEnabled: true
		})
	const auth = getAuth(app)
	auth.languageCode = 'es'
	const db = getFirestore(app)
	const functions = getFunctions(app, 'southamerica-west1')
	if (emulador) {
		connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
		connectFirestoreEmulator(db, '127.0.0.1', 8080)
		connectFunctionsEmulator(functions, '127.0.0.1', 5001)
	}
	servicios = { app, auth, db, functions }
	return servicios
}

export class ErrorServidor extends Error {
	detalles: string[]
	constructor(mensaje: string, detalles: string[]) {
		super(mensaje)
		this.detalles = detalles
	}
}

/** Llama a una función del servidor. Sus errores ya vienen escritos para la persona. */
export async function llamar<T>(nombre: string, datos: unknown): Promise<T> {
	try {
		return (await httpsCallable<unknown, T>(firebase().functions, nombre)(datos)).data
	} catch (e) {
		const x = e as { code?: string; message?: string; details?: unknown }
		const propio =
			x.code &&
			!['functions/internal', 'functions/unavailable', 'functions/unknown'].includes(x.code)
		throw new ErrorServidor(
			propio && x.message
				? // El SDK agrega al final el código HTTP, que no le sirve a la persona.
					x.message.replace(/ \[\d{3}\]$/, '')
				: 'No pudimos conectar con el servidor. Tus cambios siguen en pantalla; inténtalo de nuevo.',
			Array.isArray(x.details) ? x.details.filter((d) => typeof d === 'string') : []
		)
	}
}
