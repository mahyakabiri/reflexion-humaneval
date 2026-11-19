# Node.js binaries are copied from the official image (no extra apt repo needed).
FROM node:22-bookworm-slim AS node

FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HOME=/app/.cache/huggingface

WORKDIR /app

# libstdc++6 is needed by the node binary.
RUN apt-get update && apt-get install -y --no-install-recommends git libstdc++6 \
    && rm -rf /var/lib/apt/lists/*

# Node.js 22 + npm, for the TypeScript infrastructure in ts/
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
    && node --version && npm --version

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Source is bind-mounted by docker-compose, so edits on the Mac show up instantly.
COPY . .

# Generated code from the LLM runs as an unprivileged user, not root.
# (The TypeScript executor also refuses to run generated code as root.)
RUN useradd -m runner && chown -R runner /app
USER runner

CMD ["bash"]
