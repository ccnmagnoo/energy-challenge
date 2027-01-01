import {
	GoogleAuthProvider,
	isSignInWithEmailLink,
	sendSignInLinkToEmail,
	signInWithEmailLink,
	signInWithPopup
} from 'firebase/auth'
import { useEffect, useState, type FormEvent } from 'react'
import { firebase } from '../firebase.ts'
import { Arte } from '../Portada.tsx'
import { Aviso, AvisoError, Campo } from '../ui.tsx'

const CLAVE = 'ec-correo'

function mensaje(e: unknown): Error | null {
	switch ((e as { code?: string }).code) {
		case 'auth/popup-closed-by-user':
		case 'auth/cancelled-popup-request':
			return null
		case 'auth/popup-blocked':
			return new Error(
				'El navegador bloqueó la ventana de Google. Permítela o entra con tu correo.'
			)
		case 'auth/invalid-action-code':
		case 'auth/expired-action-code':
			return new Error('Este enlace ya se usó o venció. Pide uno nuevo.')
		case 'auth/invalid-email':
			return new Error('El correo no coincide con el que pidió el enlace, o no es válido.')
		case 'auth/too-many-requests':
		case 'auth/quota-exceeded':
			return new Error('Se pidieron demasiados enlaces. Espera unos minutos o entra con Google.')
		default:
			return new Error('No pudimos iniciar tu sesión. Revisa tu conexión e inténtalo de nuevo.')
	}
}

export default function Entrar({ titulo = 'Entra a tu concurso' }: { titulo?: string }) {
	const [correo, setCorreo] = useState('')
	const [enviadoA, setEnviadoA] = useState('')
	const [ocupado, setOcupado] = useState(false)
	const [error, setError] = useState<Error | null>(null)
	const [conEnlace, setConEnlace] = useState(() =>
		isSignInWithEmailLink(firebase().auth, location.href)
	)

	async function intentar(f: () => Promise<unknown>) {
		setOcupado(true)
		setError(null)
		try {
			await f()
		} catch (e) {
			setError(mensaje(e))
			return e
		} finally {
			setOcupado(false)
		}
	}

	async function completar(c: string) {
		const e = await intentar(async () => {
			await signInWithEmailLink(firebase().auth, c, location.href)
			localStorage.removeItem(CLAVE)
			history.replaceState(null, '', location.pathname)
		})
		const codigo = (e as { code?: string } | undefined)?.code ?? ''
		if (codigo.includes('action-code')) {
			history.replaceState(null, '', location.pathname)
			setConEnlace(false)
		}
	}

	useEffect(() => {
		const guardado = localStorage.getItem(CLAVE)
		if (conEnlace && guardado) void completar(guardado)
		// Solo al abrir la página desde el correo.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])

	function enviar(ev: FormEvent) {
		ev.preventDefault()
		const c = correo.trim().toLowerCase()
		if (conEnlace) return void completar(c)
		void intentar(async () => {
			await sendSignInLinkToEmail(firebase().auth, c, {
				url: location.origin + location.pathname,
				handleCodeInApp: true
			})
			localStorage.setItem(CLAVE, c)
			setEnviadoA(c)
		})
	}

	if (enviadoA)
		return (
			<section className="panel angosto">
				<h1>Revisa tu correo</h1>
				<p>
					Enviamos un enlace para entrar a <strong>{enviadoA}</strong>. Si no aparece en unos
					minutos, revisa la carpeta de spam.
				</p>
				<button className="boton secundario" onClick={() => setEnviadoA('')}>
					Usar otro correo
				</button>
			</section>
		)

	return (
		<div className="entrada">
			<section className="panel">
				<h1>{conEnlace ? 'Confirma tu correo' : titulo}</h1>
				<p>
					{conEnlace
						? 'Abriste el enlace en otro dispositivo o navegador. Escribe el correo con el que lo pediste.'
						: 'Te enviaremos un enlace a tu correo. No necesitas contraseña.'}
				</p>
				<AvisoError error={error} />
				<form onSubmit={enviar}>
					<Campo etiqueta="Correo">
						{(p) => (
							<input
								{...p}
								type="email"
								autoComplete="email"
								required
								value={correo}
								onChange={(e) => setCorreo(e.target.value)}
							/>
						)}
					</Campo>
					<button className="boton ancho" disabled={ocupado}>
						{conEnlace ? 'Entrar' : 'Enviar enlace'}
					</button>
				</form>
				{!conEnlace && (
					<>
						<p className="separador">o</p>
						<button
							className="boton secundario ancho"
							disabled={ocupado}
							onClick={() =>
								void intentar(() => signInWithPopup(firebase().auth, new GoogleAuthProvider()))
							}
						>
							Entrar con Google
						</button>
					</>
				)}
				<Aviso tipo="info">Las cuentas son solo para personas adultas del establecimiento.</Aviso>
			</section>
			<Arte escena="ciencia" />
		</div>
	)
}
