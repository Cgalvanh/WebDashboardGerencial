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

-- ==============================================================================
-- 4. SALUD DE INFRAESTRUCTURA: CATÁLOGO DE ESTATUS, EQUIPOS E IMPACTO EN CIS
-- ==============================================================================

IF OBJECT_ID('[Estrategia].[tcEstatusOperativo]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[tcEstatusOperativo] (
        [IdEstatus] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [Codigo] NVARCHAR(30) NOT NULL,
        [Nombre] NVARCHAR(80) NOT NULL,
        [ColorHex] NVARCHAR(20) NOT NULL DEFAULT '#64748b',
        [EsProblema] BIT NOT NULL DEFAULT 0,
        [Orden] INT NOT NULL DEFAULT 1,
        [Activo] BIT NOT NULL DEFAULT 1,
        CONSTRAINT UQ_Estrategia_Estatus_Codigo UNIQUE ([Codigo])
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM [Estrategia].[tcEstatusOperativo])
BEGIN
    INSERT INTO [Estrategia].[tcEstatusOperativo] ([Codigo], [Nombre], [ColorHex], [EsProblema], [Orden], [Activo]) VALUES
    ('COMPLETO', 'Completo / Operativo',      '#16a34a', 0, 1, 1),
    ('PARCIAL',  'Parcial / Con limitaciones', '#d97706', 1, 2, 1),
    ('DANADO',   'Dañado / Fuera de servicio', '#dc2626', 1, 3, 1);
END
GO

IF OBJECT_ID('[Estrategia].[tcEquipos]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[tcEquipos] (
        [IdEquipo] INT NOT NULL PRIMARY KEY,
        [NoInventario] NVARCHAR(80) NULL,
        [Descripcion] NVARCHAR(500) NOT NULL,
        [Marca] NVARCHAR(150) NULL,
        [Modelo] NVARCHAR(150) NULL,
        [NumeroSerie] NVARCHAR(150) NULL,
        [IdResguardoPersona] INT NULL,
        [NombreResguardo] NVARCHAR(200) NULL,
        [IdEstatus] INT NOT NULL,
        [Observaciones] NVARCHAR(MAX) NULL,
        [Activo] BIT NOT NULL DEFAULT 1,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_Equipos_Estatus FOREIGN KEY ([IdEstatus]) REFERENCES [Estrategia].[tcEstatusOperativo]([IdEstatus])
    );
    CREATE INDEX IX_Estrategia_Equipos_NoInv ON [Estrategia].[tcEquipos]([NoInventario]);
    CREATE INDEX IX_Estrategia_Equipos_Serie ON [Estrategia].[tcEquipos]([NumeroSerie]);
    CREATE INDEX IX_Estrategia_Equipos_Marca ON [Estrategia].[tcEquipos]([Marca]);
    CREATE INDEX IX_Estrategia_Equipos_Estatus ON [Estrategia].[tcEquipos]([IdEstatus]);
    CREATE INDEX IX_Estrategia_Equipos_Resguardo ON [Estrategia].[tcEquipos]([IdResguardoPersona]);
END
GO

IF COL_LENGTH('[Estrategia].[tcEquipos]', 'NoInventario') IS NULL
BEGIN
    ALTER TABLE [Estrategia].[tcEquipos] ADD [NoInventario] NVARCHAR(80) NULL;
    CREATE INDEX IX_Estrategia_Equipos_NoInv ON [Estrategia].[tcEquipos]([NoInventario]);
END
GO

-- Datos de ejemplo iniciales para equipos (mientras llega el catálogo real)
IF NOT EXISTS (SELECT 1 FROM [Estrategia].[tcEquipos])
BEGIN
    DECLARE @IdComp INT = (SELECT TOP 1 IdEstatus FROM [Estrategia].[tcEstatusOperativo] WHERE Codigo = 'COMPLETO');
    DECLARE @IdParc INT = (SELECT TOP 1 IdEstatus FROM [Estrategia].[tcEstatusOperativo] WHERE Codigo = 'PARCIAL');
    DECLARE @IdDano INT = (SELECT TOP 1 IdEstatus FROM [Estrategia].[tcEstatusOperativo] WHERE Codigo = 'DANADO');

    INSERT INTO [Estrategia].[tcEquipos] ([IdEquipo], [Descripcion], [Marca], [Modelo], [NumeroSerie], [IdResguardoPersona], [NombreResguardo], [IdEstatus], [Observaciones]) VALUES
    (1001, 'Multímetro de referencia de 8.5 dígitos',                    'Fluke',          '8588A',     'FLK-8588-001', 101, 'Ing. Laura Méndez',   @IdComp, 'Operando dentro de especificaciones en laboratorio eléctrico.'),
    (1002, 'Fuente de tensión continua de alta estabilidad',             'Fluke',          '5730A',     'FLK-5730-014', 101, 'Ing. Laura Méndez',   @IdParc, 'Salida de 1000 V con deriva térmica; operando hasta 220 V.'),
    (1003, 'Puente termométrico de resistencia AC',                      'ASL',            'F900',      'ASL-F900-022', 102, 'Dr. Carlos Ruiz',     @IdComp, 'Calibración vigente.'),
    (1004, 'Baño de calibración de temperatura (-40 °C a 150 °C)',      'Fluke',          '7341',      'FLK-7341-009', 102, 'Dr. Carlos Ruiz',     @IdDano, 'Falla en compresor de refrigeración; requiere refacción.'),
    (1005, 'Comparador de masa automático 1 kg (resolución 0.1 µg)',     'Mettler Toledo', 'M_one',     'MT-M1-003',    103, 'M.C. Ana Torres',     @IdComp, 'En operación continua.'),
    (1006, 'Juego de pesas patrón clase E1 (1 mg - 500 g)',              'Sartorius',      'YCW-E1',    'SRT-E1-041',   103, 'M.C. Ana Torres',     @IdComp, 'Sin observaciones.'),
    (1007, 'Interferómetro láser de desplazamiento',                     'Keysight',       '5530',      'KEY-5530-018', 104, 'Ing. Jorge Vega',     @IdParc, 'Canal 2 con atenuación óptica; usable en eje único.'),
    (1008, 'Máquina medidora por coordenadas (CMM)',                     'Zeiss',          'PRISMO',    'ZSS-PRS-007',  104, 'Ing. Jorge Vega',     @IdComp, 'Verificación periódica al día.'),
    (1009, 'Cromatógrafo de líquidos acoplado a masas (LC-MS/MS)',       'Agilent',        '6495C',     'AGL-6495-112', 105, 'Dra. Sofía León',     @IdParc, 'Fuente ESI requiere limpieza; opera en modo APCI.'),
    (1010, 'Espectrómetro de emisión óptica ICP-OES',                    'PerkinElmer',    'Avio 550',  'PKI-550-031',  105, 'Dra. Sofía León',     @IdDano, 'Antorcha y generador RF fuera de servicio; en espera de dictamen.'),
    (1011, 'Analizador de redes vectoriales (VNA) 40 GHz',               'Rohde & Schwarz','ZNB40',     'RS-ZNB-019',   106, 'Ing. Luis Pardo',     @IdComp, 'Operación completa.'),
    (1012, 'Patrón de frecuencia atómico de Cesio',                      'Microchip',      '5071A',     'MCH-5071-002', 106, 'Ing. Luis Pardo',     @IdComp, 'Enlazado a escala UTC(CNM).'),
    (1013, 'Balanza gravimétrica de flujo de líquidos 500 kg',           'Sartorius',      'Signum-3',  'SRT-SG3-055',  107, 'Ing. Marco Silva',    @IdParc, 'Válvula neumática de desvío lenta; incrementa tiempo de corrida.'),
    (1014, 'Medidor maestro de flujo tipo Coriolis',                     'Emerson',        'CMF050',    'EMR-CMF-087',  107, 'Ing. Marco Silva',    @IdComp, 'Sin observaciones.'),
    (1015, 'Cámara anecoica y sistema de calibración acústica',          'Brüel & Kjær',   '3630',      'BK-3630-004',  108, 'M.I. Elena Cruz',     @IdComp, 'Operación completa.'),
    (1016, 'Acelerómetro patrón primario por interferometría',             'Polytec',        'OFV-5000',  'PLY-5000-011', 108, 'M.I. Elena Cruz',     @IdDano, 'Falla en controlador láser; servicio con equipo secundario.'),
    (1017, 'Espectrorradiómetro de alta resolución UV-Vis-NIR',          'Bentham',        'DTMc300',   'BNT-300-006',  109, 'Dr. Iván Mora',       @IdComp, 'Operativo.'),
    (1018, 'Fuente de corriente continua de 150 A',                      'Measurements Int','6150A',    'MI-6150-021',  101, 'Ing. Laura Méndez',   @IdComp, 'Operativo.'),
    (1019, 'Cámara de humedad relativa de dos presiones',                'Thunder Sci.',   '2500',      'TS-2500-015',  102, 'Dr. Carlos Ruiz',     @IdParc, 'Sensor secundario desfasado; requiere ajuste de punto de rocío.'),
    (1020, 'Sistema de titulación coulométrica Karl Fischer',            'Metrohm',        '852',       'MTH-852-044',  105, 'Dra. Sofía León',     @IdComp, 'Operación completa.');
END
GO

IF OBJECT_ID('[Estrategia].[trEstadoSistema]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trEstadoSistema] (
        [IdtdSistemasReferencia] INT NOT NULL PRIMARY KEY,
        [IdEstatus] INT NOT NULL,
        [Observaciones] NVARCHAR(MAX) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_EstSis_Estatus FOREIGN KEY ([IdEstatus]) REFERENCES [Estrategia].[tcEstatusOperativo]([IdEstatus])
    );
END
GO

IF OBJECT_ID('[Estrategia].[trEstadoPatron]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trEstadoPatron] (
        [IdPatron] INT NOT NULL PRIMARY KEY,
        [IdEstatus] INT NOT NULL,
        [Observaciones] NVARCHAR(MAX) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_EstPat_Estatus FOREIGN KEY ([IdEstatus]) REFERENCES [Estrategia].[tcEstatusOperativo]([IdEstatus])
    );
END
GO

IF OBJECT_ID('[Estrategia].[trSistemaEquipo]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trSistemaEquipo] (
        [IdRelacion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [IdtdSistemasReferencia] INT NOT NULL,
        [IdEquipo] INT NOT NULL,
        [EsCritico] BIT NOT NULL DEFAULT 1,
        [Observaciones] NVARCHAR(500) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_SE_Equipo FOREIGN KEY ([IdEquipo]) REFERENCES [Estrategia].[tcEquipos]([IdEquipo]) ON DELETE CASCADE,
        CONSTRAINT UQ_Estrategia_SE_Unico UNIQUE ([IdtdSistemasReferencia], [IdEquipo])
    );
    CREATE INDEX IX_Estrategia_SE_SM ON [Estrategia].[trSistemaEquipo]([IdtdSistemasReferencia]);
END
GO

IF OBJECT_ID('[Estrategia].[trPatronEquipo]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trPatronEquipo] (
        [IdRelacion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [IdPatron] INT NOT NULL,
        [IdEquipo] INT NOT NULL,
        [EsCritico] BIT NOT NULL DEFAULT 1,
        [Observaciones] NVARCHAR(500) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_PE_Equipo FOREIGN KEY ([IdEquipo]) REFERENCES [Estrategia].[tcEquipos]([IdEquipo]) ON DELETE CASCADE,
        CONSTRAINT UQ_Estrategia_PE_Unico UNIQUE ([IdPatron], [IdEquipo])
    );
    CREATE INDEX IX_Estrategia_PE_PN ON [Estrategia].[trPatronEquipo]([IdPatron]);
END
GO

IF OBJECT_ID('[Estrategia].[trServicioImpactoCondicion]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trServicioImpactoCondicion] (
        [IdCondicion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [CIS] NVARCHAR(100) NOT NULL,
        [OrigenTipo] NVARCHAR(20) NOT NULL DEFAULT 'GENERAL',
        [OrigenId] INT NOT NULL DEFAULT 0,
        [EstatusServicio] NVARCHAR(30) NOT NULL DEFAULT 'CON_CONDICION',
        [PorSustitucionEquipo] BIT NOT NULL DEFAULT 0,
        [AumentoIncertidumbre] BIT NOT NULL DEFAULT 0,
        [IncrementoTiempo] BIT NOT NULL DEFAULT 0,
        [OtraCondicion] NVARCHAR(500) NULL,
        [Observaciones] NVARCHAR(MAX) NULL,
        [Usuario] NVARCHAR(100) NOT NULL DEFAULT 'sistema',
        [FechaActualizacion] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT CK_Estrategia_ServCond_Estatus CHECK ([EstatusServicio] IN ('NORMAL', 'CON_CONDICION', 'SUSPENDIDO')),
        CONSTRAINT UQ_Estrategia_ServCond_Unico UNIQUE ([CIS], [OrigenTipo], [OrigenId])
    );
    CREATE INDEX IX_Estrategia_ServCond_CIS ON [Estrategia].[trServicioImpactoCondicion]([CIS]);
END
GO

IF OBJECT_ID('[Estrategia].[trServicioEquipoCosteo]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[trServicioEquipoCosteo] (
        [IdRelacion] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [CIS] NVARCHAR(100) NOT NULL,
        [DescripcionServicio] NVARCHAR(500) NULL,
        [IdEquipo] INT NOT NULL,
        [FechaRegistro] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT FK_Estrategia_SEC_Equipo FOREIGN KEY ([IdEquipo]) REFERENCES [Estrategia].[tcEquipos]([IdEquipo]) ON DELETE CASCADE,
        CONSTRAINT UQ_Estrategia_SEC_Unico UNIQUE ([CIS], [IdEquipo])
    );
    CREATE INDEX IX_Estrategia_SEC_CIS ON [Estrategia].[trServicioEquipoCosteo]([CIS]);
END
GO

-- ==============================================================================
-- 5. SEGURIDAD MULTIUSUARIO, ROLES POR ÁREA Y BITÁCORA DE CAMBIOS
-- ==============================================================================

IF OBJECT_ID('[Estrategia].[tcUsuarios]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[tcUsuarios] (
        [IdUsuario] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [Username] NVARCHAR(80) NOT NULL,
        [NombreCompleto] NVARCHAR(200) NOT NULL,
        [PasswordHash] NVARCHAR(255) NOT NULL,
        [Rol] NVARCHAR(20) NOT NULL DEFAULT 'AREA',
        [DivisionCodigo] NVARCHAR(20) NULL,
        [Activo] BIT NOT NULL DEFAULT 1,
        [DebeCambiarPassword] BIT NOT NULL DEFAULT 0,
        [FechaRegistro] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT UQ_Estrategia_Usuarios_Username UNIQUE ([Username]),
        CONSTRAINT CK_Estrategia_Usuarios_Rol CHECK ([Rol] IN ('ADMIN', 'AREA', 'CONSULTA'))
    );
END
GO

IF OBJECT_ID('[Estrategia].[thBitacoraCambios]', 'U') IS NULL
BEGIN
    CREATE TABLE [Estrategia].[thBitacoraCambios] (
        [IdBitacora] BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [FechaHora] DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        [IdUsuario] INT NULL,
        [Username] NVARCHAR(80) NOT NULL,
        [Rol] NVARCHAR(20) NULL,
        [DivisionUsuario] NVARCHAR(20) NULL,
        [Modulo] NVARCHAR(50) NOT NULL,
        [EntidadId] NVARCHAR(120) NOT NULL,
        [Accion] NVARCHAR(30) NOT NULL,
        [DetalleAnterior] NVARCHAR(MAX) NULL,
        [DetalleNuevo] NVARCHAR(MAX) NULL
    );
    CREATE INDEX IX_Estrategia_Bitacora_Fecha ON [Estrategia].[thBitacoraCambios]([FechaHora] DESC);
    CREATE INDEX IX_Estrategia_Bitacora_User ON [Estrategia].[thBitacoraCambios]([Username]);
END
GO
