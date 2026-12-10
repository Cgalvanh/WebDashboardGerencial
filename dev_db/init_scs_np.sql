-- ==============================================================================
-- Script de Inicialización de Base de Datos de Prueba: SCS_NP (Esquema SCSAdmin)
-- Compatible con SQL Server 2022 (Docker) y WebDashboardGerencial
-- ==============================================================================

IF DB_ID('SCS_NP') IS NULL
BEGIN
    CREATE DATABASE [SCS_NP];
END
GO

USE [SCS_NP];
GO

IF SCHEMA_ID('SCSAdmin') IS NULL
BEGIN
    EXEC('CREATE SCHEMA [SCSAdmin]');
END
GO

-- ==============================================================================
-- 1. TABLAS MAESTRAS Y TRANSACCIONALES
-- ==============================================================================

IF OBJECT_ID('[SCSAdmin].[tdSistemasReferencia]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[tdSistemasReferencia] (
        [IdtdSistemasReferencia] INT NOT NULL PRIMARY KEY,
        [Clave] NVARCHAR(50) NULL,
        [Descripcion] NVARCHAR(255) NULL,
        [Direccion] NVARCHAR(50) NULL,
        [Area] NVARCHAR(50) NULL,
        [Activo] BIT NOT NULL DEFAULT 1
    );
END
GO

IF OBJECT_ID('[SCSAdmin].[tcPatrones]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[tcPatrones] (
        [IdPatron] INT NOT NULL PRIMARY KEY,
        [Clave] NVARCHAR(50) NULL,
        [Nombre] NVARCHAR(255) NULL,
        [Direccion] NVARCHAR(50) NULL,
        [IdEstado] INT NOT NULL DEFAULT 1
    );
END
GO

IF OBJECT_ID('[SCSAdmin].[tdCotizaciones]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[tdCotizaciones] (
        [IdCoti] INT NOT NULL,
        [Partida] INT NOT NULL,
        [CIS] NVARCHAR(100) NULL,
        CONSTRAINT PK_tdCotizaciones PRIMARY KEY ([IdCoti], [Partida])
    );
END
GO

IF OBJECT_ID('[SCSAdmin].[ProgServiciosCal]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[ProgServiciosCal] (
        [IdProgSer] INT NOT NULL,
        [PartidaP] INT NOT NULL,
        [NoProgramacion] INT NOT NULL,
        [IdCoti] INT NULL,
        [Partida] INT NULL,
        CONSTRAINT PK_ProgServiciosCal PRIMARY KEY ([IdProgSer], [PartidaP], [NoProgramacion])
    );
END
GO

IF OBJECT_ID('[SCSAdmin].[ProgramacionServicio]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[ProgramacionServicio] (
        [IdServ] INT NOT NULL PRIMARY KEY,
        [IdProgSer] INT NULL,
        [PartidaP] INT NULL,
        [NoProgramacion] INT NULL
    );
END
GO

IF OBJECT_ID('[SCSAdmin].[tbServicios700Base]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[tbServicios700Base] (
        [IdServ] INT NOT NULL PRIMARY KEY,
        [Servicio] NVARCHAR(100) NOT NULL,
        [Codigo] NVARCHAR(100) NULL,
        [Descripcion] NVARCHAR(255) NULL,
        [IdArea] NVARCHAR(20) NULL,
        [Laboratorio] NVARCHAR(50) NULL,
        [Tipo] NVARCHAR(50) NULL,
        [PrecioUnitario] DECIMAL(18, 2) NOT NULL DEFAULT 0,
        [Cantidad] INT NOT NULL DEFAULT 1,
        [Subtotal] DECIMAL(18, 2) NOT NULL DEFAULT 0,
        [IdMon] INT NOT NULL DEFAULT 1,
        [Entregable] DATETIME NULL,
        [FechaRecepcion] DATETIME NULL,
        [FechaEmision] DATETIME NULL,
        [Origen] NVARCHAR(50) NULL,
        [Secundario] NVARCHAR(20) NULL,
        [EstadoCert] NVARCHAR(10) NULL
    );
END
GO

IF OBJECT_ID('[SCSAdmin].[tbServicioSistemaPatronBase]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[tbServicioSistemaPatronBase] (
        [IdRow] INT IDENTITY(1,1) PRIMARY KEY,
        [CIS] NVARCHAR(100) NOT NULL,
        [Descripcion] NVARCHAR(255) NULL,
        [Tipo Servicio] NVARCHAR(100) NULL,
        [Clave Sistema Referencia] NVARCHAR(50) NULL,
        [Descripción Sistema Referencia] NVARCHAR(255) NULL,
        [Clave Patrón Sistema] NVARCHAR(50) NULL,
        [Clave Patrón Servicio] NVARCHAR(50) NULL,
        [IdCServ] INT NULL,
        [IdtdSistemaReferencia] INT NULL
    );
END
GO

IF OBJECT_ID('[SCSAdmin].[tbSistemaPatronBase]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[tbSistemaPatronBase] (
        [IdRow] INT IDENTITY(1,1) PRIMARY KEY,
        [Direccion Sistema] NVARCHAR(50) NULL,
        [Clave Sistema Referencia] NVARCHAR(50) NULL,
        [Descripción Sistema Referencia] NVARCHAR(255) NULL,
        [Direccion Patrón] NVARCHAR(50) NULL,
        [Clave Patrón] NVARCHAR(50) NULL,
        [Nombre Patrón] NVARCHAR(255) NULL
    );
END
GO

IF OBJECT_ID('[SCSAdmin].[tbServicioSectorBase]', 'U') IS NULL
BEGIN
    CREATE TABLE [SCSAdmin].[tbServicioSectorBase] (
        [IdRow] INT IDENTITY(1,1) PRIMARY KEY,
        [CIS] NVARCHAR(100) NOT NULL,
        [Eje] NVARCHAR(20) NULL,
        [Sector] NVARCHAR(20) NULL,
        [Detalle] NVARCHAR(20) NULL,
        [Descripcion] NVARCHAR(255) NULL,
        [Porcentaje] FLOAT NOT NULL DEFAULT 0
    );
END
GO

-- ==============================================================================
-- 2. VISTAS ESPERADAS POR EL BACKEND
-- ==============================================================================

CREATE OR ALTER VIEW [SCSAdmin].[vServicios700v2] AS
SELECT
    [IdServ], [Servicio], [Codigo], [Descripcion], [IdArea], [Laboratorio],
    [Tipo], [PrecioUnitario], [Cantidad], [Subtotal], [IdMon],
    [Entregable], [FechaRecepcion], [FechaEmision], [Origen], [Secundario], [EstadoCert]
FROM [SCSAdmin].[tbServicios700Base];
GO

CREATE OR ALTER VIEW [SCSAdmin].[vServicioSistemaPatron] AS
SELECT
    [CIS],
    [Descripcion],
    [Tipo Servicio],
    [Clave Sistema Referencia],
    [Descripción Sistema Referencia],
    [Clave Patrón Sistema],
    [Clave Patrón Servicio],
    [IdCServ],
    [IdtdSistemaReferencia]
FROM [SCSAdmin].[tbServicioSistemaPatronBase];
GO

CREATE OR ALTER VIEW [SCSAdmin].[vSistemaPatron] AS
SELECT
    [Direccion Sistema],
    [Clave Sistema Referencia],
    [Descripción Sistema Referencia],
    [Direccion Patrón],
    [Clave Patrón],
    [Nombre Patrón]
FROM [SCSAdmin].[tbSistemaPatronBase];
GO

CREATE OR ALTER VIEW [SCSAdmin].[vServicioSector] AS
SELECT
    [CIS], [Eje], [Sector], [Detalle], [Descripcion], [Porcentaje]
FROM [SCSAdmin].[tbServicioSectorBase];
GO

-- ==============================================================================
-- 3. DATOS DE PRUEBA (IDEMPOTENTE)
-- ==============================================================================

IF NOT EXISTS (SELECT 1 FROM [SCSAdmin].[tdSistemasReferencia])
BEGIN
    INSERT INTO [SCSAdmin].[tdSistemasReferencia] ([IdtdSistemasReferencia], [Clave], [Descripcion], [Direccion], [Area], [Activo]) VALUES
    (1, 'SM-DIM-01', 'Sistema de Medición de Bloques Patrón por Interferometría', '740', '740', 1),
    (2, 'SM-MAS-01', 'Sistema de Comparación de Masas de Alta Exactitud', '730', '730', 1),
    (3, 'SM-FLU-01', 'Sistema Gravimétrico de Flujo de Líquidos', '720', '720', 1),
    (4, 'SM-ELE-01', 'Sistema de Calibración de Tensión Alterna/Continua', '410', '410', 1),
    (5, 'SM-TEM-01', 'Sistema de Puntos Fijos de Temperatura ITS-90', '510', '510', 1),
    (6, 'SM-QUI-01', 'Sistema de Análisis Cromatográfico Primario', '810', '810', 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM [SCSAdmin].[tcPatrones])
BEGIN
    INSERT INTO [SCSAdmin].[tcPatrones] ([IdPatron], [Clave], [Nombre], [Direccion], [IdEstado]) VALUES
    (1, 'CNM-PNM-01', 'Patrón Nacional de Longitud', '740', 1),
    (2, 'CNM-PNM-02', 'Patrón Nacional de Masa', '730', 1),
    (3, 'CNM-PNM-03', 'Patrón Nacional de Flujo de Líquidos', '720', 1),
    (4, 'CNM-PNM-04', 'Patrón Nacional de Tensión Eléctrica (Efecto Josephson)', '410', 1),
    (5, 'CNM-PNM-05', 'Patrón Nacional de Temperatura', '510', 1),
    (6, 'CNM-PNM-06', 'Patrón Nacional de Cantidad de Sustancia', '810', 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM [SCSAdmin].[tbSistemaPatronBase])
BEGIN
    INSERT INTO [SCSAdmin].[tbSistemaPatronBase] ([Direccion Sistema], [Clave Sistema Referencia], [Descripción Sistema Referencia], [Direccion Patrón], [Clave Patrón], [Nombre Patrón]) VALUES
    ('740', 'SM-DIM-01', 'Sistema de Medición de Bloques Patrón por Interferometría', '740', 'CNM-PNM-01', 'Patrón Nacional de Longitud'),
    ('730', 'SM-MAS-01', 'Sistema de Comparación de Masas de Alta Exactitud', '730', 'CNM-PNM-02', 'Patrón Nacional de Masa'),
    ('720', 'SM-FLU-01', 'Sistema Gravimétrico de Flujo de Líquidos', '720', 'CNM-PNM-03', 'Patrón Nacional de Flujo de Líquidos'),
    ('720', 'SM-FLU-01', 'Sistema Gravimétrico de Flujo de Líquidos', '730', 'CNM-PNM-02', 'Patrón Nacional de Masa'),
    ('410', 'SM-ELE-01', 'Sistema de Calibración de Tensión Alterna/Continua', '410', 'CNM-PNM-04', 'Patrón Nacional de Tensión Eléctrica (Efecto Josephson)'),
    ('510', 'SM-TEM-01', 'Sistema de Puntos Fijos de Temperatura ITS-90', '510', 'CNM-PNM-05', 'Patrón Nacional de Temperatura'),
    ('810', 'SM-QUI-01', 'Sistema de Análisis Cromatográfico Primario', '810', 'CNM-PNM-06', 'Patrón Nacional de Cantidad de Sustancia');
END
GO

IF NOT EXISTS (SELECT 1 FROM [SCSAdmin].[tbServicioSistemaPatronBase])
BEGIN
    INSERT INTO [SCSAdmin].[tbServicioSistemaPatronBase]
    ([CIS], [Descripcion], [Tipo Servicio], [Clave Sistema Referencia], [Descripción Sistema Referencia], [Clave Patrón Sistema], [Clave Patrón Servicio], [IdCServ], [IdtdSistemaReferencia])
    VALUES
    -- Camino vía sistema + directo (AMBOS)
    ('730-F007-114-CC', 'Calibración de pesas patrón clase E1', 'Calibración', 'SM-MAS-01', 'Sistema de Comparación de Masas de Alta Exactitud', 'CNM-PNM-02', 'CNM-PNM-02', 1001, 2),
    -- Solo vía sistema
    ('740-D014A-001-CC', 'Calibración de bloques patrón grado 0', 'Calibración', 'SM-DIM-01', 'Sistema de Medición de Bloques Patrón por Interferometría', 'CNM-PNM-01', NULL, 1002, 1),
    ('720-C001-010-CC', 'Calibración de medidor de flujo másico', 'Calibración', 'SM-FLU-01', 'Sistema Gravimétrico de Flujo de Líquidos', 'CNM-PNM-03', NULL, 1003, 3),
    ('720-C001-010-CC', 'Calibración de medidor de flujo másico', 'Calibración', 'SM-FLU-01', 'Sistema Gravimétrico de Flujo de Líquidos', 'CNM-PNM-02', NULL, 1003, 3),
    -- Solo patrón directo
    ('410-E001-002-CC', 'Calibración de patrón de tensión DC 10 V', 'Calibración', NULL, NULL, NULL, 'CNM-PNM-04', 1004, NULL),
    ('510-M002-005-CC', 'Calibración de termómetro de resistencia de platino', 'Calibración', 'SM-TEM-01', 'Sistema de Puntos Fijos de Temperatura ITS-90', 'CNM-PNM-05', NULL, 1005, 5),
    -- Sin relación (para probar alertas en Gestión de Asignaciones y Cobertura)
    ('810-Q003-008-CC', 'Certificación de material de referencia de gases', 'MRC', NULL, NULL, NULL, NULL, 1006, NULL),
    ('610-A001-001-CC', 'Medición de nivel de presión sonora', 'Calibración', NULL, NULL, NULL, NULL, 1007, NULL);
END
GO

IF NOT EXISTS (SELECT 1 FROM [SCSAdmin].[tbServicioSectorBase])
BEGIN
    INSERT INTO [SCSAdmin].[tbServicioSectorBase] ([CIS], [Eje], [Sector], [Detalle], [Descripcion], [Porcentaje]) VALUES
    ('730-F007-114-CC', 'I', 'A', '', 'Sector salud.', 15.0),
    ('730-F007-114-CC', 'II', 'A', '', 'Sector Comercio.', 25.0),
    ('730-F007-114-CC', 'III', 'A', '', 'Sector manufactura.', 40.0),
    ('730-F007-114-CC', 'III', 'C', '', 'Sector Energía.', 20.0),
    ('740-D014A-001-CC', 'III', 'A', '', 'Sector manufactura automotriz y aeroespacial.', 70.0),
    ('740-D014A-001-CC', 'II', 'A', '', 'Sector Comercio.', 30.0),
    ('720-C001-010-CC', 'III', 'C', '', 'Sector Energía e hidrocarburos.', 80.0),
    ('720-C001-010-CC', 'I', 'B', '', 'Sector agua y medio ambiente.', 20.0),
    ('410-E001-002-CC', 'III', 'C', '', 'Sector Energía eléctrica.', 60.0),
    ('410-E001-002-CC', 'III', 'A', '', 'Sector manufactura electrónica.', 40.0);
    -- Nota: 510-M002-005-CC, 810-Q003-008-CC y 610-A001-001-CC quedan sin sector para validar alertas
END
GO

IF NOT EXISTS (SELECT 1 FROM [SCSAdmin].[tdCotizaciones])
BEGIN
    INSERT INTO [SCSAdmin].[tdCotizaciones] ([IdCoti], [Partida], [CIS]) VALUES
    (5001, 1, '730-F007-114-CC'),
    (5002, 1, '740-D014A-001-CC'),
    (5003, 1, '720-C001-010-CC'),
    (5004, 1, '410-E001-002-CC'),
    (5005, 1, '510-M002-005-CC'),
    (5006, 1, '810-Q003-008-CC'),
    (5007, 1, '610-A001-001-CC');

    INSERT INTO [SCSAdmin].[ProgServiciosCal] ([IdProgSer], [PartidaP], [NoProgramacion], [IdCoti], [Partida]) VALUES
    (101, 1, 1, 5001, 1),
    (102, 1, 1, 5002, 1),
    (103, 1, 1, 5003, 1),
    (104, 1, 1, 5004, 1),
    (105, 1, 1, 5005, 1),
    (106, 1, 1, 5006, 1),
    (107, 1, 1, 5007, 1);

    INSERT INTO [SCSAdmin].[ProgramacionServicio] ([IdServ], [IdProgSer], [PartidaP], [NoProgramacion]) VALUES
    (1, 101, 1, 1), (2, 101, 1, 1), (3, 101, 1, 1),
    (4, 102, 1, 1), (5, 102, 1, 1), (6, 102, 1, 1),
    (7, 103, 1, 1), (8, 103, 1, 1),
    (9, 104, 1, 1), (10, 104, 1, 1),
    (11, 105, 1, 1), (12, 105, 1, 1),
    (13, 106, 1, 1), (14, 107, 1, 1),
    (15, 101, 1, 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM [SCSAdmin].[tbServicios700Base])
BEGIN
    INSERT INTO [SCSAdmin].[tbServicios700Base]
    ([IdServ], [Servicio], [Codigo], [Descripcion], [IdArea], [Laboratorio], [Tipo], [PrecioUnitario], [Cantidad], [Subtotal], [IdMon], [Entregable], [FechaRecepcion], [FechaEmision], [Origen], [Secundario], [EstadoCert])
    VALUES
    -- 2026 (Año en curso)
    (1,  'SERV-2026-001', 'F007-114-CC', 'Calibración de pesas patrón clase E1',              '730', 'F007',  'Calibración', 18500.00, 1, 18500.00, 1, '2026-01-18', '2026-01-05', '2026-01-17', 'Externo', 'No', 'EM'),
    (2,  'SERV-2026-002', 'F007-114-CC', 'Calibración de pesas patrón clase E1',              '730', 'F007',  'Calibración', 22000.00, 1, 22000.00, 1, '2026-03-12', '2026-03-01', '2026-03-11', 'Externo', 'Si', 'EM'),
    (4,  'SERV-2026-003', 'D014A-001-CC','Calibración de bloques patrón grado 0',             '740', 'D014A', 'Calibración',  1200.00, 1,  1200.00, 2, '2026-02-20', '2026-02-04', '2026-02-19', 'Externo', 'No', 'EM'),
    (5,  'SERV-2026-004', 'D014A-001-CC','Calibración de bloques patrón grado 0',             '740', 'D014A', 'Calibración', 24500.00, 1, 24500.00, 1, '2026-04-08', '2026-03-22', '2026-04-07', 'Interno', 'No', 'EM'),
    (7,  'SERV-2026-005', 'C001-010-CC', 'Calibración de medidor de flujo másico',            '720', 'C001',  'Calibración', 31000.00, 1, 31000.00, 1, '2026-05-15', '2026-05-02', '2026-05-14', 'Externo', 'No', 'EM'),
    (9,  'SERV-2026-006', 'E001-002-CC', 'Calibración de patrón de tensión DC 10 V',          '410', 'E001',  'Calibración', 19800.00, 1, 19800.00, 1, '2026-06-22', '2026-06-10', '2026-06-21', 'Externo', 'Si', 'EM'),
    (11, 'SERV-2026-007', 'M002-005-CC', 'Calibración de termómetro de resistencia de platino','510','M002',  'Calibración', 15400.00, 1, 15400.00, 1, '2026-07-19', '2026-07-03', '2026-07-18', 'Externo', 'No', 'EM'),
    (13, 'SERV-2026-008', 'Q003-008-CC', 'Certificación de material de referencia de gases',  '810', 'Q003',  'MRC',         14200.00, 2, 28400.00, 1, '2026-08-11', '2026-08-01', '2026-08-10', 'Externo', 'No', 'EM'),
    (14, 'SERV-2026-009', 'A001-001-CC', 'Medición de nivel de presión sonora',               '610', 'A001',  'Calibración', 11000.00, 1, 11000.00, 1, '2026-09-05', '2026-08-25', '2026-09-04', 'Interno', 'No', 'EM'),
    -- Registro cancelado (debe ser excluido automáticamente por EstadoCert <> 'CA')
    (15, 'SERV-2026-010', 'F007-114-CC', 'Calibración cancelada de prueba',                   '730', 'F007',  'Calibración', 99999.00, 1, 99999.00, 1, '2026-09-10', '2026-09-01', '2026-09-09', 'Externo', 'No', 'CA'),
    -- 2025 (Para comparativas y traslape temporal)
    (3,  'SERV-2025-001', 'F007-114-CC', 'Calibración de pesas patrón clase E1',              '730', 'F007',  'Calibración', 17500.00, 1, 17500.00, 1, '2025-02-14', '2025-02-01', '2025-02-13', 'Externo', 'No', 'EM'),
    (6,  'SERV-2025-002', 'D014A-001-CC','Calibración de bloques patrón grado 0',             '740', 'D014A', 'Calibración', 23000.00, 1, 23000.00, 1, '2025-05-20', '2025-05-05', '2025-05-19', 'Externo', 'Si', 'EM'),
    (8,  'SERV-2025-003', 'C001-010-CC', 'Calibración de medidor de flujo másico',            '720', 'C001',  'Calibración', 29500.00, 1, 29500.00, 1, '2025-08-18', '2025-08-03', '2025-08-17', 'Externo', 'No', 'EM'),
    (10, 'SERV-2025-004', 'E001-002-CC', 'Calibración de patrón de tensión DC 10 V',          '410', 'E001',  'Calibración',  1050.00, 1,  1050.00, 2, '2025-10-12', '2025-10-01', '2025-10-11', 'Externo', 'No', 'EM'),
    (12, 'SERV-2025-005', 'M002-005-CC', 'Calibración de termómetro de resistencia de platino','510','M002',  'Calibración', 14800.00, 1, 14800.00, 1, '2025-11-25', '2025-11-10', '2025-11-24', 'Interno', 'No', 'EM');
END
GO
