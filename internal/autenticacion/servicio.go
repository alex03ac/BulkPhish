// Paquete autenticacion: valida la identidad de los usuarios con Keycloak.
//
// El inicio de sesión ocurre en Keycloak (OIDC); este servicio ya no emite tokens
// ni guarda contraseñas. Solo:
//   - GET /validar     → lo consulta NGINX (auth_request) antes de las rutas protegidas.
//   - GET /api/auth/yo → datos del usuario del token actual.
package autenticacion

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"

	"bulkphish/internal/config"
	"bulkphish/internal/web"
)

type servidor struct {
	validador *validadorRS256
}

// Ejecutar arranca el servicio y bloquea hasta recibir una señal de apagado.
func Ejecutar() error {
	config.IniciarRegistro("autenticacion")
	puerto := config.Texto("PUERTO", "8081")
	emisor := config.Obligatorio("KC_ISSUER")    // p. ej. https://localhost:8443/auth/realms/bulkphish
	jwksURL := config.Obligatorio("KC_JWKS_URL") // p. ej. http://keycloak:8080/auth/realms/bulkphish/protocol/openid-connect/certs

	ctx, parar := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer parar()

	s := &servidor{validador: nuevoValidador(emisor, jwksURL)}
	return web.Servir(ctx, puerto, s.rutas())
}

func (s *servidor) rutas() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /salud", web.Salud)
	mux.HandleFunc("GET /api/auth/yo", s.quienSoy)
	mux.HandleFunc("GET /validar", s.validar)
	return mux
}

type usuarioDTO struct {
	Nombre string `json:"nombre"`
	Correo string `json:"correo"`
}

// reclamosDe extrae y valida el token del encabezado "Authorization: Bearer ...".
func (s *servidor) reclamosDe(r *http.Request) (*ReclamosKC, error) {
	cabecera := r.Header.Get("Authorization")
	texto, ok := strings.CutPrefix(cabecera, "Bearer ")
	if !ok || texto == "" {
		return nil, errors.New("falta el token")
	}
	return s.validador.verificar(r.Context(), texto)
}

// identidad elige el identificador del usuario: el correo si está, si no el usuario.
func identidad(c *ReclamosKC) string {
	if c.Correo != "" {
		return c.Correo
	}
	return c.Usuario
}

func (s *servidor) quienSoy(w http.ResponseWriter, r *http.Request) {
	c, err := s.reclamosDe(r)
	if err != nil {
		web.Error(w, http.StatusUnauthorized, "La sesión expiró. Inicia sesión de nuevo.")
		return
	}
	nombre := c.Nombre
	if nombre == "" {
		nombre = c.Usuario
	}
	web.JSON(w, http.StatusOK, usuarioDTO{Nombre: nombre, Correo: identidad(c)})
}

// validar responde solo con códigos: 200 (pasa) o 401 (no pasa). NGINX no lee el cuerpo.
// En caso de éxito reenvía el usuario (X-Usuario) y sus roles (X-Rol) al servicio destino.
func (s *servidor) validar(w http.ResponseWriter, r *http.Request) {
	c, err := s.reclamosDe(r)
	if err != nil {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	w.Header().Set("X-Usuario", identidad(c))
	if len(c.AccesoRealm.Roles) > 0 {
		w.Header().Set("X-Rol", strings.Join(c.AccesoRealm.Roles, ","))
	}
	w.WriteHeader(http.StatusOK)
}
