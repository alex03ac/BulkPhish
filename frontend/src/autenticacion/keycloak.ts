// Cliente OIDC de Keycloak: inicio de sesión con redirección y tokens RS256.
// Keycloak vive en el mismo origen bajo /auth (el gateway lo enruta), así que la
// política de seguridad (CSP) estricta de la app no necesita cambios.
import Keycloak from 'keycloak-js';

export const keycloak = new Keycloak({
  url: '/auth',
  realm: 'bulkphish',
  clientId: 'bulkphish-frontend',
});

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
