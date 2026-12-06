#!/bin/sh
# Crea (o actualiza) el usuario administrador en el realm bulkphish a partir de
# variables de entorno. NO contiene secretos: la contraseña viene del .env en
# tiempo de ejecución. Es idempotente (se puede volver a ejecutar sin problema).
set -eu

KCADM=/opt/keycloak/bin/kcadm.sh
SRV=http://keycloak:8080/auth
REALM=bulkphish

echo "[init] Esperando a que Keycloak esté listo..."
i=0
conectado=0
while [ "$i" -lt 60 ]; do
  if "$KCADM" config credentials --server "$SRV" --realm master \
      --user "$KEYCLOAK_ADMIN" --password "$KEYCLOAK_ADMIN_CLAVE" >/dev/null 2>&1; then
    conectado=1
    break
  fi
  i=$((i + 1))
  sleep 3
done
if [ "$conectado" -ne 1 ]; then
  echo "[init] ERROR: Keycloak no respondió a tiempo."
  exit 1
fi

# ¿Ya existe el usuario?
USUARIO_ID=$("$KCADM" get users -r "$REALM" -q username="$ADMIN_CORREO" -q exact=true \
  --fields id --format csv --noquotes 2>/dev/null | head -n1)

if [ -z "$USUARIO_ID" ]; then
  echo "[init] Creando usuario ${ADMIN_CORREO}..."
  "$KCADM" create users -r "$REALM" \
    -s username="$ADMIN_CORREO" \
    -s email="$ADMIN_CORREO" \
    -s enabled=true \
    -s emailVerified=true \
    -s firstName="Administrador" \
    -s lastName="BulkPhish" \
    -s 'requiredActions=[]' >/dev/null
  USUARIO_ID=$("$KCADM" get users -r "$REALM" -q username="$ADMIN_CORREO" -q exact=true \
    --fields id --format csv --noquotes 2>/dev/null | head -n1)
else
  echo "[init] El usuario ya existe; completando perfil y limpiando acciones requeridas..."
  "$KCADM" update "users/$USUARIO_ID" -r "$REALM" \
    -s enabled=true \
    -s emailVerified=true \
    -s firstName="Administrador" \
    -s lastName="BulkPhish" \
    -s 'requiredActions=[]' >/dev/null
fi

if [ -z "$USUARIO_ID" ]; then
  echo "[init] ERROR: no se pudo obtener/crear el usuario."
  exit 1
fi

echo "[init] Estableciendo la contraseña (no temporal)..."
"$KCADM" set-password -r "$REALM" --username "$ADMIN_CORREO" --new-password "$ADMIN_CLAVE"

echo "[init] Asignando el rol 'admin'..."
"$KCADM" add-roles -r "$REALM" --uusername "$ADMIN_CORREO" --rolename admin >/dev/null 2>&1 || true

echo "[init] Usuario administrador listo en el realm ${REALM}."
