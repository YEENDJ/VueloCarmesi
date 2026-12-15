#!/usr/bin/env bash
# Simulacro de recuperación: descifra un respaldo, lo restaura en un Postgres
# desechable, comprueba las filas y dice cuánto tardó cada paso.
#
#   bash scripts/bd/simulacro.sh vuelocarmesi-AAAA-MM-DD-HHMM.sql.gpg
#
# Solo necesita gpg y Docker. No recibe ninguna URL a propósito: no hay forma
# de apuntarlo por error a producción ni a la reserva.
#
# La clave se toma de RESPALDO_CLAVE (así lo corre el workflow) o, si no está,
# la pide gpg. La copia descifrada va directo al contenedor y desaparece con
# él: nunca queda en el disco con datos de clientes.
set -euo pipefail

cifrado="${1:?falta el archivo .sql.gpg}"
aqui="$(dirname "$0")"
contenedor="simulacro-bd-$$"
local_url="postgresql://postgres@127.0.0.1:5432/postgres"

# Git Bash convierte las rutas /… en rutas de Windows y rompe las que son de
# dentro del contenedor.
export MSYS_NO_PATHCONV=1

[ -f "$cifrado" ] || { echo "No existe el archivo: $cifrado" >&2; exit 1; }

limpiar() { docker rm -f -v "$contenedor" > /dev/null 2>&1 || true; }
trap limpiar EXIT

descifrar() {
  if [ -n "${RESPALDO_CLAVE:-}" ]; then
    gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 \
      --decrypt "$cifrado" 3<<< "$RESPALDO_CLAVE"
  else
    gpg --quiet --decrypt "$cifrado"
  fi
}

# La descarga de la imagen no cuenta: en una emergencia se restaura en una base
# que ya existe.
docker pull --quiet postgres:17 > /dev/null
# Sin puertos publicados: nadie fuera del contenedor puede entrar.
docker run -d --name "$contenedor" -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:17 > /dev/null

# Por TCP y no por el socket: el arranque levanta antes un servidor temporal
# que solo escucha en el socket y se apaga enseguida.
listo=""
for _ in $(seq 60); do
  if docker exec "$contenedor" pg_isready -q -h 127.0.0.1 -U postgres; then
    listo=1
    break
  fi
  sleep 1
done
[ -n "$listo" ] || { echo "El Postgres de prueba no arrancó." >&2; exit 1; }

docker exec "$contenedor" mkdir /bd
for f in restaurar.sh verificar.sh vaciar-public.sql contar-filas.sql; do
  docker exec -i "$contenedor" sh -c "cat > /bd/$f" < "$aqui/$f"
done

inicio=$SECONDS
descifrar | docker exec -i "$contenedor" sh -c 'cat > /bd/respaldo.sql'
descifrado=$SECONDS
docker exec "$contenedor" bash /bd/restaurar.sh "$local_url" /bd/respaldo.sql
restaurado=$SECONDS
docker exec "$contenedor" bash /bd/verificar.sh "$local_url" /bd/respaldo.sql
fin=$SECONDS

echo "Simulacro correcto en $((fin - inicio)) s:" \
  "descifrar $((descifrado - inicio)) s," \
  "restaurar $((restaurado - descifrado)) s," \
  "verificar $((fin - restaurado)) s."
