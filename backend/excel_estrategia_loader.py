"""
excel_estrategia_loader.py
Parseo, validación, importación idempotente hacia [SCS_NP].[Estrategia]
y exportación bidireccional del libro Excel de Cartera FIVE, LT, Proyectos y Convenios.
"""
import os
import re
import io
import datetime
import openpyxl


_V2_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), '..', 'Lista de sistemas FIVE _Líneas de T_ Proyectos_Convenios 2026-v2.xlsx')
)
_V1_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), '..', 'Lista de sistemas FIVE _Líneas de T_ Proyectos_Convenios 2026.xlsx')
)
DEFAULT_EXCEL_PATH = _V2_PATH if os.path.exists(_V2_PATH) else _V1_PATH


def _clean_str(val):
    if val is None:
        return ''
    return str(val).strip()


def _parse_int(val):
    if val is None or str(val).strip() == '':
        return None
    try:
        return int(float(str(val).strip()))
    except (ValueError, TypeError):
        return None


def _parse_float(val):
    if val is None or str(val).strip() == '':
        return 0.0
    try:
        return float(str(val).strip())
    except (ValueError, TypeError):
        return 0.0


def _parse_date(val, warnings=None, context=''):
    if val is None or str(val).strip() == '':
        return None
    if isinstance(val, datetime.datetime):
        return val.date()
    if isinstance(val, datetime.date):
        return val
    s = str(val).strip()
    # Excel serial number
    try:
        num = float(s)
        if 20000 < num < 70000:
            return (datetime.datetime(1899, 12, 30) + datetime.timedelta(days=num)).date()
    except (ValueError, TypeError):
        pass
    # String date dd/mm/yyyy or yyyy-mm-dd
    for fmt in ('%d/%m/%Y', '%Y-%m-%d', '%d-%m-%Y'):
        try:
            dt = datetime.datetime.strptime(s, fmt).date()
            if dt.year < 1990 or dt.year > 2100:
                if warnings is not None:
                    warnings.append(f"Fecha fuera de rango ({s}) en {context}; se omitió.")
                return None
            return dt
        except ValueError:
            continue
    if warnings is not None:
        warnings.append(f"Formato de fecha inválido ('{s}') en {context}; se omitió.")
    return None


def _infer_convenio_tipo(folio):
    f = folio.upper()
    if 'CGC' in f:
        return 'CGC'
    if 'CEC' in f:
        return 'CEC'
    if 'CM' in f:
        return 'CM'
    return 'EXTERNO'


def parse_estrategia_excel(file_source=DEFAULT_EXCEL_PATH):
    """
    Lee el archivo Excel (ruta o stream BytesIO) y retorna un diccionario estructurado
    con catálogos, relaciones y advertencias de calidad de datos.
    """
    wb = openpyxl.load_workbook(file_source, data_only=True)
    warnings = []

    # 1. Cartera de Inversión (v2: 'Cart Inv de Equipo y SR' | v1: 'Cartera de Inversión _ Equipos')
    cartera = []
    nombre_to_cons = {}
    cartera_sheet = 'Cart Inv de Equipo y SR' if 'Cart Inv de Equipo y SR' in wb.sheetnames else (
        'Cartera de Inversión _ Equipos' if 'Cartera de Inversión _ Equipos' in wb.sheetnames else None
    )
    codigo_cartera = '2610K2H0001'
    if cartera_sheet:
        ws = wb[cartera_sheet]
        header_val = _clean_str(ws.cell(1, 1).value)
        m_cod = re.search(r'([0-9A-Za-z]{8,})', header_val)
        if m_cod:
            codigo_cartera = m_cod.group(1)
        seen_cons = set()
        for r in range(3, ws.max_row + 1):
            cons = _parse_int(ws.cell(r, 1).value)
            nombre = _clean_str(ws.cell(r, 2).value)
            texto_sr = _clean_str(ws.cell(r, 3).value)
            if cons is not None and nombre:
                orig_cons = cons
                while cons in seen_cons:
                    cons += 1
                if cons != orig_cons:
                    warnings.append(
                        f"Consecutivo duplicado {orig_cons} en Cartera ('{nombre[:45]}...'): corregido automáticamente a {cons}."
                    )
                seen_cons.add(cons)
                nombre_to_cons[nombre.lower()] = cons
                cartera.append({
                    'codigo_cartera': codigo_cartera,
                    'consecutivo': cons,
                    'nombre_sistema': nombre,
                    'texto_sr': texto_sr
                })

    # 1b. Desglose de Componentes ('Cart Inv Equipo desglosada')
    componentes = []
    if 'Cart Inv Equipo desglosada' in wb.sheetnames:
        ws = wb['Cart Inv Equipo desglosada']
        curr_cons = None
        curr_nombre = ''
        for r in range(3, ws.max_row + 1):
            row_cons = _parse_int(ws.cell(r, 1).value)
            row_nombre = _clean_str(ws.cell(r, 2).value)
            cant = _parse_int(ws.cell(r, 3).value) or 1
            comp = _clean_str(ws.cell(r, 4).value)
            if row_nombre:
                curr_nombre = row_nombre
            if row_cons is not None:
                # Si el nombre ya fue reasignado (ej. duplicado 31 -> 32), usar el consecutivo corregido
                curr_cons = nombre_to_cons.get(curr_nombre.lower(), row_cons)
            elif curr_nombre:
                curr_cons = nombre_to_cons.get(curr_nombre.lower(), curr_cons)
            if curr_cons is not None and comp:
                componentes.append({
                    'codigo_cartera': codigo_cartera,
                    'consecutivo': curr_cons,
                    'cantidad': cant,
                    'descripcion': comp
                })

    # 2. Líneas de trabajo (LT)
    lineas_trabajo = []
    if 'Líneas de trabajo (LT)' in wb.sheetnames:
        ws = wb['Líneas de trabajo (LT)']
        for r in range(3, ws.max_row + 1):
            cons = _parse_int(ws.cell(r, 1).value)
            nombre = _clean_str(ws.cell(r, 2).value)
            if cons is not None and nombre:
                lineas_trabajo.append({'consecutivo': cons, 'nombre': nombre})

    # 3. Lista de proyectos (P)
    proyectos = []
    if 'Lista de proyectos (P)' in wb.sheetnames:
        ws = wb['Lista de proyectos (P)']
        for r in range(3, ws.max_row + 1):
            cons = _parse_int(ws.cell(r, 1).value)
            nombre = _clean_str(ws.cell(r, 2).value)
            if cons is not None and nombre:
                proyectos.append({'consecutivo': cons, 'nombre': nombre})

    # 4. Relación LT y P
    rel_lt_p = []
    if 'Relación LT y P' in wb.sheetnames:
        ws = wb['Relación LT y P']
        curr_lt = None
        for r in range(2, ws.max_row + 1):
            lt_cons = _parse_int(ws.cell(r, 1).value)
            p_cons = _parse_int(ws.cell(r, 3).value)
            if lt_cons is not None:
                curr_lt = lt_cons
            if curr_lt is not None and p_cons is not None:
                rel_lt_p.append({'lt_consecutivo': curr_lt, 'proyecto_consecutivo': p_cons})

    # 5. Convenios vigentes 2026
    convenios = []
    if 'Convenios vigentes 2026' in wb.sheetnames:
        ws = wb['Convenios vigentes 2026']
        for r in range(3, ws.max_row + 1):
            cons = _parse_int(ws.cell(r, 1).value)
            folio = _clean_str(ws.cell(r, 2).value)
            inst = _clean_str(ws.cell(r, 3).value)
            if not folio:
                continue
            if cons is None:
                warnings.append(f"Convenio vigente '{folio}' ({inst}) sin número consecutivo.")
            ini = _parse_date(ws.cell(r, 4).value, warnings, f"Convenio {folio} inicio")
            fin = _parse_date(ws.cell(r, 5).value, warnings, f"Convenio {folio} fin")
            convenios.append({
                'consecutivo': cons,
                'folio': folio,
                'tipo': _infer_convenio_tipo(folio),
                'institucion': inst,
                'estatus': 'VIGENTE',
                'fecha_inicio': ini,
                'fecha_fin': fin
            })

    # 6. Convenios en proceso
    if 'Convenios en proceso' in wb.sheetnames:
        ws = wb['Convenios en proceso']
        for r in range(3, ws.max_row + 1):
            cons = _parse_int(ws.cell(r, 1).value)
            folio = _clean_str(ws.cell(r, 2).value)
            inst = _clean_str(ws.cell(r, 3).value)
            if not folio:
                continue
            convenios.append({
                'consecutivo': cons,
                'folio': folio,
                'tipo': _infer_convenio_tipo(folio),
                'institucion': inst,
                'estatus': 'EN_PROCESO',
                'fecha_inicio': None,
                'fecha_fin': None
            })

    return {
        'cartera': cartera,
        'componentes': componentes,
        'lineas_trabajo': lineas_trabajo,
        'proyectos': proyectos,
        'rel_lt_p': rel_lt_p,
        'convenios': convenios,
        'warnings': warnings
    }


def sync_estrategia_to_sql(conn, parsed_data, schema='Estrategia'):
    """
    Sincroniza de forma idempotente (MERGE / Upsert) los catálogos desde Excel
    hacia [Estrategia] sin borrar relaciones manuales existentes.
    """
    cursor = conn.cursor()

    # 1. Líneas de Trabajo
    for lt in parsed_data['lineas_trabajo']:
        cursor.execute(f"""
            MERGE [{schema}].[tcLineasTrabajo] AS tgt
            USING (SELECT ? AS Consecutivo, ? AS Nombre) AS src
            ON tgt.Consecutivo = src.Consecutivo
            WHEN MATCHED THEN UPDATE SET Nombre = src.Nombre, Activo = 1
            WHEN NOT MATCHED THEN INSERT (Consecutivo, Nombre, Activo) VALUES (src.Consecutivo, src.Nombre, 1);
        """, (lt['consecutivo'], lt['nombre']))

    # 2. Proyectos
    for p in parsed_data['proyectos']:
        cursor.execute(f"""
            MERGE [{schema}].[tcProyectos] AS tgt
            USING (SELECT ? AS Consecutivo, ? AS Nombre) AS src
            ON tgt.Consecutivo = src.Consecutivo
            WHEN MATCHED THEN UPDATE SET Nombre = src.Nombre, Activo = 1
            WHEN NOT MATCHED THEN INSERT (Consecutivo, Nombre, Activo) VALUES (src.Consecutivo, src.Nombre, 1);
        """, (p['consecutivo'], p['nombre']))

    # Mapear Consecutivo -> IdLT / IdProyecto
    cursor.execute(f"SELECT Consecutivo, IdLT FROM [{schema}].[tcLineasTrabajo]")
    lt_map = {int(r[0]): int(r[1]) for r in cursor.fetchall()}

    cursor.execute(f"SELECT Consecutivo, IdProyecto FROM [{schema}].[tcProyectos]")
    p_map = {int(r[0]): int(r[1]) for r in cursor.fetchall()}

    # 3. Relación LT y P
    for rel in parsed_data['rel_lt_p']:
        id_lt = lt_map.get(rel['lt_consecutivo'])
        id_p = p_map.get(rel['proyecto_consecutivo'])
        if id_lt and id_p:
            cursor.execute(f"""
                IF NOT EXISTS (SELECT 1 FROM [{schema}].[trLineaProyecto] WHERE IdLT = ? AND IdProyecto = ?)
                    INSERT INTO [{schema}].[trLineaProyecto] (IdLT, IdProyecto) VALUES (?, ?);
            """, (id_lt, id_p, id_lt, id_p))

    # 4. Cartera de Inversión (respeta TipoAccionSM si ya fue clasificado manualmente)
    for eq in parsed_data['cartera']:
        cursor.execute(f"""
            MERGE [{schema}].[tcCarteraInversionEquipos] AS tgt
            USING (SELECT ? AS CodigoCartera, ? AS Consecutivo, ? AS NombreSistema, ? AS TextoSR) AS src
            ON tgt.CodigoCartera = src.CodigoCartera AND tgt.Consecutivo = src.Consecutivo
            WHEN MATCHED THEN UPDATE SET NombreSistema = src.NombreSistema, TextoSR_Excel = src.TextoSR, Activo = 1
            WHEN NOT MATCHED THEN INSERT (CodigoCartera, Consecutivo, NombreSistema, TextoSR_Excel, TipoAccionSM)
                VALUES (src.CodigoCartera, src.Consecutivo, src.NombreSistema, src.TextoSR, 'SIN_CLASIFICAR');
        """, (eq['codigo_cartera'], eq['consecutivo'], eq['nombre_sistema'], eq.get('texto_sr', '')))

    # 4b. Componentes desglosados de Cartera
    componentes = parsed_data.get('componentes') or []
    if componentes:
        cursor.execute(f"SELECT CodigoCartera, Consecutivo, IdEquipoCartera FROM [{schema}].[tcCarteraInversionEquipos]")
        cartera_id_map = {(str(r[0]), int(r[1])): int(r[2]) for r in cursor.fetchall()}
        touched_ids = set()
        for comp in componentes:
            eid = cartera_id_map.get((comp['codigo_cartera'], comp['consecutivo']))
            if eid:
                if eid not in touched_ids:
                    cursor.execute(f"DELETE FROM [{schema}].[tcCarteraComponentes] WHERE IdEquipoCartera = ?", (eid,))
                    touched_ids.add(eid)
                cursor.execute(f"""
                    INSERT INTO [{schema}].[tcCarteraComponentes] (IdEquipoCartera, Cantidad, DescripcionComponente)
                    VALUES (?, ?, ?)
                """, (eid, comp['cantidad'], comp['descripcion']))

    # 5. Convenios
    for cv in parsed_data['convenios']:
        cursor.execute(f"""
            MERGE [{schema}].[tcConvenios] AS tgt
            USING (SELECT ? AS Folio, ? AS Estatus) AS src
            ON tgt.Folio = src.Folio AND tgt.Estatus = src.Estatus
            WHEN MATCHED THEN UPDATE SET
                Consecutivo = ?, Tipo = ?, Institucion = ?, FechaInicio = ?, FechaFin = ?
            WHEN NOT MATCHED THEN INSERT (Consecutivo, Folio, Tipo, Institucion, Estatus, FechaInicio, FechaFin)
                VALUES (?, ?, ?, ?, ?, ?, ?);
        """, (
            cv['folio'], cv['estatus'],
            cv['consecutivo'], cv['tipo'], cv['institucion'], cv['fecha_inicio'], cv['fecha_fin'],
            cv['consecutivo'], cv['folio'], cv['tipo'], cv['institucion'], cv['estatus'], cv['fecha_inicio'], cv['fecha_fin']
        ))

    conn.commit()
    return {
        'lineas_trabajo': len(parsed_data['lineas_trabajo']),
        'proyectos': len(parsed_data['proyectos']),
        'relaciones_lt_p': len(parsed_data['rel_lt_p']),
        'cartera_equipos': len(parsed_data['cartera']),
        'cartera_componentes': len(parsed_data.get('componentes') or []),
        'convenios': len(parsed_data['convenios']),
        'warnings': parsed_data['warnings']
    }


def export_estrategia_to_excel(conn, schema='Estrategia', scs_schema='SCSAdmin', scs_admin_enabled=True, sm_lookup=None, pn_lookup=None):
    """
    Genera un archivo Excel (.xlsx) en memoria (BytesIO) con los catálogos y
    relaciones actuales desde [Estrategia] (y [SCSAdmin] o respaldo local).
    """
    sm_lookup = sm_lookup or {}
    pn_lookup = pn_lookup or {}
    wb = openpyxl.Workbook()
    cursor = conn.cursor()

    # Hoja 1: Proyectos y Relaciones SM/PN
    ws1 = wb.active
    ws1.title = 'Relaciones Proyecto-SM-PN'
    ws1.append(['Cons. LT', 'Línea de Trabajo', 'Cons. P', 'Proyecto', 'Requiere SM/PN', 'SM Vinculado (Clave)', 'SM Vinculado (Nombre)', 'Acción SM', 'PN Vinculado (Clave)', 'PN Vinculado (Nombre)', 'Tipo Vínculo PN'])
    if scs_admin_enabled:
        cursor.execute(f"""
            SELECT
                lt.Consecutivo, lt.Nombre, p.Consecutivo, p.Nombre, p.RequiereSMPN,
                sm.Clave, sm.Descripcion, COALESCE(ps.TipoAccionSM, ec.TipoAccionSM, ''),
                pat.Clave, pat.Nombre, ISNULL(pp.TipoVinculo, '')
            FROM [{schema}].[tcProyectos] p
            LEFT JOIN [{schema}].[trLineaProyecto] lp ON p.IdProyecto = lp.IdProyecto
            LEFT JOIN [{schema}].[tcLineasTrabajo] lt ON lp.IdLT = lt.IdLT
            LEFT JOIN [{schema}].[trProyectoSistema] ps ON p.IdProyecto = ps.IdProyecto
            LEFT JOIN [{scs_schema}].[tdSistemasReferencia] sm ON ps.IdtdSistemasReferencia = sm.IdtdSistemasReferencia
            LEFT JOIN [{schema}].[tcCarteraInversionEquipos] ec ON ps.IdEquipoCartera = ec.IdEquipoCartera
            LEFT JOIN [{schema}].[trProyectoPatron] pp ON p.IdProyecto = pp.IdProyecto
            LEFT JOIN [{scs_schema}].[tcPatrones] pat ON pp.IdPatron = pat.IdPatron
            WHERE p.Activo = 1
            ORDER BY lt.Consecutivo, p.Consecutivo
        """)
        for row in cursor.fetchall():
            ws1.append([r if r is not None else '' for r in row])
    else:
        cursor.execute(f"""
            SELECT
                lt.Consecutivo, lt.Nombre, p.Consecutivo, p.Nombre, p.RequiereSMPN,
                ps.IdtdSistemasReferencia,
                ISNULL(ec.NombreSistema, ''),
                COALESCE(ps.TipoAccionSM, ec.TipoAccionSM, ''),
                pp.IdPatron,
                ISNULL(pp.TipoVinculo, '')
            FROM [{schema}].[tcProyectos] p
            LEFT JOIN [{schema}].[trLineaProyecto] lp ON p.IdProyecto = lp.IdProyecto
            LEFT JOIN [{schema}].[tcLineasTrabajo] lt ON lp.IdLT = lt.IdLT
            LEFT JOIN [{schema}].[trProyectoSistema] ps ON p.IdProyecto = ps.IdProyecto
            LEFT JOIN [{schema}].[tcCarteraInversionEquipos] ec ON ps.IdEquipoCartera = ec.IdEquipoCartera
            LEFT JOIN [{schema}].[trProyectoPatron] pp ON p.IdProyecto = pp.IdProyecto
            WHERE p.Activo = 1
            ORDER BY lt.Consecutivo, p.Consecutivo
        """)
        for r in cursor.fetchall():
            sm_m = sm_lookup.get(int(r[5])) if r[5] is not None else None
            pn_m = pn_lookup.get(int(r[8])) if r[8] is not None else None
            ws1.append([
                r[0] or '', r[1] or '', r[2] or '', r[3] or '', r[4] if r[4] is not None else '',
                (sm_m['clave'] if sm_m else (f'SM-{r[5]}' if r[5] is not None else '')),
                (sm_m['descripcion'] if sm_m else (r[6] or '')),
                r[7] or '',
                (pn_m['clave'] if pn_m else (f'PN-{r[8]}' if r[8] is not None else '')),
                (pn_m['nombre'] if pn_m else ''),
                r[9] or ''
            ])

    # Hoja 2: Cartera de Inversión y Clasificación SM
    ws2 = wb.create_sheet('Cartera Inversión SM')
    ws2.append(['Cartera', 'Cons.', 'Sistema Cartera', 'Tipo Acción SM', 'SM Actual (Clave)', 'SM Actual (Nombre)', 'Observaciones'])
    if scs_admin_enabled:
        cursor.execute(f"""
            SELECT CodigoCartera, Consecutivo, NombreSistema, TipoAccionSM, ISNULL(SistemaActualClave, ''), ISNULL(SistemaActualNombre, ''), ISNULL(Observaciones, '')
            FROM [{schema}].[vCarteraSistemaDetalle]
            ORDER BY Consecutivo
        """)
        for row in cursor.fetchall():
            ws2.append([r if r is not None else '' for r in row])
    else:
        cursor.execute(f"""
            SELECT ec.CodigoCartera, ec.Consecutivo, ec.NombreSistema, ec.TipoAccionSM,
                   cs.IdtdSistemasReferencia, ISNULL(ec.Observaciones, '')
            FROM [{schema}].[tcCarteraInversionEquipos] ec
            LEFT JOIN [{schema}].[trCarteraSistema] cs ON ec.IdEquipoCartera = cs.IdEquipoCartera
            WHERE ec.Activo = 1
            ORDER BY ec.Consecutivo
        """)
        for r in cursor.fetchall():
            sm_m = sm_lookup.get(int(r[4])) if r[4] is not None else None
            ws2.append([
                r[0] or '', r[1] or '', r[2] or '', r[3] or '',
                (sm_m['clave'] if sm_m else (f'SM-{r[4]}' if r[4] is not None else '')),
                (sm_m['descripcion'] if sm_m else ''),
                r[5] or ''
            ])

    # Hoja 3: Convenios
    ws3 = wb.create_sheet('Convenios')
    ws3.append(['Cons.', 'Folio', 'Tipo', 'Institución', 'Estatus', 'Inicio', 'Fin'])
    cursor.execute(f"""
        SELECT Consecutivo, Folio, Tipo, Institucion, Estatus, FechaInicio, FechaFin
        FROM [{schema}].[tcConvenios]
        ORDER BY Estatus, Consecutivo
    """)
    for row in cursor.fetchall():
        ws3.append([str(r) if isinstance(r, (datetime.date, datetime.datetime)) else (r if r is not None else '') for r in row])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf
