# BulkPhish — App Android (APK con Capacitor)

El panel React se empaqueta en una app Android nativa con **Capacitor**: una WebView que
carga los archivos del panel (los mismos que la web) y habla con el backend de BulkPhish por red.

> **El backend no cambia.** La app apunta al mismo sistema de siempre (Compose o Kubernetes).
> Solo se añadió: URL base de API/Keycloak configurable, CORS en el gateway para el origen de
> la app, y el origen en el cliente de Keycloak.

## Cómo funciona (y por qué así)

- La WebView de Capacitor sirve el panel desde el origen **`https://localhost`** (archivos locales).
- Las llamadas a la API y a Keycloak usan una **URL base absoluta** (`src/config.ts`), fijada en
  compilación: vacía en web (mismo origen) y **`https://localhost:8443`** en el APK (`npm run build:android`).
- Es `localhost:8443` **a propósito**: Keycloak tiene el hostname fijo en `https://localhost:8443`
  y `autenticacion` valida ese *issuer*. Si la app usara otra URL (p. ej. `10.0.2.2`), los tokens
  vendrían con un issuer distinto y el login fallaría. Por eso el dispositivo debe **alcanzar el
  backend como `localhost:8443`**, lo que se consigue con `adb reverse` (abajo).
- Como `https://localhost` (app) y `https://localhost:8443` (API/Keycloak) son orígenes distintos,
  hay **CORS**: el gateway permite el origen `https://localhost` para `/api` y el cliente de
  Keycloak lo tiene en *Web Origins* / *redirect URIs*.

## Requisitos

- El backend corriendo (`docker compose up` **o** `./scripts/k8s-arriba.sh`).
- **Android Studio** (en Windows), con un **emulador** (AVD) o un dispositivo con depuración USB.
- Node/npm para construir el panel (ya se usan para el frontend).

## Pasos para compilar y ejecutar

Desde `frontend/`:

```bash
# 1) Construye el panel para Android (fija la URL base a https://localhost:8443) y copia a android/
npm install            # la primera vez
npm run android        # = build:android + cap sync android
```

```bash
# 2) Abre el proyecto nativo en Android Studio
npx cap open android   # o abre la carpeta frontend/android en Android Studio
```

En Android Studio: **Run ▶** sobre un emulador, o **Build > Build APK(s)** para generar el `.apk`
(`android/app/build/outputs/apk/debug/app-debug.apk`).

> **Windows + WSL — "Write Permissions Issue".** Si el proyecto vive en WSL y abres
> `\\wsl.localhost\...\frontend\android` desde el Android Studio de Windows, saldrá un aviso
> *"This project folder has restricted write permissions"* y Gradle fallará: Windows no tiene
> permisos de escritura normales sobre el sistema de archivos de WSL. **Solución:** copia el
> proyecto a una carpeta **nativa de Windows** (p. ej. `C:\Users\<tú>\BulkPhish`) y compila ahí
> (`npm install && npm run android`, luego abre `frontend\android` desde esa ruta). El backend
> puede seguir corriendo en WSL; el emulador lo alcanza igual con `adb reverse` (paso 3).

### 3) Que el emulador alcance el backend (`adb reverse`)

Con el emulador abierto, reenvía su `localhost:8443` al del PC:

```bash
adb reverse tcp:8443 tcp:8443
```

Así, dentro de la app, `https://localhost:8443` llega al backend de tu máquina. (En un dispositivo
físico por USB funciona igual; `adb reverse` necesita depuración USB activada.)

### 4) Certificado de desarrollo

El backend usa un certificado **autofirmado** (`gateway/certs`), que Android no reconoce. La
`network_security_config` de la app, **solo en compilaciones debug**, confía en las CA que el
usuario instale en el dispositivo. Instala el certificado una vez en el emulador:

```bash
adb push gateway/certs/cert.pem /sdcard/Download/bulkphish.pem
```

Luego, en el emulador: **Ajustes > Seguridad > Cifrado y credenciales > Instalar un certificado
> Certificado de CA**, y elige `bulkphish.pem` desde Descargas. (En producción, con un certificado
real, este paso no hace falta.)

## Resumen de cambios en el repo

| Archivo | Cambio |
|---|---|
| `frontend/src/config.ts` | URL base del backend (vacía en web, absoluta en APK) |
| `frontend/webpack.config.js` | inyecta `BULKPHISH_API_BASE` (`--env android`) |
| `frontend/src/api/cliente.ts` | antepone la base a cada petición |
| `frontend/src/autenticacion/keycloak.ts` | Keycloak en `${base}/auth` |
| `frontend/package.json` | Capacitor + scripts `build:android`, `cap:sync`, `android` |
| `frontend/capacitor.config.ts` | config de la app (appId, webDir, `androidScheme: https`) |
| `frontend/android/` | proyecto nativo Android (Capacitor) |
| `frontend/android/.../network_security_config.xml` | confía en el cert dev (solo debug) |
| `gateway/nginx.conf` | CORS para el origen `https://localhost` (preflight 204) |
| `gateway/waf/exclusiones.conf` | exclusión acotada del CRS (categoría SSRF) en el login OIDC |
| `keycloak/realm-bulkphish.json` | `http://localhost` y `https://localhost` en redirect URIs y Web Origins |

## Solución de problemas

- **No carga nada / error de red:** ¿hiciste `adb reverse tcp:8443 tcp:8443` con el backend arriba?
- **Error de certificado (SSL):** instala el cert dev en el emulador (paso 4). Compila en **debug**.
- **Login de Keycloak falla / "invalid redirect":** reimporta el realm (reinicia Keycloak) para
  que tenga `https://localhost/*`; verifica que compilaste con `npm run build:android` (no `build`).
- **CORS bloqueado:** el gateway debe tener la última `nginx.conf` (reinicia el gateway si cambió).

## Limitación conocida: retorno del login en la WebView

El login OIDC se completa (Keycloak autentica y emite el código con el `redirect_uri` correcto
`https://app.bulkphish.test/`), pero **la vuelta a la app dentro de la WebView es intermitente**:
tras navegar a Keycloak (por red) y volver al origen local de la app, la WebView a veces no lo
sirve localmente y falla (`ERR_NAME_NOT_RESOLVED` / `ERR_CONNECTION_REFUSED`). Es una arista
conocida de Capacitor con flujos OIDC de redirección; normalmente se recupera al reintentar.

La **solución robusta** (pendiente) es el patrón estándar de OAuth en móvil (RFC 8252): abrir el
login en un navegador in-app (`@capacitor/browser`) y volver por un **deep link** con esquema
propio (`bulkphish://callback`), en lugar de redirigir dentro de la WebView. Evita por completo
el problema del retorno local↔red.
- **403 Forbidden al iniciar sesión:** es el WAF. El login OIDC usa como `redirect_uri` el origen
  de la WebView (`http://localhost` o `https://localhost`, loopback) y el CRS lo confunde con un
  SSRF (categoría *attack-ssrf*: reglas 934110, 934190, ...). Lo resuelve `gateway/waf/exclusiones.conf`
  (ya montado en el WAF de Compose y de k8s), que desactiva esa categoría **solo** en el endpoint de
  autorización de Keycloak, donde el `redirect_uri` lo valida el propio Keycloak. Si lo cambias, reinicia el WAF.
- **"Invalid parameter: redirect_uri":** el cliente de Keycloak no tiene registrado el origen de la app.
  El `realm-bulkphish.json` ya incluye `http://localhost` y `https://localhost`, pero Keycloak **no
  reimporta un realm que ya existe** al reiniciar. En un despliegue YA existente, añade esos orígenes
  a `redirectUris` y `webOrigins` del cliente `bulkphish-frontend` desde la consola de Keycloak
  (`/auth` → realm bulkphish → Clients), o recrea la base de datos de Keycloak para reimportar.
