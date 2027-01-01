#!/usr/bin/env bash
# Guarda la cuenta de Gmail que envía los correos de la app y su contraseña de aplicación.
# Se ejecuta en https://shell.cloud.google.com con la cuenta dueña del proyecto.
# La contraseña queda solo en Secret Manager. Repítelo para cambiar de cuenta o de contraseña.
set -euo pipefail

PROYECTO=energychallenge-app
SECRETO=correo-smtp
# Cuenta con la que se ejecutan las funciones.
EJECUCION=964513695865-compute@developer.gserviceaccount.com

read -rp "Cuenta de Gmail que enviará los correos: " usuario
read -rsp "Contraseña de aplicación de 16 letras (no se verá al pegarla): " clave
echo
usuario=${usuario//[[:space:]]/}
clave=${clave//[[:space:]]/}
if [[ ! $usuario =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]]; then
	echo "Esa cuenta no parece un correo. No se guardó nada." >&2
	exit 1
fi
if [[ ! $clave =~ ^[a-z]{16}$ ]]; then
	echo "La contraseña de aplicación tiene 16 letras minúsculas; no es la de tu cuenta. No se guardó nada." >&2
	exit 1
fi

echo "1/3 Activando Secret Manager…"
gcloud services enable secretmanager.googleapis.com --project "$PROYECTO"

echo "2/3 Guardando la cuenta…"
gcloud secrets describe "$SECRETO" --project "$PROYECTO" >/dev/null 2>&1 ||
	gcloud secrets create "$SECRETO" --project "$PROYECTO" --replication-policy automatic
printf '{"usuario":"%s","clave":"%s"}' "$usuario" "$clave" |
	gcloud secrets versions add "$SECRETO" --project "$PROYECTO" --data-file=- >/dev/null

echo "3/3 Dando acceso a la app…"
gcloud secrets add-iam-policy-binding "$SECRETO" --project "$PROYECTO" \
	--member "serviceAccount:$EJECUCION" --role roles/secretmanager.secretAccessor >/dev/null

echo "Listo. En /admin/ > Equipo, pulsa «Enviarme una prueba»."
