#!/usr/bin/env bash
# Autoriza a GitHub Actions a publicar en energychallenge-app, sin contraseñas ni claves guardadas.
# Se ejecuta una vez en https://shell.cloud.google.com con la cuenta dueña del proyecto.
# Se puede repetir sin problema. Para quitar el acceso:
#   gcloud iam service-accounts delete publicador-github@energychallenge-app.iam.gserviceaccount.com --project energychallenge-app
set -euo pipefail

PROYECTO=energychallenge-app
NUMERO=964513695865
REPO_ID=1002225367 # ccnmagnoo/energy-challenge; el ID no cambia aunque se renombre
RAMA=refs/heads/ec-app
CUENTA="publicador-github@$PROYECTO.iam.gserviceaccount.com"
ACCESO=(--project "$PROYECTO" --location global)
CONDICION="assertion.repository_id == '$REPO_ID' && assertion.ref == '$RAMA'"

# Un permiso recién creado puede tardar unos segundos en reconocerse.
reintentar() {
	for _ in 1 2 3 4 5; do
		"$@" >/dev/null && return
		sleep 6
	done
	echo "No se pudo completar: $*" >&2
	exit 1
}

echo "1/4 Activando servicios…"
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
	cloudresourcemanager.googleapis.com --project "$PROYECTO"

echo "2/4 Creando la cuenta que publica…"
gcloud iam service-accounts describe "$CUENTA" --project "$PROYECTO" >/dev/null 2>&1 ||
	gcloud iam service-accounts create publicador-github --project "$PROYECTO" \
		--display-name "Publicación desde GitHub"

echo "3/4 Dando permisos de publicación…"
for rol in firebasehosting.admin firebaserules.admin firebaseextensions.viewer \
	cloudfunctions.admin run.admin cloudscheduler.admin datastore.indexAdmin \
	artifactregistry.reader serviceusage.serviceUsageConsumer; do
	reintentar gcloud projects add-iam-policy-binding "$PROYECTO" \
		--member "serviceAccount:$CUENTA" --role "roles/$rol" --condition None
done
# Las funciones se ejecutan con estas cuentas; la segunda puede no existir.
for ejecucion in "$NUMERO-compute@developer.gserviceaccount.com" "$PROYECTO@appspot.gserviceaccount.com"; do
	if gcloud iam service-accounts describe "$ejecucion" --project "$PROYECTO" >/dev/null 2>&1; then
		reintentar gcloud iam service-accounts add-iam-policy-binding "$ejecucion" --project "$PROYECTO" \
			--member "serviceAccount:$CUENTA" --role roles/iam.serviceAccountUser
	fi
done

echo "4/4 Conectando con el repositorio…"
gcloud iam workload-identity-pools describe github "${ACCESO[@]}" >/dev/null 2>&1 ||
	gcloud iam workload-identity-pools create github "${ACCESO[@]}" --display-name "GitHub"
accion=create-oidc
gcloud iam workload-identity-pools providers describe energy-challenge "${ACCESO[@]}" \
	--workload-identity-pool github >/dev/null 2>&1 && accion=update-oidc
reintentar gcloud iam workload-identity-pools providers "$accion" energy-challenge "${ACCESO[@]}" \
	--workload-identity-pool github \
	--issuer-uri https://token.actions.githubusercontent.com \
	--attribute-mapping "google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
	--attribute-condition "$CONDICION"
reintentar gcloud iam service-accounts add-iam-policy-binding "$CUENTA" --project "$PROYECTO" \
	--role roles/iam.workloadIdentityUser \
	--member "principalSet://iam.googleapis.com/projects/$NUMERO/locations/global/workloadIdentityPools/github/attribute.repository_id/$REPO_ID"

echo
echo "Listo: GitHub ya puede publicar la rama ec-app en $PROYECTO."
