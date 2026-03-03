FROM node:20-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*

FROM base AS contracts
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY hardhat.config.ts tsconfig.json ./
COPY contracts ./contracts
COPY scripts ./scripts
COPY test ./test
COPY allowlist.json ./allowlist.json
CMD ["npx", "hardhat", "node", "--hostname", "0.0.0.0", "--port", "8545"]

FROM node:20-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
EXPOSE 3000
CMD ["npm", "run", "dev"]
