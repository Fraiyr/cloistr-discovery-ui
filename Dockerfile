# Build stage
FROM node:22.23.3-alpine AS builder

WORKDIR /app

# Install pnpm
RUN corepack enable && corepack prepare pnpm@10.29.3 --activate

# Copy source
COPY . .

# Build identity for /version.json (@cloistr/vite-config buildVersionPlugin).
# The kaniko template passes these as build-args. CI=true also
# changes how pnpm installs, so the install below runs without it.
# CI=true makes the build refuse to finish without a commit; a local build
# without git info needs --build-arg CI=.
ARG CI=true
ARG CI_COMMIT_SHA
ARG CI_COMMIT_REF_NAME
ARG CI_PIPELINE_ID

# Build. One RUN on purpose: the CI builder (kaniko) stores a copy of what every RUN
# leaves behind, also in stages that are thrown away. So install, build and delete
# the packages in the same RUN.
# /builds on purpose: in CI that folder is mounted from outside the image, and in
# the cluster it is held in memory. The CI builder (kaniko) does not copy mounted
# folders, and the packages never touch the slow disk (one Pages install took
# 19 seconds there against 5 to 12 minutes). Elsewhere it is an ordinary folder.
RUN W=/builds/.image-build && rm -rf $W && mkdir -p $W && cp -a . $W && cd $W && \
    export npm_config_store_dir=$W/.store && \
    env -u CI pnpm install --frozen-lockfile && \
    pnpm build && \
    cp -a dist /app/dist && \
    cd /app && rm -rf $W

# Production stage - serve with nginx (unprivileged for OpenShift)
FROM nginxinc/nginx-unprivileged:alpine

# Copy built assets
COPY --from=builder /app/dist /usr/share/nginx/html

# nginx config is a template: the base image substitutes CLOISTR_* vars at
# start (filter keeps nginx's own $uri etc. untouched) and writes /config.js.
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# Fail-closed: no production values in the image. Every CLOISTR_* value comes
# from the deployment (cloistr-config); one left unset is served as "". (Until
# the fail-closed collab-common release, the bundle still has its own fallback
# for an empty URL; that is the library's to remove.) They are declared empty
# so nginx substitutes "" rather than leaving the literal ${...}.
ENV CLOISTR_RELAY_URL= \
    CLOISTR_SIGNER_URL= \
    CLOISTR_BLOSSOM_URL= \
    CLOISTR_DISCOVERY_URL= \
    CLOISTR_APP_URL= \
    CLOISTR_ENVIRONMENT= \
    CLOISTR_BASE_DOMAIN= \
    CLOISTR_PUBLIC_RELAYS= \
    CLOISTR_DISCOVERY_PROBE_LOCATION= \
    NGINX_ENVSUBST_FILTER=^CLOISTR_

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
