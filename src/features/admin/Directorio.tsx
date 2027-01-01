import { useState } from 'react'
import { leerDirectorio, type Establecimiento } from '../../../shared/dominio/participacion.ts'
import { useDocumento } from '../datos.ts'
import { llamar } from '../firebase.ts'
import { Titulo } from '../Portada.tsx'
import { Aviso, AvisoError, Campo, Cargando } from '../ui.tsx'

interface Cambios {
	altas: number
	cambios: number
	total: number
}

/** Los archivos del Mineduc suelen venir en UTF-8 o en Latin-1. */
async function leerArchivo(f: File): Promise<string> {
	const b = await f.arrayBuffer()
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(b)
	} catch {
		return new TextDecoder('windows-1252').decode(b)
	}
}

export default function Directorio() {
	const { dato, error } = useDocumento<{ lista: Establecimiento[] }>('directorio/actual')
	const [lectura, setLectura] = useState<
		(ReturnType<typeof leerDirectorio> & { previa: Cambios | null }) | null
	>(null)
	const [ocupado, setOcupado] = useState(false)
	const [fallo, setFallo] = useState<unknown>(null)
	const [listo, setListo] = useState('')

	async function elegir(f?: File) {
		setLectura(null)
		setFallo(null)
		setListo('')
		if (!f) return
		setOcupado(true)
		try {
			const r = leerDirectorio(await leerArchivo(f))
			setLectura({
				...r,
				previa: r.lista.length
					? await llamar<Cambios>('importarDirectorio', { lista: r.lista })
					: null
			})
		} catch (e) {
			setFallo(e)
		} finally {
			setOcupado(false)
		}
	}
	async function aplicar() {
		setOcupado(true)
		setFallo(null)
		try {
			const r = await llamar<Cambios>('importarDirectorio', {
				lista: lectura!.lista,
				aplicar: true
			})
			setListo(`Directorio actualizado: ${r.altas} nuevos y ${r.cambios} corregidos.`)
			setLectura(null)
		} catch (e) {
			setFallo(e)
		} finally {
			setOcupado(false)
		}
	}

	return (
		<>
			<Titulo>Directorio de establecimientos</Titulo>
			<AvisoError error={error ?? fallo} />
			{listo && <Aviso tipo="ok">{listo}</Aviso>}
			<section className="panel">
				{dato === undefined && !error ? (
					<Cargando />
				) : (
					<p>
						{dato?.lista.length
							? `Hay ${dato.lista.length.toLocaleString('es-CL')} establecimientos cargados.`
							: 'El directorio está vacío. Cárgalo antes de abrir la inscripción.'}
					</p>
				)}
				<Campo
					etiqueta="Archivo CSV"
					ayuda="Sirve el directorio oficial del Mineduc o un archivo con las columnas rbd, nombre y comuna. Solo se toman los de la Región de Valparaíso y nunca se borra uno ya cargado."
				>
					{(a) => (
						<input
							{...a}
							type="file"
							accept=".csv,text/csv"
							disabled={ocupado}
							onChange={(e) => void elegir(e.target.files?.[0])}
						/>
					)}
				</Campo>
				{lectura && (
					<>
						{lectura.previa ? (
							<p>
								<strong>{lectura.previa.altas} nuevos</strong> y{' '}
								<strong>{lectura.previa.cambios} con correcciones</strong>. Se omitieron{' '}
								{lectura.omitidas} de otras regiones o sin funcionamiento.
							</p>
						) : (
							<p>No encontramos establecimientos de la región en este archivo.</p>
						)}
						{lectura.errores.length > 0 && (
							<Aviso tipo="error">
								<p>{lectura.errores.length} filas no se cargarán:</p>
								<ul>
									{lectura.errores.slice(0, 10).map((e) => (
										<li key={e}>{e}</li>
									))}
								</ul>
							</Aviso>
						)}
						{lectura.previa && (
							<button className="boton" disabled={ocupado} onClick={() => void aplicar()}>
								Actualizar directorio
							</button>
						)}
					</>
				)}
			</section>
		</>
	)
}
