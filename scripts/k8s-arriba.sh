#!/usr/bin/env bash
# Levanta TODO BulkPhish en Kubernetes sobre un clúster local kind, de principio a fin:
#   1) crea el clúster kind (si no existe)   2) construye y carga las imágenes propias
#   3) crea Secrets y ConfigMaps desde el .env y los archivos del repo
#   4) aplica los manifiestos (kubectl apply -k)   5) espera a que todo esté listo
#
# Requisitos: docker, kind y kubectl. Y el .env + los certificados de desarrollo:
#   scripts/generar-env.sh      (una vez; claves aleatorias)
#   scripts/generar-certs.sh    (una vez; certificado TLS autofirmado)
set -euo pipefail
cd "$(dirname "$0")/.."

# Si kind/kubectl se instalaron en ~/.local/bin (sin sudo), hazlos visibles.
[ -d "$HOME/.local/bin" ] && export PATH="$HOME/.local/bin:$PATH"

CLUSTER="${CLUSTER:-bulkphish}"

falta() { echo "ERROR: no se encontró '$1'. $2" >&2; exit 1; }
command -v docker  >/dev/null || falta docker  "Instala Docker y arráncalo."
command -v kind    >/dev/null || falta kind    "Instala kind: https://kind.sigs.k8s.io/docs/user/quick-start/"
command -v kubectl >/dev/null || falta kubectl "Instala kubectl: https://kubernetes.io/docs/tasks/tools/"
[ -f .env ] || falta .env "Ejecuta primero scripts/generar-env.sh"
[ -f gateway/certs/cert.pem ] && [ -f gateway/certs/key.pem ] || \
  falta "gateway/certs/*.pem" "Ejecuta primero scripts/generar-certs.sh"

echo "== 1/5 == Clúster kind '${CLUSTER}'"
if kind get clusters 2>/dev/null | grep -qx "$CLUSTER"; then
  echo "  (ya existe, se reutiliza)"
else
  kind create cluster --config k8s/kind-cluster.yaml
fi
kubectl cluster-info --context "kind-${CLUSTER}" >/dev/null

echo "== 2/5 == Imágenes propias (build + load)"
CLUSTER="$CLUSTER" bash scripts/k8s-imagenes.sh

echo "== 3/5 == Secrets y ConfigMaps"
bash scripts/k8s-secretos.sh

echo "== 4/5 == Manifiestos (kubectl apply -k)"
kubectl apply -k k8s/base

echo "== 5/5 == Esperando a que todo esté listo..."
kubectl -n bulkphish rollout status statefulset/postgres    --timeout=180s
kubectl -n bulkphish rollout status statefulset/keycloak-db --timeout=180s
kubectl -n bulkphish rollout status statefulset/rabbitmq    --timeout=180s
for d in mailpit keycloak autenticacion campanas resultados correos frontend gateway waf prometheus grafana; do
  kubectl -n bulkphish rollout status deploy/"$d" --timeout=240s
done

cat <<FIN

========================================================================
  BulkPhish está corriendo en Kubernetes (clúster kind '${CLUSTER}').

  Aplicación:   https://localhost:8443    (HTTP 8080 redirige a HTTPS)

  Paneles internos (no publicados; ábrelos con port-forward):
    Grafana     kubectl -n bulkphish port-forward svc/grafana 3000:3000    -> http://localhost:3000
    Prometheus  kubectl -n bulkphish port-forward svc/prometheus 9090:9090 -> http://localhost:9090
    Mailpit     kubectl -n bulkphish port-forward svc/mailpit 8025:8025    -> http://localhost:8025
    RabbitMQ    kubectl -n bulkphish port-forward svc/rabbitmq 15672:15672 -> http://localhost:15672

  Ver el estado:   kubectl -n bulkphish get pods
  Apagar todo:     scripts/k8s-abajo.sh
========================================================================
FIN
