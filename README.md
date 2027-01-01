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

Para entrar como administrador en los emuladores, usa `admin@ejemplo.cl` (está en `functions/.env.demo-ec`). Pide el enlace en `/admin/`: aparece en la terminal de los emuladores, no llega por correo.

Pruebas: `npm run check`, `npm test` y `npm run test:emulador`.

## Poner en marcha

El sitio y los datos viven en un solo proyecto de Firebase, `energychallenge-app`. Estos pasos se hacen una vez.

1. En la [consola de Firebase](https://console.firebase.google.com/), confirma que el **ID** del proyecto sea `energychallenge-app` (Configuración del proyecto). Firebase a veces agrega números al final; si es distinto, cámbialo en `.firebaserc`, `firebase.redireccion.json`, `functions/src/correos.ts` y `src/layouts/`.
2. Activa el plan Blaze y configura una alerta de presupuesto.
3. En **Firestore**, crea la base de datos en `southamerica-west1` (Santiago). La ubicación no se puede cambiar después.
4. En **Storage**, crea el depósito predeterminado. En esta entrega queda cerrado para todos.
5. En **Authentication**, pulsa *Comenzar* y activa Google. Luego abre *Correo electrónico/contraseña* y activa las dos opciones: la consola exige la primera para habilitar **Vínculo del correo electrónico (acceso sin contraseña)**, que es la que usa la app. Una cuenta creada con contraseña no sirve mientras no demuestre que el correo es suyo. En *Dominios autorizados*, confirma que esté `energychallenge-app.web.app`.
6. Registra una app web y copia sus datos a un archivo `.env`, según `.env.example`. En otro archivo, `functions/.env`, escribe `ADMIN_INICIAL=<correo>` con la primera cuenta de administración.
7. Publica todo (sitio, funciones y reglas):

   ```sh
   firebase login
   npm run deploy
   ```

   Para publicar solo cambios del sitio, usa `npm run deploy:sitio`.

8. Entra en `/admin/` con la cuenta que definiste en `ADMIN_INICIAL`: recibe el rol de administración la primera vez. Desde ahí das acceso al resto del equipo.

9. Conecta la cuenta de Gmail que envía los correos de firma, resultados y recordatorios (ver [Correos](#correos)). En Firestore, activa además una política TTL para `correos` con el campo `borrarEn`.
10. En `/admin/` > Directorio, carga el CSV de establecimientos del Mineduc.

Si más adelante usas un dominio propio, define `SITIO_URL` en `functions/.env`: de ahí salen los enlaces de los correos.

### Correos

La función `enviarCorreos` revisa la cola `correos` cada minuto y la envía por Gmail. La cuenta necesita la verificación en dos pasos y una [contraseña de aplicación](https://myaccount.google.com/apppasswords). Después, en [Cloud Shell](https://shell.cloud.google.com), con la cuenta dueña del proyecto:

```sh
rm -rf energy-challenge && git clone -b ec-app https://github.com/ccnmagnoo/energy-challenge && bash energy-challenge/scripts/configurar-correo.sh
```

La contraseña queda solo en Secret Manager, nunca en el repositorio. En `/admin/` > Equipo se ve la cuenta conectada, cuántos correos esperan o fallaron, y se puede enviar una prueba. Cambiar la contraseña de la cuenta de Google anula la de aplicación: hay que repetir estos pasos.

### Publicar desde GitHub

Cada cambio en `ec-app` se publica solo cuando pasan las pruebas (`.github/workflows/pruebas.yml`): sitio, funciones y reglas de Firestore. No se guardan claves: Google reconoce a este repositorio y a esa rama.

La autorización se hace una vez en [Cloud Shell](https://shell.cloud.google.com), con la cuenta dueña del proyecto:

```sh
git clone -b ec-app https://github.com/ccnmagnoo/energy-challenge && bash energy-challenge/scripts/autorizar-github.sh
```

Los ajustes no secretos de las funciones, como `SITIO_URL`, van en `functions/.env.energychallenge-app`, que sí se sube al repositorio. `ADMIN_INICIAL` solo hace falta para el primer ingreso y no se publica desde GitHub. Si un cambio elimina una función, hay que publicarlo a mano.

### Redirigir la dirección anterior

`energychallenge.web.app` pertenece al proyecto `myappt51` y no se puede trasladar. Cuando el sitio nuevo esté publicado y revisado, esta orden hace que la dirección anterior lleve a la nueva, conservando la página:

```sh
npm run deploy:redireccion
```

Reemplaza el sitio publicado en `energychallenge.web.app`, pero no toca lo demás de `myappt51`. Se puede deshacer en la consola, en Hosting > Historial de versiones. Los navegadores pueden recordar la redirección un tiempo. No elimines ese sitio: los enlaces e invitaciones ya enviados dependen de él.

Antes de abrir la inscripción también corresponde activar App Check (`PUBLIC_RECAPTCHA_SITE_KEY` en `.env` y `EXIGIR_APP_CHECK=true` en `functions/.env`) y el segundo factor para las cuentas del equipo.
