FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HOME=/app/.cache/huggingface

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Source is bind-mounted by docker-compose, so edits on the Mac show up instantly.
COPY . .

# Generated code from the LLM runs as an unprivileged user, not root.
RUN useradd -m runner && chown -R runner /app
USER runner

CMD ["bash"]
