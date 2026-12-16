# ==============================================================================
# Dockerfile Multi-Stage - Dashboard CENAM (Compatible Docker local y Koyeb)
# ==============================================================================
FROM node:22-alpine AS frontend-builder
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci --silent
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim

ENV DEBIAN_FRONTEND=noninteractive
ENV PYTHONUNBUFFERED=1
ENV PORT=5000

# 1. Instalar dependencias del sistema y el Driver oficial de Microsoft para SQL Server
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    gnupg2 \
    unixodbc \
    unixodbc-dev \
    ca-certificates \
    && mkdir -p /etc/apt/keyrings \
    && curl -fsSL https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor -o /usr/share/keyrings/microsoft-prod.gpg \
    && curl -fsSL https://packages.microsoft.com/config/debian/12/prod.list > /etc/apt/sources.list.d/mssql-release.list \
    && apt-get update \
    && ACCEPT_EULA=Y apt-get install -y --no-install-recommends msodbcsql18 \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# 2. Configurar directorio de trabajo e instalar librerías de Python
WORKDIR /app
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r /app/backend/requirements.txt

# 3. Copiar código del backend, Excel base y frontend compilado
COPY backend/ /app/backend/
COPY --from=frontend-builder /frontend/dist/ /app/frontend/dist/
COPY ["Lista de sistemas FIVE _Líneas de T_ Proyectos_Convenios 2026-v2.xlsx", "/app/"]
COPY ["SistemasServicios_PN_SQL 1.xlsx", "/app/"]
COPY ["Equipos costeo.xlsx", "/app/"]
COPY ["Equipos costeo_servicio.xlsx", "/app/"]

WORKDIR /app/backend

EXPOSE 5000

CMD ["python", "server_prod.py"]
