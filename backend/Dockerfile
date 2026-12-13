FROM alpine/openssl:3.5.7 AS certs

RUN mkdir -p /ssl
RUN openssl req -x509 -nodes -days 365 \
-newkey rsa:2048 \
-subj "/CN=localhost" \
-addext "subjectAltName=DNS:localhost,DNS:*.localhost" \
-keyout /ssl/backend_tls_key \
-out /ssl/backend_tls_cert


FROM node:26.7.0-alpine
WORKDIR /workspace
COPY package.json package-lock.json ./

COPY --from=certs /ssl/backend_tls_key /ssl/backend_tls_key
COPY --from=certs /ssl/backend_tls_cert /ssl/backend_tls_cert

RUN npm ci

WORKDIR /workspace/app
CMD [ "../node_modules/.bin/tsx", "watch", "srcs/server.ts" ]
