import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../autenticacion/ContextoAuth';
import { Isotipo } from '../componentes/Marca';

// Mosaico decorativo: muestra la idea del producto (quién hizo qué) sin usar números.
const PATRON = 'eeceeeeeeeeeeeeeereeeeeeeeceeeeeeeeeeceeeeeeeeeeeeeeeeeeeeeereeeeeeeeeeeeeeeeceeeee'.padEnd(72, 'e');

export function Login() {
  const { sesion, cargando, iniciarSesion } = useAuth();
  const ubicacion = useLocation();

  if (cargando) return null; // esperando a que Keycloak termine de inicializar
  if (sesion) return <Navigate to={(ubicacion.state as { desde?: string } | null)?.desde ?? '/'} replace />;

  return (
    <div className="acceso">
      <section className="acceso-marca">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Isotipo tamano={34} />
          <span className="marca-nombre">BulkPhish</span>
        </div>
        <div>
          <h1>Descubre quién caería antes de que lo intente un atacante.</h1>
          <p>Lanza simulacros de phishing controlados, mide cómo responde cada equipo y capacita en el momento exacto del error.</p>
        </div>
        <div className="acceso-mosaico" aria-hidden="true">
          {PATRON.split('').map((c, i) => (
            <i key={i} className={c === 'c' ? 'c' : c === 'r' ? 'r' : i % 5 === 0 ? 'e' : ''} />
          ))}
        </div>
      </section>
      <section className="acceso-formulario">
        <div>
          <h2>Iniciar sesión</h2>
          <p className="suave">Acceso para administradores de seguridad. Te llevaremos al inicio de sesión seguro (Keycloak).</p>
          <button className="boton ancho" type="button" onClick={iniciarSesion}>
            Iniciar sesión
          </button>
        </div>
      </section>
    </div>
  );
}
