FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tini && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/sdk/package.json packages/sdk/package.json
RUN npm ci --no-audit --no-fund
COPY . .
ENTRYPOINT ["/usr/bin/tini", "--"]
FROM base AS api
USER node
CMD ["npm","run","api"]
FROM base AS worker
USER root
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
USER node
CMD ["npm","run","worker"]
FROM base AS web
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w apps/web
USER node
EXPOSE 3000
CMD ["npm","run","start","-w","apps/web"]
# Browser acceptance runner. Joins the Compose network (see docs/adr/0001).
# The Playwright image is pinned by version and digest and must match the
# exact @playwright/test version in package-lock.json.
FROM mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5 AS e2e
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=base --chown=pwuser:pwuser /app /app
RUN mkdir -p /app/e2e-results && chown pwuser:pwuser /app/e2e-results
USER pwuser
# CI is passed in from the environment (docker-compose.yml), not baked in, so
# local runs keep failure traces and CI runs do not produce them.
ENV E2E_RESULTS_DIR=/app/e2e-results E2E_FIXTURE_DIR=/tmp/streamforge-e2e
CMD ["npx","playwright","test","-c","tests/e2e"]
