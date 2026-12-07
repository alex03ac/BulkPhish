// Cliente OIDC de Keycloak: inicio de sesión con redirección y tokens RS256.
// En web Keycloak vive en el mismo origen bajo /auth (el gateway lo enruta); en el APK de
// Android, BASE_API es absoluta (p. ej. https://10.0.2.2:8443) y se antepone a /auth.
import Keycloak from 'keycloak-js';
import { BASE_API } from '../config';

export const keycloak = new Keycloak({
  url: `${BASE_API}/auth`,
  realm: 'bulkphish',
  clientId: 'bulkphish-frontend',
});

// En la WebView de Capacitor, keycloak-js usa un adaptador que IGNORA el redirectUri que se pasa
// en cada login() y cae a un "http://localhost" por defecto (que no puede volver a la app).
// Fijando el redirectUri de la INSTANCIA al origen real, todos los caminos lo respetan.
keycloak.redirectUri = window.location.origin + '/';

let iniciado: Promise<boolean> | null = null;

// Inicializa Keycloak una sola vez. Si la URL trae el código de retorno del
// login, lo procesa; si no, deja la sesión como no autenticada (sin redirigir).
export function iniciarKeycloak(): Promise<boolean> {
  if (!iniciado) {
    iniciado = keycloak.init({
      pkceMethod: 'S256',       // exigido por el cliente del realm
      checkLoginIframe: false,  // sin iframe de estado: más simple y sin cookies de terceros
    });
  }
  return iniciado;
}

// Devuelve un token válido (lo renueva si está por expirar) o null si no hay sesión.
export async function obtenerToken(): Promise<string | null> {
  if (!keycloak.authenticated) return null;
  try {
    await keycloak.updateToken(30);
  } catch {
    return null;
  }
  return keycloak.token ?? null;
}
