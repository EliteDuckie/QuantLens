# Build from repo root:
#   docker build -f backend/Dockerfile -t quantlens-backend .

# Stage 1: Compile the C++17 numerical engine
FROM debian:bookworm-slim AS engine-builder

RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /engine
COPY engine/main.cpp .

RUN mkdir -p /out \
    && g++ -std=c++17 -O2 -Wall -Wextra -Wpedantic \
    -static-libstdc++ -static-libgcc \
    -o /out/quant_engine main.cpp

# Stage 2: Python slim runtime with FastAPI + compiled C++ binary
FROM python:3.12-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ENGINE_BIN=/usr/local/bin/quant_engine \
    LOCAL_CSV_FALLBACK=/app/sample_data.csv

WORKDIR /app

# Install Python dependencies first for better layer caching
COPY backend/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r /app/requirements.txt

# Copy backend source, SQL schema, fallback sample CSV, and compiled C++ engine
COPY backend/app /app/app
COPY backend/sql /app/sql
COPY engine/sample_data.csv /app/sample_data.csv
COPY --from=engine-builder /out/quant_engine /usr/local/bin/quant_engine

RUN chmod +x /usr/local/bin/quant_engine

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
