# #EnergyChallenge

Sitio y aplicación del concurso escolar de ahorro de energía de la Región de Valparaíso.

- Qué debe hacer la app: [SPEC.md](SPEC.md)
- Notas para quienes programan: [AGENTS.md](AGENTS.md)

## Trabajar en local

Requiere Node 22, Java 21 y `npm i -g firebase-tools@15`.

```sh
npm install
npm --prefix functions install
npm --prefix functions run build
npm run emuladores                       # en una terminal
PUBLIC_EMULADOR=1 npm run dev            # en otra: http://localhost:4321/admin/
```

Para entrar como administrador en los emuladores:

```sh
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
  node functions/primer-admin.mjs demo-ec admin@ejemplo.cl
```

Pide el enlace en `/admin/`: aparece en la terminal de los emuladores, no llega por correo.

Pruebas: `npm run check`, `npm test` y `npm run test:emulador`.

## Poner en marcha el proyecto de datos

Se hace una vez. Los datos van en un proyecto nuevo, separado de `myappt51`, que solo aloja el sitio.

1. Crea un proyecto en la [consola de Firebase](https://console.firebase.google.com/) y actívale el plan Blaze. Configura una alerta de presupuesto.
2. En **Firestore**, crea la base de datos en `southamerica-west1` (Santiago). La ubicación no se puede cambiar después.
3. En **Storage**, crea el depósito predeterminado. En esta entrega queda cerrado para todos.
4. En **Authentication**, activa Google y **Vínculo del correo electrónico (acceso sin contraseña)**. No uses el acceso con contraseña: las cuentas se crean por correo y el enlace es lo que prueba de quién son. En *Dominios autorizados*, agrega `energychallenge.web.app`.
5. Registra una app web y copia sus datos a un archivo `.env`, según `.env.example`.
6. Asocia el proyecto y despliega:

   ```sh
   firebase use --add            # elige el proyecto nuevo y llámalo "datos"
   firebase use default          # deja myappt51 como proyecto activo
   npm run deploy:datos
   ```

7. Registra la primera administración:

   ```sh
   gcloud auth application-default login
   node functions/primer-admin.mjs <id-del-proyecto> <correo>
   ```

8. Publica el sitio: `npm run build && npm run deploy`.
9. Para que salgan los correos de firma, resultados y recordatorios, instala la extensión [Trigger Email](https://extensions.dev/extensions/firebase/firestore-send-email) con la colección `correos` y los datos SMTP de tu proveedor. Sin ella los avisos quedan en cola y no se envían. En Firestore, activa además una política TTL para `correos` con el campo `borrarEn`.
10. Si el sitio usa otra dirección, define `SITIO_URL` en `functions/.env`: de ahí salen los enlaces de los correos.
11. En `/admin/` > Directorio, carga el CSV de establecimientos del Mineduc.

Antes de abrir la inscripción también corresponde activar App Check (`PUBLIC_RECAPTCHA_SITE_KEY` en `.env` y `EXIGIR_APP_CHECK=true` en `functions/.env`) y el segundo factor para las cuentas del equipo.
