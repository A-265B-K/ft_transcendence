ui = true

listener "tcp" {
  address	= "0.0.0.0:8200"
  tls_cert_file = "/run/vault-server.crt"
  tls_key_file = "/run/vault-server.key"
}

storage "file" {
  path = "/vault/data"
}

api_addr = "https://vault:8200"