#!/usr/bin/env bash
# Crea (de forma idempotente) el namespace, los Secrets y los ConfigMaps de BulkPhish en
# el clúster de Kubernetes, LEYÉNDOLOS de los archivos reales del repo:
#   - Secrets  <- .env (y gateway/certs para el TLS del WAF)
#   - ConfigMaps <- bd/, observabilidad/, keycloak/, gateway/ (los mismos archivos que usa Compose)
#
# Así NO se duplica configuración ni se suben secretos a Git: el .env sigue siendo la única
# fuente de credenciales (está en .gitignore). Lo usa scripts/k8s-arriba.sh.
set -euo pipefail
cd "$(dirname "$0")/.."

NS=bulkphish

if [ ! -f .env ]; then
  echo "ERROR: falta el archivo .env. Ejecuta primero scripts/generar-env.sh" >&2
  exit 1
fi

# Carga las variables del .env sin exponerlas en el entorno global del shell del usuario.
set -a; . ./.env; set +a

echo "[secretos] Namespace ${NS}..."
kubectl apply -f k8s/base/namespace.yaml

# aplicar <nombre-recurso-ya-generado>: crea o actualiza sin fallar si ya existe.
aplicar() { kubectl -n "$NS" "$@" --dry-run=client -o yaml | kubectl -n "$NS" apply -f -; }

echo "[secretos] Secret de la aplicación (bulkphish-secretos)..."
aplicar create secret generic bulkphish-secretos \
  --from-literal=CLAVE_BD_ADMIN="${CLAVE_BD_ADMIN}" \
  --from-literal=CLAVE_BD_AUTENTICACION="${CLAVE_BD_AUTENTICACION}" \
  --from-literal=CLAVE_BD_CAMPANAS="${CLAVE_BD_CAMPANAS}" \
  --from-literal=CLAVE_BD_RESULTADOS="${CLAVE_BD_RESULTADOS}" \
  --from-literal=CLAVE_BD_KEYCLOAK="${CLAVE_BD_KEYCLOAK}" \
  --from-literal=RABBIT_USUARIO="${RABBIT_USUARIO}" \
  --from-literal=RABBIT_CLAVE="${RABBIT_CLAVE}" \
  --from-literal=BD_URL_CAMPANAS="postgres://rol_campanas:${CLAVE_BD_CAMPANAS}@postgres:5432/bulkphish" \
  --from-literal=BD_URL_RESULTADOS="postgres://rol_resultados:${CLAVE_BD_RESULTADOS}@postgres:5432/bulkphish" \
  --from-literal=AMQP_URL="amqp://${RABBIT_USUARIO}:${RABBIT_CLAVE}@rabbitmq:5672/" \
  --from-literal=KEYCLOAK_ADMIN="${KEYCLOAK_ADMIN}" \
  --from-literal=KEYCLOAK_ADMIN_CLAVE="${KEYCLOAK_ADMIN_CLAVE}" \
  --from-literal=ADMIN_CORREO="${ADMIN_CORREO}" \
  --from-literal=ADMIN_CLAVE="${ADMIN_CLAVE}" \
  --from-literal=GRAFANA_USUARIO="${GRAFANA_USUARIO:-admin}" \
  --from-literal=GRAFANA_CLAVE="${GRAFANA_CLAVE}"

echo "[secretos] Secret TLS del WAF (bulkphish-tls)..."
aplicar create secret generic bulkphish-tls \
  --from-file=server.crt=gateway/certs/cert.pem \
  --from-file=server.key=gateway/certs/key.pem

echo "[secretos] ConfigMaps (misma config que usa Compose)..."
aplicar create configmap bd-init           --from-file=inicializar.sh=bd/inicializar.sh
aplicar create configmap bd-esquemas        --from-file=bd/esquemas/
aplicar create configmap gateway-nginx      --from-file=nginx.conf=gateway/nginx.conf
aplicar create configmap waf-exclusiones     --from-file=exclusiones.conf=gateway/waf/exclusiones.conf
aplicar create configmap prometheus-config  --from-file=prometheus.yml=observabilidad/prometheus.yml
aplicar create configmap keycloak-realm     --from-file=realm-bulkphish.json=keycloak/realm-bulkphish.json
aplicar create configmap keycloak-init      --from-file=keycloak-init.sh=keycloak/keycloak-init.sh
aplicar create configmap grafana-datasources --from-file=observabilidad/grafana/provisioning/datasources/
aplicar create configmap grafana-dashboards-proveedor --from-file=observabilidad/grafana/provisioning/dashboards/
aplicar create configmap grafana-dashboards --from-file=observabilidad/grafana/dashboards/

echo "[secretos] Listo."
