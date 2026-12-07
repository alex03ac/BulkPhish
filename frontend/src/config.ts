// URL base del backend.
//
// - En la WEB (docker compose / Kubernetes) va VACÍA: el panel se sirve desde el mismo origen
//   que la API y Keycloak (https://localhost:8443), así que las rutas son relativas (/api, /auth)
//   y la CSP estricta no cambia.
// - En la APP ANDROID (APK) va ABSOLUTA: la WebView de Capacitor sirve los archivos locales
//   desde https://localhost, por lo que la API y Keycloak deben apuntar al backend por red.
//   Es https://localhost:8443 porque Keycloak tiene el hostname fijo ahí y "autenticacion"
//   valida ese issuer; el dispositivo llega al backend con "adb reverse tcp:8443 tcp:8443"
//   (ver doc/ANDROID.md).
//
// Se fija en tiempo de COMPILACIÓN (ver webpack.config.js): el script "build" lo deja vacío
// y "build:android" (--env android) lo pone en https://localhost:8443.
declare const BULKPHISH_API_BASE: string;

export const BASE_API: string =
  (typeof BULKPHISH_API_BASE === 'string' ? BULKPHISH_API_BASE : '').replace(/\/+$/, '');
