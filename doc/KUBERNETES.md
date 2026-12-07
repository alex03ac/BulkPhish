# BulkPhish en Kubernetes

Migración del `docker-compose.yml` a manifiestos de Kubernetes, desplegables en un clúster
local con **kind** (Kubernetes IN Docker). Es una alternativa a `docker compose up`: levanta
exactamente los mismos componentes y la misma configuración, pero orquestados por Kubernetes.

> La app sigue entrando por **https://localhost:8443** (uno u otro despliegue a la vez, no
> ambos: comparten los puertos 8443/8080). Si tienes Compose levantado, bájalo primero con
> `docker compose down`.

## Requisitos

- **Docker** (el mismo que ya usas para Compose).
- **kind** — https://kind.sigs.k8s.io/docs/user/quick-start/
- **kubectl** — https://kubernetes.io/docs/tasks/tools/
- El `.env` y los certificados de desarrollo (los mismos que Compose):
  ```bash
  ./scripts/generar-env.sh     # una vez (claves aleatorias)
  ./scripts/generar-certs.sh   # una vez (certificado TLS autofirmado)
  ```

Instalación sin privilegios de administrador (binarios en `~/.local/bin`):
```bash
mkdir -p ~/.local/bin
curl -Lo ~/.local/bin/kubectl "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
curl -Lo ~/.local/bin/kind "https://kind.sigs.k8s.io/dl/v0.27.0/kind-linux-amd64"
chmod +x ~/.local/bin/kubectl ~/.local/bin/kind
export PATH="$HOME/.local/bin:$PATH"   # añádelo a tu ~/.bashrc
```

## Arriba y abajo (un comando)

```bash
./scripts/k8s-arriba.sh          # crea el clúster, construye imágenes, despliega y espera
./scripts/k8s-abajo.sh           # borra el clúster kind entero (datos incluidos)
./scripts/k8s-abajo.sh --solo-app  # conserva el clúster; borra solo el namespace bulkphish
```

`k8s-arriba.sh` hace, en orden:
1. **Clúster kind** `bulkphish` (`k8s/kind-cluster.yaml`), si no existe.
2. **Imágenes propias** (`scripts/k8s-imagenes.sh`): construye los 4 servicios Go + el frontend
   con `docker compose build` y las carga en el clúster con `kind load docker-image`.
3. **Secrets y ConfigMaps** (`scripts/k8s-secretos.sh`): los crea a partir del `.env` y de los
   archivos reales del repo (ver abajo).
4. **Manifiestos**: `kubectl apply -k k8s/base`.
5. **Espera** a que todos los `rollout` terminen.

## Paneles internos (port-forward)

Igual que en Compose, solo el WAF está publicado. Los paneles se abren bajo demanda:

```bash
kubectl -n bulkphish port-forward svc/grafana 3000:3000      # http://localhost:3000
kubectl -n bulkphish port-forward svc/prometheus 9090:9090   # http://localhost:9090
kubectl -n bulkphish port-forward svc/mailpit 8025:8025      # http://localhost:8025
kubectl -n bulkphish port-forward svc/rabbitmq 15672:15672   # http://localhost:15672
```

## Estructura

```
k8s/
  kind-cluster.yaml          # clúster de 1 nodo; publica 8443/8080 en 127.0.0.1
  base/
    kustomization.yaml       # ensambla todo: kubectl apply -k k8s/base
    namespace.yaml
    postgres.yaml keycloak-db.yaml rabbitmq.yaml   # StatefulSet + PVC
    mailpit.yaml
    keycloak.yaml keycloak-init-job.yaml           # Deployment + Job
    autenticacion.yaml campanas.yaml resultados.yaml correos.yaml
    frontend.yaml gateway.yaml waf.yaml            # panel + entrada
    prometheus.yaml grafana.yaml                   # observabilidad
    networkpolicies.yaml                           # segmentación de red
scripts/
  k8s-arriba.sh  k8s-abajo.sh  k8s-imagenes.sh  k8s-secretos.sh
```

## Del Compose a Kubernetes (equivalencias)

| docker-compose | Kubernetes |
|---|---|
| `services:` (contenedor sin estado) | `Deployment` + `Service` (ClusterIP) |
| postgres / keycloak-db / rabbitmq (con volumen) | `StatefulSet` + `volumeClaimTemplates` (PVC) |
| `keycloak-init` (`restart: "no"`) | `Job` (idempotente, se autolimpia) |
| puertos `127.0.0.1:8443` del WAF | `Service` **NodePort** + `extraPortMappings` de kind |
| variables del `.env` | `Secret` `bulkphish-secretos` (+ `bulkphish-tls`) |
| archivos montados (`nginx.conf`, `prometheus.yml`, realm, SQL...) | `ConfigMap` creados desde los **mismos** archivos del repo |
| redes `publica` / `interna` | `NetworkPolicy` (deny-por-defecto + salida confinada) |
| `read_only`, `cap_drop: ALL`, `no-new-privileges`, `mem_limit` | `securityContext` + `resources.limits` |

### Secrets y ConfigMaps: una sola fuente de verdad

No se duplica configuración ni se suben secretos a Git. `scripts/k8s-secretos.sh` crea:

- **Secrets** desde `.env` (`bulkphish-secretos`) y desde `gateway/certs/` (`bulkphish-tls`).
  Las URLs con credenciales embebidas (`BD_URL`, `AMQP_URL`) se componen aquí.
- **ConfigMaps** desde los archivos reales: `gateway/nginx.conf`, `observabilidad/prometheus.yml`,
  el provisioning y los dashboards de Grafana, `keycloak/realm-bulkphish.json`,
  `keycloak/keycloak-init.sh`, `bd/inicializar.sh` y `bd/esquemas/*.sql`.

Como los nombres de los `Service` coinciden con los nombres de servicio del Compose
(`postgres`, `rabbitmq`, `keycloak`, `autenticacion`, ...), **esos archivos de configuración
funcionan sin cambios**: el DNS interno de Kubernetes resuelve los mismos nombres.

## Endurecimiento (igual que en Compose)

- Servicios Go, gateway y frontend: `runAsNonRoot`, `readOnlyRootFilesystem`, `cap_drop: ALL`,
  `allowPrivilegeEscalation: false`, con `/tmp` como `emptyDir` donde NGINX lo necesita.
- Imágenes de terceros (postgres, rabbitmq, keycloak, grafana, prometheus): `allowPrivilegeEscalation:
  false` y, cuando la imagen lo permite, usuario no-root; el WAF (CRS) conserva su modelo (como en Compose).
- `resources.requests/limits` reproducen los `mem_limit` del Compose.

## NetworkPolicies — aviso importante sobre kind

`k8s/base/networkpolicies.yaml` reproduce la segmentación de las redes `publica`/`interna`:
**denegar toda entrada por defecto** y permitir solo los flujos necesarios, y **confinar la
salida** de cada pod a la red del namespace + DNS (ningún pod habla con Internet).

**kind usa por defecto el CNI `kindnet`, que NO aplica NetworkPolicies.** En kind quedan como
intención declarativa y documentación de los flujos. Para **hacerlas cumplir** (y verificarlas)
hay que usar un CNI que las soporte, p. ej. **Calico**: crear el clúster con
`networking: { disableDefaultCNI: true }` en `kind-cluster.yaml` e instalar Calico antes de
desplegar. En el clúster de desarrollo tal cual, la segmentación efectiva la siguen dando el
WAF (única entrada) y el modelo de un rol/esquema por servicio en PostgreSQL.

## Diagnóstico rápido

```bash
kubectl -n bulkphish get pods                     # estado de todo
kubectl -n bulkphish logs deploy/<servicio>       # registros
kubectl -n bulkphish describe pod <pod>           # eventos (sondas, montajes, imágenes)
kubectl -n bulkphish get events --sort-by=.lastTimestamp | tail
```
