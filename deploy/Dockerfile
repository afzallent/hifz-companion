FROM oven/bun:latest AS build
WORKDIR /app
ENV NODE_OPTIONS=--max-old-space-size=3072

COPY package.json ./

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
RUN bun install

COPY . .

# Dummy tsconfig to prevent Rolldown/Vite lookup issue
RUN mkdir -p .nuxt && for f in tsconfig.json tsconfig.app.json tsconfig.server.json tsconfig.shared.json tsconfig.node.json; do printf '{"compilerOptions":{}}\n' > .nuxt/$f; done

ENV NUXT_APP_BASE_URL=/
ENV NUXT_PUBLIC_SITE_URL=https://hifz.thauba.com

RUN bun run build

FROM oven/bun:latest
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=80
ENV HOST=0.0.0.0
ENV NITRO_PORT=80
ENV NITRO_HOST=0.0.0.0
ENV NUXT_PUBLIC_SITE_URL=https://hifz.thauba.com
ENV HIFZ_DB_PATH=/app/data/hifz.sqlite

COPY --from=build /app/.output /app/.output
COPY --from=build /app/node_modules /app/node_modules
COPY package.json ./

RUN mkdir -p /app/data

EXPOSE 80
CMD ["bun", ".output/server/index.mjs"]
