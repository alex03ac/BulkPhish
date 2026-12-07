// Cliente HTTP: agrega el token de Keycloak a cada petición y traduce los errores a mensajes legibles.

import { obtenerToken } from '../autenticacion/keycloak';
import { BASE_API } from '../config';

export class ErrorApi extends Error {
  constructor(public estado: number, mensaje: string) {
    super(mensaje);
  }
}

// Cuando la API responde 401, se avisa con este evento para re-iniciar sesión.
export const EVENTO_SESION_EXPIRADA = 'bulkphish:sesion-expirada';

export async function llamar<T>(ruta: string, opciones: { metodo?: string; cuerpo?: unknown; publica?: boolean } = {}): Promise<T> {
  const cabeceras: Record<string, string> = { Accept: 'application/json' };
  if (opciones.cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
  if (!opciones.publica) {
    const token = await obtenerToken();
    if (token) cabeceras['Authorization'] = `Bearer ${token}`;
  }

  let respuesta: Response;
  try {
    // En web BASE_API es "" y la ruta queda relativa (/api/...); en el APK es absoluta.
    respuesta = await fetch(BASE_API + ruta, {
      method: opciones.metodo ?? 'GET',
      headers: cabeceras,
      body: opciones.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined,
    });
  } catch {
    throw new ErrorApi(0, 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
  }

  if (respuesta.status === 401 && !opciones.publica) {
    window.dispatchEvent(new Event(EVENTO_SESION_EXPIRADA));
    throw new ErrorApi(401, 'La sesión expiró. Inicia sesión de nuevo.');
  }
  if (!respuesta.ok) {
    let mensaje = 'Ocurrió un error inesperado. Inténtalo de nuevo.';
    try {
      const cuerpo = await respuesta.json();
      if (cuerpo?.error) mensaje = cuerpo.error;
    } catch {
      /* respuesta sin JSON */
    }
    throw new ErrorApi(respuesta.status, mensaje);
  }
  return (await respuesta.json()) as T;
}
