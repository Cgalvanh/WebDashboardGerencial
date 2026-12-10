# ==============================================================================
# Dockerfile - Dashboard CENAM de Indicadores y Trazabilidad de Servicios
# ==============================================================================
FROM python:3.12-slim

# Evitar prompts interactivos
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

# 2. Configurar directorio de trabajo
WORKDIR /app

# 3. Instalar librerías de Python
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r /app/backend/requirements.txt

# 4. Copiar código del backend
COPY backend/ /app/backend/

# 5. Copiar frontend compilado (dist)
COPY frontend/dist/ /app/frontend/dist/

# 6. Definir directorio de ejecución
WORKDIR /app/backend

# Exponer puerto 5000
EXPOSE 5000

# Iniciar servidor de producción multihilo (Waitress)
CMD ["python", "server_prod.py"]
