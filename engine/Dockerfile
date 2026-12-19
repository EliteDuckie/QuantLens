# Stage 1: Compile the C++17 numerical engine
FROM debian:bookworm-slim AS builder

RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY main.cpp .

RUN mkdir -p /out \
    && g++ -std=c++17 -O2 -Wall -Wextra -Wpedantic \
    -static-libstdc++ -static-libgcc \
    -o /out/quant_engine main.cpp

# Stage 2: Minimal runtime image containing only the compiled binary + sample CSV
FROM debian:bookworm-slim AS runtime

WORKDIR /app
COPY --from=builder /out/quant_engine /usr/local/bin/quant_engine
COPY sample_data.csv /app/sample_data.csv

RUN chmod +x /usr/local/bin/quant_engine

ENTRYPOINT ["/usr/local/bin/quant_engine"]
CMD ["--input", "/app/sample_data.csv", "--window", "20", "--z-threshold", "2.5"]
