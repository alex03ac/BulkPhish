#!/usr/bin/env bash
# Construye las imágenes propias de BulkPhish (los 4 servicios Go + el frontend) y las CARGA
# en el clúster kind. Las imágenes de terceros (postgres, rabbitmq, keycloak, ...) las descarga
# el propio clúster desde su registro; estas no existen en ningún registro, se construyen aquí.
#
# Se reutiliza "docker compose build" (que ya construye estas imágenes con BuildKit, igual que
# en desarrollo); luego se reetiquetan como bulkphish/<servicio>:<TAG> y se cargan en kind.
set -euo pipefail
cd "$(dirname "$0")/.."

CLUSTER="${CLUSTER:-bulkphish}"
TAG="${TAG:-dev}"

echo "[imagenes] Construyendo con docker compose (BuildKit)..."
docker compose build autenticacion campanas resultados correos frontend

echo "[imagenes] Reetiquetando como bulkphish/<servicio>:${TAG}..."
for s in autenticacion campanas resultados correos frontend; do
  docker tag "bulkphish-${s}" "bulkphish/${s}:${TAG}"
done

echo "[imagenes] Cargando imágenes en el clúster kind '${CLUSTER}'..."
for s in autenticacion campanas resultados correos frontend; do
  kind load docker-image "bulkphish/${s}:${TAG}" --name "$CLUSTER"
done

echo "[imagenes] Listo."
