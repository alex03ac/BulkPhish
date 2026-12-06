import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { EVENTO_SESION_EXPIRADA } from '../api/cliente';
import { iniciarKeycloak, keycloak } from './keycloak';

export interface Sesion {
  usuario: { nombre: string; correo: string };
}

interface ValorAuth {
  sesion: Sesion | null;
  cargando: boolean;              // true mientras Keycloak se inicializa
  iniciarSesion: () => void;      // redirige a la página de Keycloak
  cerrarSesion: () => void;       // cierra la sesión en Keycloak
}

const Contexto = createContext<ValorAuth | null>(null);

// Construye la sesión a partir de los datos del token actual de Keycloak.
function sesionActual(): Sesion | null {
  if (!keycloak.authenticated) return null;
  const t = (keycloak.tokenParsed ?? {}) as { name?: string; preferred_username?: string; email?: string };
  return {
    usuario: {
      nombre: t.name || t.preferred_username || 'Administrador',
      correo: t.email || t.preferred_username || '',
    },
  };
}

export function ProveedorAuth({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;

    keycloak.onAuthSuccess = () => { if (activo) setSesion(sesionActual()); };
    keycloak.onAuthLogout = () => { if (activo) setSesion(null); };
    keycloak.onTokenExpired = () => { void keycloak.updateToken(30).catch(() => keycloak.logout()); };

    iniciarKeycloak()
      .then((autenticado) => { if (activo) { setSesion(autenticado ? sesionActual() : null); setCargando(false); } })
      .catch(() => { if (activo) { setSesion(null); setCargando(false); } });

    // Si una petición responde 401, la sesión caducó: volvemos a iniciar sesión.
    const alExpirar = () => keycloak.login({ redirectUri: window.location.origin + '/' });
    window.addEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
    return () => { activo = false; window.removeEventListener(EVENTO_SESION_EXPIRADA, alExpirar); };
  }, []);

  const iniciarSesion = () => keycloak.login({ redirectUri: window.location.origin + '/' });
  const cerrarSesion = () => keycloak.logout({ redirectUri: window.location.origin + '/ingresar' });

  const valor = useMemo(() => ({ sesion, cargando, iniciarSesion, cerrarSesion }), [sesion, cargando]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAuth(): ValorAuth {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useAuth debe usarse dentro de ProveedorAuth');
  return valor;
}
