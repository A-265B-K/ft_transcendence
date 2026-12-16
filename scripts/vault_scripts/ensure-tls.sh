#!/usr/bin/env bash
set -euo pipefail
umask 077
dir=vault/tls

if [[ -d "$dir" ]]; then
    openssl verify -CAfile "$dir/ca.crt" -verify_hostname vault "$dir/server.crt" >/dev/null
    openssl x509 -in "$dir/server.crt" -checkend 0 -noout >/dev/null
    test -s "$dir/server.key"
    exit 0
fi

tmp=$(mktemp -d vault/.tls.XXXXXXXX)
trap 'rm -rf "$tmp"' EXIT
openssl req -new -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
    -subj '/CN=ft_transcendence Vault CA' -days 1825 \
    -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' \
    -addext 'keyUsage=critical,keyCertSign,cRLSign' \
    -keyout "$tmp/ca.key" -out "$tmp/ca.crt"
openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
    -subj '/CN=vault' -keyout "$tmp/server.key" -out "$tmp/server.csr"
openssl x509 -req -in "$tmp/server.csr" -CA "$tmp/ca.crt" -CAkey "$tmp/ca.key" \
    -CAcreateserial -days 365 -out "$tmp/server.crt" -extfile /dev/stdin <<'EXT'
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature
extendedKeyUsage=serverAuth
subjectAltName=DNS:vault,DNS:localhost,IP:127.0.0.1
EXT

# Bind individual files into containers with different UIDs. Keep the host directory private.
mkdir "$tmp/ready"
mv "$tmp/ca.crt" "$tmp/server.crt" "$tmp/server.key" "$tmp/ready/"
chmod 444 "$tmp/ready/"*
mv "$tmp/ready" "$dir"
