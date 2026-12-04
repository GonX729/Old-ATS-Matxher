# Full app image: Next.js + pdflatex + poppler (pdftotext). Also usable for the LaTeX service:
#   docker run ... instanhire node scripts/latex-service.mjs
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends \
      texlive-latex-base texlive-latex-recommended texlive-latex-extra texlive-fonts-recommended lmodern \
      poppler-utils util-linux ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM base
ENV NODE_ENV=production
RUN useradd -m app
COPY --from=build --chown=app:app /app /app
USER app
EXPOSE 3000
CMD ["npm", "start"]
