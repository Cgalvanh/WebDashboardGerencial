-- ==============================================================================
-- Script de Creación del Esquema Independiente: [SCS_NP].[Estrategia]
-- Totalmente aislado de [SCSAdmin] (no altera ni requiere REFERENCES sobre SCSAdmin)
-- Compatible con SQL Server 2019/2022 (Desarrollo y Producción)
-- ==============================================================================

USE [SCS_NP];
GO

IF SCHEMA_ID('Estrategia') IS NULL
BEGIN
    EXEC('CREATE SCHEMA [Estrategia]');
END
GO

-- ==============================================================================
-- 1. CATÁLOGOS ESTRATÉGICOS Y FINANCIEROS
-- ==============================================================================

IF OBJECT_ID('[Estrategia].[tcLineasTrabajo]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[tcLineasTrabajo] (
        [IdLT] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [Consecutivo] INT NOT NULL,
        [Nombre] NVARCHAR(500) NOT NULL,
        [Activo] BIT NOT NULL DEFAULT 1,
        [FechaRegistro] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT UQ_Estrategia_LT_Consecutivo UNIQUE ([Consecutivo])
    );
END
GO

IF OBJECT_ID('[Estrategia].[tcProyectos]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[tcProyectos] (
        [IdProyecto] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [Consecutivo] INT NOT NULL,
        [Nombre] NVARCHAR(1000) NOT NULL,
        [RequiereSMPN] BIT NOT NULL DEFAULT 1,
        [Activo] BIT NOT NULL DEFAULT 1,
        [FechaRegistro] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT UQ_Estrategia_Proyecto_Consecutivo UNIQUE ([Consecutivo])
    );
END
GO

IF OBJECT_ID('[Estrategia].[trLineaProyecto]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trLineaProyecto] (
        [IdLT] INT NOT NULL,
        [IdProyecto] INT NOT NULL,
        [FechaRegistro] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT PK_Estrategia_LineaProyecto PRIMARY KEY ([IdLT], [IdProyecto]),
        CONSTRAINT FK_Estrategia_LP_LT FOREIGN KEY ([IdLT]) REFERENCES [Estrategia].[tcLineasTrabajo]([IdLT]) ON DELETE CASCADE,
        CONSTRAINT FK_Estrategia_LP_P FOREIGN KEY ([IdProyecto]) REFERENCES [Estrategia].[tcProyectos]([IdProyecto]) ON DELETE CASCADE
    );
END
GO

IF OBJECT_ID('[Estrategia].[tcCarteraInversionEquipos]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[tcCarteraInversionEquipos] (
        [IdEquipoCartera] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [CodigoCartera] NVARCHAR(50) NOT NULL DEFAULT '2610K2H0001',
        [Consecutivo] INT NOT NULL,
        [NombreSistema] NVARCHAR(600) NOT NULL,
        [TextoSR_Excel] NVARCHAR(MAX) NULL,
        [TipoAccionSM] NVARCHAR(30) NOT NULL DEFAULT 'SIN_CLASIFICAR',
        [Observaciones] NVARCHAR(500) NULL,
        [Activo] BIT NOT NULL DEFAULT 1,
        [FechaRegistro] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT CK_Estrategia_Cartera_TipoAccion CHECK ([TipoAccionSM] IN ('SIN_CLASIFICAR', 'NUEVO_SM', 'REEMPLAZO_SM', 'MEJORA_SM')),
        CONSTRAINT UQ_Estrategia_Cartera_Cons UNIQUE ([CodigoCartera], [Consecutivo])
    );
END
GO

IF COL_LENGTH('[Estrategia].[tcCarteraInversionEquipos]', 'TextoSR_Excel') IS NULL
BEGIN
    ALTER TABLE [Estrategia].[tcCarteraInversionEquipos] ADD [TextoSR_Excel] NVARCHAR(MAX) NULL;
END
GO

IF OBJECT_ID('[Estrategia].[tcCarteraComponentes]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[tcCarteraComponentes] (
        [IdComponente] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [IdEquipoCartera] INT NOT NULL,
        [Cantidad] INT NOT NULL DEFAULT 1,
        [DescripcionComponente] NVARCHAR(1000) NOT NULL,
        [FechaRegistro] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_Comp_Cartera FOREIGN KEY ([IdEquipoCartera]) REFERENCES [Estrategia].[tcCarteraInversionEquipos]([IdEquipoCartera]) ON DELETE CASCADE
    );
    CREATE INDEX IX_Estrategia_Comp_Cartera ON [Estrategia].[tcCarteraComponentes]([IdEquipoCartera]);
END
GO

IF OBJECT_ID('[Estrategia].[tcConvenios]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[tcConvenios] (
        [IdConvenio] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [Consecutivo] INT NULL,
        [Folio] NVARCHAR(120) NOT NULL,
        [Tipo] NVARCHAR(30) NOT NULL DEFAULT 'OTRO',
        [Institucion] NVARCHAR(300) NOT NULL,
        [Estatus] NVARCHAR(30) NOT NULL DEFAULT 'VIGENTE',
        [FechaInicio] DATE NULL,
        [FechaFin] DATE NULL,
        [Observaciones] NVARCHAR(500) NULL,
        [FechaRegistro] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT CK_Estrategia_Convenios_Estatus CHECK ([Estatus] IN ('VIGENTE', 'EN_PROCESO', 'CONCLUIDO', 'CANCELADO')),
        CONSTRAINT UQ_Estrategia_Convenios_Folio UNIQUE ([Folio], [Estatus])
    );
END
GO

IF OBJECT_ID('[Estrategia].[tfProyeccionInversion]', 'U') IS NOT NULL
BEGIN
    DROP TABLE [Estrategia].[tfProyeccionInversion];
END
GO

-- ==============================================================================
-- 2. TABLAS PUENTE DE RELACIONES (CARDINALIDAD 0..N E INTERACCIÓN CON SCSAdmin)
-- ==============================================================================
-- Nota: Los IDs hacia [SCSAdmin] no usan FOREIGN KEY para no requerir permisos
-- REFERENCES sobre el esquema productivo; se indexan y validan vía aplicación.

IF OBJECT_ID('[Estrategia].[trProyectoSistema]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trProyectoSistema] (
        [IdRelacion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [IdProyecto] INT NOT NULL,
        [IdtdSistemasReferencia] INT NULL,
        [IdEquipoCartera] INT NULL,
        [TipoAccionSM] NVARCHAR(30) NULL,
        [Observaciones] NVARCHAR(500) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_PS_Proyecto FOREIGN KEY ([IdProyecto]) REFERENCES [Estrategia].[tcProyectos]([IdProyecto]) ON DELETE CASCADE,
        CONSTRAINT FK_Estrategia_PS_Cartera FOREIGN KEY ([IdEquipoCartera]) REFERENCES [Estrategia].[tcCarteraInversionEquipos]([IdEquipoCartera]) ON DELETE SET NULL,
        CONSTRAINT CK_Estrategia_PS_Target CHECK ([IdtdSistemasReferencia] IS NOT NULL OR [IdEquipoCartera] IS NOT NULL)
    );
    CREATE INDEX IX_Estrategia_PS_Proyecto ON [Estrategia].[trProyectoSistema]([IdProyecto]);
    CREATE INDEX IX_Estrategia_PS_SM ON [Estrategia].[trProyectoSistema]([IdtdSistemasReferencia]);
END
GO

IF OBJECT_ID('[Estrategia].[trProyectoPatron]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trProyectoPatron] (
        [IdRelacion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [IdProyecto] INT NOT NULL,
        [IdPatron] INT NOT NULL,
        [TipoVinculo] NVARCHAR(30) NOT NULL DEFAULT 'DIRECTO',
        [Observaciones] NVARCHAR(500) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_PP_Proyecto FOREIGN KEY ([IdProyecto]) REFERENCES [Estrategia].[tcProyectos]([IdProyecto]) ON DELETE CASCADE,
        CONSTRAINT CK_Estrategia_PP_Tipo CHECK ([TipoVinculo] IN ('DIRECTO', 'PROYECTADO')),
        CONSTRAINT UQ_Estrategia_PP_Unico UNIQUE ([IdProyecto], [IdPatron])
    );
    CREATE INDEX IX_Estrategia_PP_Patron ON [Estrategia].[trProyectoPatron]([IdPatron]);
END
GO

IF OBJECT_ID('[Estrategia].[trCarteraSistema]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trCarteraSistema] (
        [IdRelacion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [IdEquipoCartera] INT NOT NULL,
        [IdtdSistemasReferencia] INT NULL,
        [TipoAccionSM] NVARCHAR(30) NOT NULL,
        [Observaciones] NVARCHAR(500) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_CS_Cartera FOREIGN KEY ([IdEquipoCartera]) REFERENCES [Estrategia].[tcCarteraInversionEquipos]([IdEquipoCartera]) ON DELETE CASCADE,
        CONSTRAINT CK_Estrategia_CS_TipoAccion CHECK ([TipoAccionSM] IN ('NUEVO_SM', 'REEMPLAZO_SM', 'MEJORA_SM'))
    );
    CREATE INDEX IX_Estrategia_CS_SM ON [Estrategia].[trCarteraSistema]([IdtdSistemasReferencia]);
END
GO

IF OBJECT_ID('[Estrategia].[trCarteraPatron]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trCarteraPatron] (
        [IdRelacion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [IdEquipoCartera] INT NOT NULL,
        [IdPatron] INT NOT NULL,
        [EstadoTrazabilidad] NVARCHAR(30) NOT NULL DEFAULT 'PROYECTADO',
        [Observaciones] NVARCHAR(500) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_CP_Cartera FOREIGN KEY ([IdEquipoCartera]) REFERENCES [Estrategia].[tcCarteraInversionEquipos]([IdEquipoCartera]) ON DELETE CASCADE,
        CONSTRAINT UQ_Estrategia_CP_Unico UNIQUE ([IdEquipoCartera], [IdPatron])
    );
END
GO

IF OBJECT_ID('[Estrategia].[trConvenioProyecto]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trConvenioProyecto] (
        [IdRelacion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [IdConvenio] INT NOT NULL,
        [IdProyecto] INT NULL,
        [IdtdSistemasReferencia] INT NULL,
        [Observaciones] NVARCHAR(500) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_ConvP_Conv FOREIGN KEY ([IdConvenio]) REFERENCES [Estrategia].[tcConvenios]([IdConvenio]) ON DELETE CASCADE,
        CONSTRAINT FK_Estrategia_ConvP_Proy FOREIGN KEY ([IdProyecto]) REFERENCES [Estrategia].[tcProyectos]([IdProyecto]) ON DELETE CASCADE
    );
END
GO

-- ==============================================================================
-- 3. VISTAS DE INTERACCIÓN [Estrategia] <-> [SCSAdmin]
-- ==============================================================================

CREATE OR ALTER VIEW [Estrategia].[vProyectoSistemaDetalle] AS
SELECT
    lp.IdLT,
    lt.Consecutivo AS LTConsecutivo,
    lt.Nombre AS LTNombre,
    p.IdProyecto,
    p.Consecutivo AS ProyectoConsecutivo,
    p.Nombre AS ProyectoNombre,
    p.RequiereSMPN,
    ps.IdRelacion,
    ps.IdtdSistemasReferencia,
    sm.Clave AS SistemaClave,
    sm.Descripcion AS SistemaNombre,
    ISNULL(sm.Direccion, sm.Area) AS SistemaDireccion,
    ps.IdEquipoCartera,
    ec.NombreSistema AS EquipoCarteraNombre,
    COALESCE(ps.TipoAccionSM, ec.TipoAccionSM) AS TipoAccionSM,
    ps.Observaciones
FROM [Estrategia].[tcProyectos] p
LEFT JOIN [Estrategia].[trLineaProyecto] lp ON p.IdProyecto = lp.IdProyecto
LEFT JOIN [Estrategia].[tcLineasTrabajo] lt ON lp.IdLT = lt.IdLT
LEFT JOIN [Estrategia].[trProyectoSistema] ps ON p.IdProyecto = ps.IdProyecto
LEFT JOIN [SCSAdmin].[tdSistemasReferencia] sm ON ps.IdtdSistemasReferencia = sm.IdtdSistemasReferencia AND sm.Activo = 1
LEFT JOIN [Estrategia].[tcCarteraInversionEquipos] ec ON ps.IdEquipoCartera = ec.IdEquipoCartera
WHERE p.Activo = 1;
GO

CREATE OR ALTER VIEW [Estrategia].[vProyectoPatronDetalle] AS
SELECT
    p.IdProyecto,
    p.Consecutivo AS ProyectoConsecutivo,
    p.Nombre AS ProyectoNombre,
    pp.IdRelacion,
    pp.IdPatron,
    pat.Clave AS PatronClave,
    pat.Nombre AS PatronNombre,
    pat.Direccion AS PatronDireccion,
    pp.TipoVinculo,
    pp.Observaciones
FROM [Estrategia].[tcProyectos] p
INNER JOIN [Estrategia].[trProyectoPatron] pp ON p.IdProyecto = pp.IdProyecto
LEFT JOIN [SCSAdmin].[tcPatrones] pat ON pp.IdPatron = pat.IdPatron AND pat.IdEstado = 1
WHERE p.Activo = 1;
GO

CREATE OR ALTER VIEW [Estrategia].[vCarteraSistemaDetalle] AS
SELECT
    ec.IdEquipoCartera,
    ec.CodigoCartera,
    ec.Consecutivo,
    ec.NombreSistema,
    ec.TipoAccionSM,
    cs.IdRelacion,
    cs.IdtdSistemasReferencia,
    sm.Clave AS SistemaActualClave,
    sm.Descripcion AS SistemaActualNombre,
    ISNULL(sm.Direccion, sm.Area) AS SistemaActualDireccion,
    cs.Observaciones
FROM [Estrategia].[tcCarteraInversionEquipos] ec
LEFT JOIN [Estrategia].[trCarteraSistema] cs ON ec.IdEquipoCartera = cs.IdEquipoCartera
LEFT JOIN [SCSAdmin].[tdSistemasReferencia] sm ON cs.IdtdSistemasReferencia = sm.IdtdSistemasReferencia AND sm.Activo = 1
WHERE ec.Activo = 1;
GO
