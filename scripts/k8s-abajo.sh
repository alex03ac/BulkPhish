#!/usr/bin/env bash
# Apaga BulkPhish en Kubernetes. Por defecto BORRA el clúster kind entero (datos incluidos).
#   scripts/k8s-abajo.sh             -> borra el clúster kind 'bulkphish'
#   scripts/k8s-abajo.sh --solo-app  -> conserva el clúster; borra solo el namespace bulkphish
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d "$HOME/.local/bin" ] && export PATH="$HOME/.local/bin:$PATH"
CLUSTER="${CLUSTER:-bulkphish}"

if [ "${1:-}" = "--solo-app" ]; then
  echo "Borrando el namespace 'bulkphish' (el clúster kind se conserva)..."
  kubectl delete namespace bulkphish --ignore-not-found
  echo "Listo."
else
  echo "Borrando el clúster kind '${CLUSTER}' (se pierden todos los datos de prueba)..."
  kind delete cluster --name "$CLUSTER"
  echo "Listo."
fi
