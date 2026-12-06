// Validación de tokens RS256 emitidos por Keycloak.
//
// El servicio ya no firma tokens (de eso se encarga Keycloak): solo verifica la
// firma RS256 contra las claves públicas (JWKS) del realm, descargándolas y
// cacheándolas por "kid". Así cumple la lámina 7 (Keycloak como servidor de
// identidad, tokens RS256) sin secretos compartidos.
package autenticacion

import (
	"context"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// ReclamosKC es el contenido relevante del token de acceso de Keycloak.
type ReclamosKC struct {
	Nombre      string `json:"name"`
	Usuario     string `json:"preferred_username"`
	Correo      string `json:"email"`
	AccesoRealm struct {
		Roles []string `json:"roles"`
	} `json:"realm_access"`
	jwt.RegisteredClaims
}

// validadorRS256 verifica tokens contra el JWKS del realm (claves RSA de firma).
type validadorRS256 struct {
	emisor  string
	jwksURL string
	cliente *http.Client

	mu     sync.RWMutex
	claves map[string]*rsa.PublicKey
}

func nuevoValidador(emisor, jwksURL string) *validadorRS256 {
	return &validadorRS256{
		emisor:  emisor,
		jwksURL: jwksURL,
		cliente: &http.Client{Timeout: 5 * time.Second},
		claves:  map[string]*rsa.PublicKey{},
	}
}

type jwksRespuesta struct {
	Keys []struct {
		Kid string `json:"kid"`
		Kty string `json:"kty"`
		Use string `json:"use"`
		N   string `json:"n"`
		E   string `json:"e"`
	} `json:"keys"`
}

// refrescar descarga el JWKS y reconstruye las claves RSA de firma.
func (v *validadorRS256) refrescar(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, v.jwksURL, nil)
	if err != nil {
		return err
	}
	resp, err := v.cliente.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("el JWKS respondió %d", resp.StatusCode)
	}
	var cuerpo jwksRespuesta
	if err := json.NewDecoder(resp.Body).Decode(&cuerpo); err != nil {
		return err
	}
	nuevas := make(map[string]*rsa.PublicKey)
	for _, k := range cuerpo.Keys {
		if k.Kty != "RSA" || (k.Use != "" && k.Use != "sig") {
			continue // solo claves RSA de firma
		}
		clave, err := claveRSA(k.N, k.E)
		if err != nil {
			continue
		}
		nuevas[k.Kid] = clave
	}
	if len(nuevas) == 0 {
		return errors.New("el JWKS no trajo claves RSA de firma")
	}
	v.mu.Lock()
	v.claves = nuevas
	v.mu.Unlock()
	return nil
}

// claveRSA arma una clave pública RSA a partir del módulo y exponente (base64url).
func claveRSA(nB64, eB64 string) (*rsa.PublicKey, error) {
	n, err := base64.RawURLEncoding.DecodeString(nB64)
	if err != nil {
		return nil, err
	}
	e, err := base64.RawURLEncoding.DecodeString(eB64)
	if err != nil {
		return nil, err
	}
	return &rsa.PublicKey{
		N: new(big.Int).SetBytes(n),
		E: int(new(big.Int).SetBytes(e).Int64()),
	}, nil
}

func (v *validadorRS256) clavePara(kid string) *rsa.PublicKey {
	v.mu.RLock()
	defer v.mu.RUnlock()
	return v.claves[kid]
}

// verificar valida firma RS256, emisor y expiración, y devuelve los reclamos.
// Si llega un "kid" desconocido (rotación de claves), refresca el JWKS una vez.
func (v *validadorRS256) verificar(ctx context.Context, texto string) (*ReclamosKC, error) {
	reclamos := &ReclamosKC{}
	clavePorToken := func(t *jwt.Token) (any, error) {
		kid, _ := t.Header["kid"].(string)
		if clave := v.clavePara(kid); clave != nil {
			return clave, nil
		}
		if err := v.refrescar(ctx); err != nil {
			return nil, err
		}
		if clave := v.clavePara(kid); clave != nil {
			return clave, nil
		}
		return nil, errors.New("no se encontró la clave pública (kid) del token")
	}
	token, err := jwt.ParseWithClaims(texto, reclamos, clavePorToken,
		jwt.WithValidMethods([]string{"RS256"}), // evita "alg: none" y HS256
		jwt.WithIssuer(v.emisor),
		jwt.WithExpirationRequired(),
	)
	if err != nil {
		return nil, err
	}
	if !token.Valid {
		return nil, errors.New("token inválido")
	}
	return reclamos, nil
}
