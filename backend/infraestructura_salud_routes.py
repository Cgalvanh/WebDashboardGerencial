"""
infraestructura_salud_routes.py
Blueprint de Flask para Salud Operativa de PN, SM y Equipos + Impacto en Servicios (CIS)
en el esquema [Estrategia].
"""
import os
import io
import hmac
import collections
from flask import Blueprint, jsonify, request
import pyodbc
import openpyxl
from auth import get_current_user, get_estatus_admin_key, user_can_edit_division, registrar_bitacora

DEFAULT_EQUIPOS_EXCEL = os.path.abspath(
    os.path.join(os.path.dirname(__file__), '..', 'Equipos costeo.xlsx')
)
DEFAULT_COSTEO_SERVICIO_EXCEL = os.path.abspath(
    os.path.join(os.path.dirname(__file__), '..', 'Equipos costeo_servicio.xlsx')
)


def parse_equipos_costeo_excel(file_source=DEFAULT_EQUIPOS_EXCEL):
    """Lee el catálogo de equipos reales desde 'Equipos costeo.xlsx' (o BytesIO)."""
    wb = openpyxl.load_workbook(file_source, data_only=True)
    ws = wb.active
    headers = [str(ws.cell(1, c).value or '').strip().lower() for c in range(1, ws.max_column + 1)]
    col_idx = {}
    for idx, h in enumerate(headers, start=1):
        if 'inventario' in h:
            col_idx['no_inventario'] = idx
        elif 'descrip' in h:
            col_idx['descripcion'] = idx
        elif 'serie' in h:
            col_idx['numero_serie'] = idx
        elif 'marca' in h:
            col_idx['marca'] = idx
        elif 'modelo' in h:
            col_idx['modelo'] = idx

    inv_col = col_idx.get('no_inventario', 1)
    desc_col = col_idx.get('descripcion', 2)
    serie_col = col_idx.get('numero_serie', 3)
    marca_col = col_idx.get('marca', 4)
    mod_col = col_idx.get('modelo', 5)

    items = []
    seen = set()
    for r in range(2, ws.max_row + 1):
        no_inv = str(ws.cell(r, inv_col).value or '').strip()
        desc = str(ws.cell(r, desc_col).value or '').strip()
        if not no_inv and not desc:
            continue
        if no_inv and no_inv in seen:
            continue
        if no_inv:
            seen.add(no_inv)
        items.append({
            'no_inventario': no_inv,
            'descripcion': desc or no_inv,
            'numero_serie': str(ws.cell(r, serie_col).value or '').strip(),
            'marca': str(ws.cell(r, marca_col).value or '').strip(),
            'modelo': str(ws.cell(r, mod_col).value or '').strip(),
        })
    return items


def parse_equipos_costeo_servicio_excel(file_source=DEFAULT_COSTEO_SERVICIO_EXCEL):
    """
    Lee 'Equipos costeo_servicio.xlsx' (CIS, Descripcion, No_Inventario, Descripcion2, NoSerie, Marca, Modelo).
    Deduplica pares (CIS, No_Inventario) y conserva metadatos de equipo por si falta alguno en tcEquipos.
    """
    wb = openpyxl.load_workbook(file_source, data_only=True)
    ws = wb.active
    seen_pairs = set()
    relaciones = []
    equipos_meta = {}
    duplicados = 0

    for r in range(2, ws.max_row + 1):
        cis = str(ws.cell(r, 1).value or '').strip()
        desc_serv = str(ws.cell(r, 2).value or '').strip()
        no_inv = str(ws.cell(r, 3).value or '').strip()
        desc_eq = str(ws.cell(r, 4).value or '').strip()
        serie = str(ws.cell(r, 5).value or '').strip()
        marca = str(ws.cell(r, 6).value or '').strip()
        modelo = str(ws.cell(r, 7).value or '').strip()
        if not cis or not no_inv:
            continue
        pair = (cis, no_inv)
        if pair in seen_pairs:
            duplicados += 1
            continue
        seen_pairs.add(pair)
        relaciones.append({
            'cis': cis,
            'descripcion_servicio': desc_serv,
            'no_inventario': no_inv
        })
        if no_inv not in equipos_meta:
            equipos_meta[no_inv] = {
                'no_inventario': no_inv,
                'descripcion': desc_eq or no_inv,
                'numero_serie': serie,
                'marca': marca,
                'modelo': modelo
            }

    return {
        'relaciones': relaciones,
        'equipos_meta': equipos_meta,
        'duplicados_omitidos': duplicados
    }


def create_salud_blueprint(dm, sql_conn):
    bp = Blueprint('salud', __name__, url_prefix='/api/salud')

    def get_est_schema():
        return sql_conn.config.get('schema_estrategia', 'Estrategia')

    def get_conn():
        return pyodbc.connect(sql_conn.get_connection_string(), timeout=10)

    _tipo_col_checked_schemas = set()

    def _ensure_tipo_elemento_column(conn, est_schema):
        """Asegura de forma idempotente la columna TipoElemento en tcEquipos."""
        if est_schema in _tipo_col_checked_schemas:
            return
        try:
            cursor = conn.cursor()
            cursor.execute(f"""
                IF COL_LENGTH('{est_schema}.tcEquipos', 'TipoElemento') IS NULL
                BEGIN
                    ALTER TABLE [{est_schema}].[tcEquipos]
                    ADD TipoElemento VARCHAR(30) NOT NULL CONSTRAINT DF_tcEquipos_TipoElemento DEFAULT 'EQUIPO';
                END
            """)
            conn.commit()
            _tipo_col_checked_schemas.add(est_schema)
        except Exception:
            # Si no hay permisos de DDL o ya existe, continuar sin interrumpir
            _tipo_col_checked_schemas.add(est_schema)

    def _sync_equipos_to_sql(conn, est_schema, items):
        """Sincroniza equipos reales por NoInventario preservando estatus/observaciones ya capturados."""
        _ensure_tipo_elemento_column(conn, est_schema)
        cursor = conn.cursor()
        cursor.execute(f"SELECT TOP 1 IdEstatus FROM [{est_schema}].[tcEstatusOperativo] WHERE EsProblema = 0 ORDER BY Orden")
        row_ok = cursor.fetchone()
        default_estatus_id = int(row_ok[0]) if row_ok else 1

        # Si solo existían registros dummy de equipos (sin NoInventario), limpiarlos antes de cargar el catálogo real
        cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[tcEquipos] WHERE NoInventario IS NOT NULL AND ISNULL(TipoElemento, 'EQUIPO') = 'EQUIPO'")
        real_count = int(cursor.fetchone()[0])
        if real_count == 0:
            cursor.execute(f"DELETE FROM [{est_schema}].[tcEquipos] WHERE NoInventario IS NULL AND ISNULL(TipoElemento, 'EQUIPO') = 'EQUIPO'")

        cursor.execute(f"SELECT ISNULL(NoInventario, ''), IdEquipo FROM [{est_schema}].[tcEquipos] WHERE ISNULL(TipoElemento, 'EQUIPO') = 'EQUIPO'")
        existing_map = {str(r[0]): int(r[1]) for r in cursor.fetchall() if r[0]}
        cursor.execute(f"SELECT ISNULL(MAX(IdEquipo), 0) FROM [{est_schema}].[tcEquipos]")
        next_id = int(cursor.fetchone()[0]) + 1

        inserted = 0
        updated = 0
        for it in items:
            no_inv = it['no_inventario']
            if no_inv and no_inv in existing_map:
                cursor.execute(f"""
                    UPDATE [{est_schema}].[tcEquipos]
                    SET Descripcion = ?, Marca = ?, Modelo = ?, NumeroSerie = ?, Activo = 1
                    WHERE IdEquipo = ?
                """, (it['descripcion'][:500], it['marca'][:150], it['modelo'][:150], it['numero_serie'][:150], existing_map[no_inv]))
                updated += 1
            else:
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[tcEquipos]
                    (IdEquipo, NoInventario, Descripcion, Marca, Modelo, NumeroSerie, IdEstatus, Activo, Usuario, TipoElemento)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'excel_import', 'EQUIPO')
                """, (next_id, no_inv[:80] if no_inv else None, it['descripcion'][:500], it['marca'][:150], it['modelo'][:150], it['numero_serie'][:150], default_estatus_id))
                if no_inv:
                    existing_map[no_inv] = next_id
                next_id += 1
                inserted += 1
        conn.commit()
        return {'total': len(items), 'insertados': inserted, 'actualizados': updated}

    def _ensure_equipos_seeded(conn, est_schema):
        """Si aún no hay equipos reales con NoInventario y existe Equipos costeo.xlsx, los carga automáticamente."""
        _ensure_tipo_elemento_column(conn, est_schema)
        cursor = conn.cursor()
        cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[tcEquipos] WHERE NoInventario IS NOT NULL AND ISNULL(TipoElemento, 'EQUIPO') = 'EQUIPO'")
        if int(cursor.fetchone()[0]) == 0 and os.path.exists(DEFAULT_EQUIPOS_EXCEL):
            items = parse_equipos_costeo_excel(DEFAULT_EQUIPOS_EXCEL)
            _sync_equipos_to_sql(conn, est_schema, items)

    def _sync_costeo_servicio_to_sql(conn, est_schema, parsed):
        """
        Sincroniza trServicioEquipoCosteo desde Equipos costeo_servicio.xlsx.
        Da de alta automáticamente cualquier equipo faltante en tcEquipos (ej. CN-OYPY4N 64180-26B-11PS).
        """
        _ensure_equipos_seeded(conn, est_schema)
        cursor = conn.cursor()
        cursor.execute(f"SELECT ISNULL(NoInventario, ''), IdEquipo FROM [{est_schema}].[tcEquipos] WHERE NoInventario IS NOT NULL AND ISNULL(TipoElemento, 'EQUIPO') = 'EQUIPO'")
        inv_to_id = {str(r[0]): int(r[1]) for r in cursor.fetchall()}

        # Dar de alta equipos faltantes en tcEquipos
        missing_invs = [inv for inv in parsed['equipos_meta'] if inv not in inv_to_id]
        altas_auto = 0
        if missing_invs:
            cursor.execute(f"SELECT TOP 1 IdEstatus FROM [{est_schema}].[tcEstatusOperativo] WHERE EsProblema = 0 ORDER BY Orden")
            row_ok = cursor.fetchone()
            default_estatus_id = int(row_ok[0]) if row_ok else 1
            cursor.execute(f"SELECT ISNULL(MAX(IdEquipo), 0) FROM [{est_schema}].[tcEquipos]")
            next_id = int(cursor.fetchone()[0]) + 1
            for inv in missing_invs:
                meta = parsed['equipos_meta'][inv]
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[tcEquipos]
                    (IdEquipo, NoInventario, Descripcion, Marca, Modelo, NumeroSerie, IdEstatus, Activo, Usuario, Observaciones, TipoElemento)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'costeo_servicio_auto', 'Alta automática desde Equipos costeo_servicio.xlsx', 'EQUIPO')
                """, (next_id, inv[:80], meta['descripcion'][:500], meta['marca'][:150], meta['modelo'][:150], meta['numero_serie'][:150], default_estatus_id))
                inv_to_id[inv] = next_id
                next_id += 1
                altas_auto += 1

        cursor.execute(f"DELETE FROM [{est_schema}].[trServicioEquipoCosteo]")
        rows_to_insert = []
        for rel in parsed['relaciones']:
            eid = inv_to_id.get(rel['no_inventario'])
            if eid:
                rows_to_insert.append((rel['cis'][:100], rel['descripcion_servicio'][:500], eid))

        try:
            cursor.fast_executemany = True
        except Exception:
            pass
        batch_size = 1000
        for i in range(0, len(rows_to_insert), batch_size):
            cursor.executemany(f"""
                INSERT INTO [{est_schema}].[trServicioEquipoCosteo] (CIS, DescripcionServicio, IdEquipo)
                VALUES (?, ?, ?)
            """, rows_to_insert[i:i + batch_size])

        conn.commit()
        return {
            'relaciones_cargadas': len(rows_to_insert),
            'duplicados_omitidos': parsed['duplicados_omitidos'],
            'equipos_alta_automatica': altas_auto
        }

    def _ensure_costeo_servicio_seeded(conn, est_schema):
        cursor = conn.cursor()
        cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[trServicioEquipoCosteo]")
        if int(cursor.fetchone()[0]) == 0 and os.path.exists(DEFAULT_COSTEO_SERVICIO_EXCEL):
            parsed = parse_equipos_costeo_servicio_excel(DEFAULT_COSTEO_SERVICIO_EXCEL)
            _sync_costeo_servicio_to_sql(conn, est_schema, parsed)

    def _get_estatus_map(cursor, est_schema):
        cursor.execute(f"""
            SELECT IdEstatus, Codigo, Nombre, ColorHex, EsProblema, Orden, Activo
            FROM [{est_schema}].[tcEstatusOperativo]
            ORDER BY Orden, IdEstatus
        """)
        rows = []
        by_id = {}
        default_ok = None
        for eid, cod, nom, col, prob, ordn, act in cursor.fetchall():
            item = {
                'id_estatus': int(eid),
                'codigo': cod,
                'nombre': nom,
                'color_hex': col,
                'es_problema': bool(prob),
                'orden': int(ordn),
                'activo': bool(act)
            }
            rows.append(item)
            by_id[int(eid)] = item
            if not item['es_problema'] and default_ok is None:
                default_ok = item
        if default_ok is None and rows:
            default_ok = rows[0]
        return rows, by_id, default_ok

    def _compute_impact_context(conn, est_schema):
        """
        Calcula el estado efectivo (propio y propagado por equipos) de SM y PN,
        y los CIS afectados con sus condiciones operativas.
        """
        _ensure_tipo_elemento_column(conn, est_schema)
        cursor = conn.cursor()
        estatus_list, estatus_by_id, default_ok = _get_estatus_map(cursor, est_schema)
        default_id = default_ok['id_estatus'] if default_ok else 1

        # 1. Equipos y Accesorios/Refacciones y su estatus
        cursor.execute(f"""
            SELECT e.IdEquipo, ISNULL(e.NoInventario, ''), e.Descripcion, e.Marca, e.Modelo, e.NumeroSerie,
                   e.IdResguardoPersona, e.NombreResguardo, e.IdEstatus, ISNULL(e.Observaciones, ''),
                   ISNULL(e.TipoElemento, 'EQUIPO')
            FROM [{est_schema}].[tcEquipos] e
            WHERE e.Activo = 1
        """)
        equipos_map = {}
        for row in cursor.fetchall():
            eid, no_inv, desc, marca, mod, serie, id_resp, nom_resp, id_est, obs = row[:10]
            tipo_elem = row[10] if len(row) > 10 and row[10] else 'EQUIPO'
            est_obj = estatus_by_id.get(int(id_est), default_ok)
            equipos_map[int(eid)] = {
                'id_equipo': int(eid),
                'no_inventario': no_inv or '',
                'tipo_elemento': tipo_elem,
                'descripcion': desc,
                'marca': marca or '',
                'modelo': mod or '',
                'numero_serie': serie or '',
                'id_resguardo': id_resp,
                'nombre_resguardo': nom_resp or '',
                'id_estatus': int(id_est),
                'estatus': est_obj,
                'observaciones': obs or ''
            }

        # 2. Estado propio de SM y composición SM <-> Equipos
        cursor.execute(f"SELECT IdtdSistemasReferencia, IdEstatus, ISNULL(Observaciones, '') FROM [{est_schema}].[trEstadoSistema]")
        sm_own_state = {int(r[0]): {'id_estatus': int(r[1]), 'observaciones': r[2] or ''} for r in cursor.fetchall()}

        cursor.execute(f"SELECT IdtdSistemasReferencia, IdEquipo, EsCritico, ISNULL(Observaciones, '') FROM [{est_schema}].[trSistemaEquipo]")
        sm_equipos = collections.defaultdict(list)
        for sid, eid, crit, obs in cursor.fetchall():
            eq = equipos_map.get(int(eid))
            if eq:
                sm_equipos[int(sid)].append({**eq, 'es_critico': bool(crit), 'rel_obs': obs or ''})

        # 3. Estado propio de PN y composición PN <-> Equipos
        cursor.execute(f"SELECT IdPatron, IdEstatus, ISNULL(Observaciones, '') FROM [{est_schema}].[trEstadoPatron]")
        pn_own_state = {int(r[0]): {'id_estatus': int(r[1]), 'observaciones': r[2] or ''} for r in cursor.fetchall()}

        cursor.execute(f"SELECT IdPatron, IdEquipo, EsCritico, ISNULL(Observaciones, '') FROM [{est_schema}].[trPatronEquipo]")
        pn_equipos = collections.defaultdict(list)
        for pid, eid, crit, obs in cursor.fetchall():
            eq = equipos_map.get(int(eid))
            if eq:
                pn_equipos[int(pid)].append({**eq, 'es_critico': bool(crit), 'rel_obs': obs or ''})

        # 4. Estatus efectivo de SM y PN (predomina el estatus declarado en SM/PN; si no tiene, propaga el de sus equipos)
        sm_effective = {}
        for s in dm.sistemas_maestros:
            sid = int(s['id'])
            has_own = sid in sm_own_state
            own = sm_own_state.get(sid, {'id_estatus': default_id, 'observaciones': ''})
            own_est = estatus_by_id.get(own['id_estatus'], default_ok)
            eqs = sm_equipos.get(sid, [])
            eq_problems = [e for e in eqs if e['estatus'] and e['estatus']['es_problema']]
            eff_est = own_est
            if not has_own and eq_problems:
                # Solo si el SM no tiene estatus declarado, propagar el peor estatus de sus equipos
                eq_problems_sorted = sorted(eq_problems, key=lambda x: x['estatus']['orden'], reverse=True)
                eff_est = eq_problems_sorted[0]['estatus']
            sm_effective[sid] = {
                'meta': s,
                'own_estatus': own_est,
                'effective_estatus': eff_est,
                'observaciones': own['observaciones'],
                'equipos': eqs,
                'equipos_con_problema': len(eq_problems)
            }

        pn_effective = {}
        for p in dm.patrones_maestros:
            pid = int(p['id'])
            has_own = pid in pn_own_state
            own = pn_own_state.get(pid, {'id_estatus': default_id, 'observaciones': ''})
            own_est = estatus_by_id.get(own['id_estatus'], default_ok)
            eqs = pn_equipos.get(pid, [])
            eq_problems = [e for e in eqs if e['estatus'] and e['estatus']['es_problema']]
            eff_est = own_est
            if not has_own and eq_problems:
                eq_problems_sorted = sorted(eq_problems, key=lambda x: x['estatus']['orden'], reverse=True)
                eff_est = eq_problems_sorted[0]['estatus']
            pn_effective[pid] = {
                'meta': p,
                'own_estatus': own_est,
                'effective_estatus': eff_est,
                'observaciones': own['observaciones'],
                'equipos': eqs,
                'equipos_con_problema': len(eq_problems)
            }

        # 5. Condiciones guardadas por CIS
        cursor.execute(f"""
            SELECT IdCondicion, CIS, OrigenTipo, OrigenId, EstatusServicio,
                   PorSustitucionEquipo, AumentoIncertidumbre, IncrementoTiempo,
                   ISNULL(OtraCondicion, ''), ISNULL(Observaciones, '')
            FROM [{est_schema}].[trServicioImpactoCondicion]
        """)
        cond_map = {}
        for cid, cis, otipo, oid, est_s, sust, incert, tiempo, otra, obs in cursor.fetchall():
            cond_map[(cis, otipo, int(oid))] = {
                'id_condicion': int(cid),
                'cis': cis,
                'origen_tipo': otipo,
                'origen_id': int(oid),
                'estatus_servicio': est_s,
                'por_sustitucion_equipo': bool(sust),
                'aumento_incertidumbre': bool(incert),
                'incremento_tiempo': bool(tiempo),
                'otra_condicion': otra,
                'observaciones': obs
            }

        # 6. Cruzar SM/PN con problemas contra CIS (desde dm.service_to_systems y dm.service_to_direct_pn)
        servicios_afectados = []
        seen_cis_orig = set()

        for cis, s_list in (dm.service_to_systems or {}).items():
            for s_ref in s_list:
                sid = s_ref.get('id')
                if not isinstance(sid, int):
                    try:
                        sid = int(sid)
                    except Exception:
                        continue
                sm_info = sm_effective.get(sid)
                if sm_info and sm_info['effective_estatus'] and sm_info['effective_estatus']['es_problema']:
                    key = (cis, 'SM', sid)
                    if key in seen_cis_orig:
                        continue
                    seen_cis_orig.add(key)
                    parts = cis.split('-')
                    div_code = parts[0].strip() if len(parts) > 0 else ''
                    lab_code = parts[1].strip() if len(parts) > 1 else ''
                    cond = cond_map.get(key)
                    servicios_afectados.append({
                        'cis': cis,
                        'division': div_code,
                        'nombre_division': dm.excel_divisiones_map.get(div_code, f"Dirección {div_code}" if div_code else 'General'),
                        'laboratorio': lab_code,
                        'nombre_lab': dm.excel_laboratorios_map.get(lab_code, lab_code or 'General'),
                        'origen_tipo': 'SM',
                        'origen_id': sid,
                        'origen_nombre': sm_info['meta'].get('descripcion', ''),
                        'origen_estatus': sm_info['effective_estatus'],
                        'condicion': cond
                    })

        pn_by_clave = {p['clave']: int(p['id']) for p in dm.patrones_maestros if p.get('clave')}
        for cis, p_list in (dm.service_to_direct_pn or {}).items():
            for p_ref in p_list:
                pid = p_ref.get('id') or pn_by_clave.get(p_ref.get('codigo'))
                if pid is None:
                    continue
                pid = int(pid)
                pn_info = pn_effective.get(pid)
                if pn_info and pn_info['effective_estatus'] and pn_info['effective_estatus']['es_problema']:
                    key = (cis, 'PN', pid)
                    if key in seen_cis_orig:
                        continue
                    seen_cis_orig.add(key)
                    parts = cis.split('-')
                    div_code = parts[0].strip() if len(parts) > 0 else ''
                    lab_code = parts[1].strip() if len(parts) > 1 else ''
                    cond = cond_map.get(key)
                    servicios_afectados.append({
                        'cis': cis,
                        'division': div_code,
                        'nombre_division': dm.excel_divisiones_map.get(div_code, f"Dirección {div_code}" if div_code else 'General'),
                        'laboratorio': lab_code,
                        'nombre_lab': dm.excel_laboratorios_map.get(lab_code, lab_code or 'General'),
                        'origen_tipo': 'PN',
                        'origen_id': pid,
                        'origen_nombre': f"{pn_info['meta'].get('clave', '')} - {pn_info['meta'].get('nombre', '')}",
                        'origen_estatus': pn_info['effective_estatus'],
                        'condicion': cond
                    })

        return estatus_list, equipos_map, sm_effective, pn_effective, servicios_afectados

    # --------------------------------------------------------------------------
    # CATÁLOGO DE ESTATUS OPERATIVO
    # --------------------------------------------------------------------------
    @bp.route('/estatus', methods=['GET'])
    def get_estatus():
        try:
            est_schema = get_est_schema()
            conn = get_conn()
            cursor = conn.cursor()
            rows, _, _ = _get_estatus_map(cursor, est_schema)
            conn.close()
            return jsonify({'estatus': rows})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/estatus', methods=['POST'])
    def create_estatus():
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'success': False, 'error': 'Solo un administrador puede modificar el catálogo de estatus'}), 403
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            estatus_pwd = str(data.get('estatus_password') or '')
            if not hmac.compare_digest(estatus_pwd, get_estatus_admin_key()):
                return jsonify({'success': False, 'error': 'Contraseña especial de catálogo de estatus incorrecta'}), 403
            codigo = (data.get('codigo') or '').strip().upper()
            nombre = (data.get('nombre') or '').strip()
            color_hex = (data.get('color_hex') or '#64748b').strip()
            es_problema = 1 if data.get('es_problema', False) else 0
            orden = int(data.get('orden', 10))
            if not codigo or not nombre:
                return jsonify({'success': False, 'error': 'Código y nombre son obligatorios'}), 400

            conn = get_conn()
            cursor = conn.cursor()
            cursor.execute(f"""
                INSERT INTO [{est_schema}].[tcEstatusOperativo] (Codigo, Nombre, ColorHex, EsProblema, Orden, Activo)
                VALUES (?, ?, ?, ?, ?, 1)
            """, (codigo, nombre, color_hex, es_problema, orden))
            registrar_bitacora(conn, est_schema, user, 'ESTATUS_CATALOGO', codigo, 'CREAR', None, {'nombre': nombre, 'es_problema': bool(es_problema)})
            conn.commit()
            conn.close()
            return jsonify({'success': True})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/estatus/<int:id_estatus>', methods=['PUT'])
    def update_estatus(id_estatus):
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'success': False, 'error': 'Solo un administrador puede modificar el catálogo de estatus'}), 403
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            estatus_pwd = str(data.get('estatus_password') or '')
            if not hmac.compare_digest(estatus_pwd, get_estatus_admin_key()):
                return jsonify({'success': False, 'error': 'Contraseña especial de catálogo de estatus incorrecta'}), 403
            nombre = (data.get('nombre') or '').strip()
            color_hex = (data.get('color_hex') or '#64748b').strip()
            es_problema = 1 if data.get('es_problema', False) else 0
            orden = int(data.get('orden', 1))
            activo = 1 if data.get('activo', True) else 0

            conn = get_conn()
            cursor = conn.cursor()
            cursor.execute(f"""
                UPDATE [{est_schema}].[tcEstatusOperativo]
                SET Nombre = ?, ColorHex = ?, EsProblema = ?, Orden = ?, Activo = ?
                WHERE IdEstatus = ?
            """, (nombre, color_hex, es_problema, orden, activo, id_estatus))
            registrar_bitacora(conn, est_schema, user, 'ESTATUS_CATALOGO', id_estatus, 'ACTUALIZAR', None, {'nombre': nombre, 'es_problema': bool(es_problema)})
            conn.commit()
            conn.close()
            return jsonify({'success': True})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    # --------------------------------------------------------------------------
    # INVENTARIO DE EQUIPOS (BÚSQUEDA PAGINADA EFICIENTE EN SQL)
    # --------------------------------------------------------------------------
    @bp.route('/equipos', methods=['GET'])
    def get_equipos_paginados():
        try:
            est_schema = get_est_schema()
            conn = get_conn()
            _ensure_equipos_seeded(conn, est_schema)
            search = (request.args.get('search') or '').strip()
            estatus_id = request.args.get('estatus_id', type=int)
            tipo_elemento = (request.args.get('tipo_elemento') or '').strip().upper()
            page = max(1, request.args.get('page', default=1, type=int))
            page_size = min(100, max(5, request.args.get('page_size', default=25, type=int)))
            offset = (page - 1) * page_size

            where_clauses = ["e.Activo = 1"]
            params = []
            if tipo_elemento in ('EQUIPO', 'ACCESORIO_REFACCION'):
                where_clauses.append("ISNULL(e.TipoElemento, 'EQUIPO') = ?")
                params.append(tipo_elemento)
            if estatus_id:
                where_clauses.append("e.IdEstatus = ?")
                params.append(estatus_id)
            if search:
                like = f"%{search}%"
                where_clauses.append("""(
                    CAST(e.IdEquipo AS NVARCHAR(30)) LIKE ?
                    OR ISNULL(e.NoInventario, '') LIKE ?
                    OR e.Descripcion LIKE ?
                    OR ISNULL(e.Marca, '') LIKE ?
                    OR ISNULL(e.Modelo, '') LIKE ?
                    OR ISNULL(e.NumeroSerie, '') LIKE ?
                    OR ISNULL(e.NombreResguardo, '') LIKE ?
                    OR CAST(ISNULL(e.IdResguardoPersona, '') AS NVARCHAR(30)) LIKE ?
                )""")
                params.extend([like] * 8)

            where_sql = " AND ".join(where_clauses)
            cursor = conn.cursor()

            cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[tcEquipos] e WHERE {where_sql}", params)
            total = int(cursor.fetchone()[0])

            cursor.execute(f"""
                SELECT e.IdEquipo, ISNULL(e.NoInventario, ''), e.Descripcion, ISNULL(e.Marca, ''), ISNULL(e.Modelo, ''),
                       ISNULL(e.NumeroSerie, ''), e.IdResguardoPersona, ISNULL(e.NombreResguardo, ''),
                       e.IdEstatus, st.Codigo, st.Nombre, st.ColorHex, st.EsProblema,
                       ISNULL(e.Observaciones, ''), ISNULL(e.TipoElemento, 'EQUIPO')
                FROM [{est_schema}].[tcEquipos] e
                INNER JOIN [{est_schema}].[tcEstatusOperativo] st ON e.IdEstatus = st.IdEstatus
                WHERE {where_sql}
                ORDER BY e.IdEquipo
                OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """, params + [offset, page_size])

            items = []
            eq_ids = []
            for r in cursor.fetchall():
                eid = int(r[0])
                eq_ids.append(eid)
                items.append({
                    'id_equipo': eid,
                    'no_inventario': r[1],
                    'tipo_elemento': r[14] if len(r) > 14 and r[14] else 'EQUIPO',
                    'descripcion': r[2],
                    'marca': r[3],
                    'modelo': r[4],
                    'numero_serie': r[5],
                    'id_resguardo': r[6],
                    'nombre_resguardo': r[7],
                    'id_estatus': int(r[8]),
                    'estatus_codigo': r[9],
                    'estatus_nombre': r[10],
                    'estatus_color': r[11],
                    'es_problema': bool(r[12]),
                    'observaciones': r[13],
                    'sistemas_asignados': [],
                    'patrones_asignados': []
                })

            if eq_ids:
                sm_lookup = {int(s['id']): s for s in dm.sistemas_maestros}
                pn_lookup = {int(p['id']): p for p in dm.patrones_maestros}
                placeholders = ",".join("?" * len(eq_ids))

                cursor.execute(f"SELECT IdEquipo, IdtdSistemasReferencia FROM [{est_schema}].[trSistemaEquipo] WHERE IdEquipo IN ({placeholders})", eq_ids)
                sm_by_eq = collections.defaultdict(list)
                for eid, sid in cursor.fetchall():
                    m = sm_lookup.get(int(sid), {'descripcion': f'SM #{sid}'})
                    sm_by_eq[int(eid)].append({'id': int(sid), 'nombre': m.get('descripcion', '')})

                cursor.execute(f"SELECT IdEquipo, IdPatron FROM [{est_schema}].[trPatronEquipo] WHERE IdEquipo IN ({placeholders})", eq_ids)
                pn_by_eq = collections.defaultdict(list)
                for eid, pid in cursor.fetchall():
                    m = pn_lookup.get(int(pid), {'clave': f'PN-{pid}', 'nombre': ''})
                    pn_by_eq[int(eid)].append({'id': int(pid), 'clave': m.get('clave', ''), 'nombre': m.get('nombre', '')})

                for it in items:
                    it['sistemas_asignados'] = sm_by_eq.get(it['id_equipo'], [])
                    it['patrones_asignados'] = pn_by_eq.get(it['id_equipo'], [])

            conn.close()
            return jsonify({
                'total': total,
                'page': page,
                'page_size': page_size,
                'equipos': items
            })
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/equipos', methods=['POST'])
    def create_equipo():
        user = get_current_user()
        if not user or user.get('rol') not in ('ADMIN', 'AREA'):
            return jsonify({'success': False, 'error': 'No tiene permisos de edición'}), 403
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            descripcion = (data.get('descripcion') or '').strip()
            if not descripcion:
                return jsonify({'success': False, 'error': 'La descripción es obligatoria'}), 400

            conn = get_conn()
            _ensure_tipo_elemento_column(conn, est_schema)
            cursor = conn.cursor()
            tipo_elemento = (data.get('tipo_elemento') or 'EQUIPO').strip().upper()
            if tipo_elemento not in ('EQUIPO', 'ACCESORIO_REFACCION'):
                tipo_elemento = 'EQUIPO'

            id_eq_raw = str(data.get('id_equipo', '')).strip()
            if id_eq_raw.isdigit():
                id_equipo = int(id_eq_raw)
            else:
                cursor.execute(f"SELECT ISNULL(MAX(IdEquipo), 0) + 1 FROM [{est_schema}].[tcEquipos]")
                id_equipo = int(cursor.fetchone()[0])

            no_inv = (data.get('no_inventario') or '').strip()
            if tipo_elemento == 'ACCESORIO_REFACCION' and not no_inv:
                no_inv = f"AR-{id_equipo:04d}"

            usuario = user.get('username', 'admin')
            cursor.execute(f"""
                INSERT INTO [{est_schema}].[tcEquipos]
                (IdEquipo, NoInventario, Descripcion, Marca, Modelo, NumeroSerie, IdResguardoPersona, NombreResguardo, IdEstatus, Observaciones, Activo, Usuario, TipoElemento)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """, (
                id_equipo,
                no_inv or None,
                descripcion,
                (data.get('marca') or '').strip(),
                (data.get('modelo') or '').strip(),
                (data.get('numero_serie') or '').strip(),
                int(data['id_resguardo']) if str(data.get('id_resguardo', '')).strip().isdigit() else None,
                (data.get('nombre_resguardo') or '').strip(),
                int(data['id_estatus']),
                (data.get('observaciones') or '').strip(),
                usuario,
                tipo_elemento
            ))
            entidad_log = 'ACCESORIO_REFACCION' if tipo_elemento == 'ACCESORIO_REFACCION' else 'EQUIPO'
            registrar_bitacora(conn, est_schema, user, entidad_log, id_equipo, 'CREAR', None, {'descripcion': descripcion, 'no_inventario': no_inv, 'tipo_elemento': tipo_elemento, 'id_estatus': int(data['id_estatus'])})
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'id_equipo': id_equipo, 'no_inventario': no_inv, 'tipo_elemento': tipo_elemento})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/equipos/<int:id_equipo>', methods=['PUT'])
    def update_equipo(id_equipo):
        user = get_current_user()
        if not user or user.get('rol') not in ('ADMIN', 'AREA'):
            return jsonify({'success': False, 'error': 'No tiene permisos de edición'}), 403
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            usuario = user.get('username', 'admin')
            conn = get_conn()
            _ensure_tipo_elemento_column(conn, est_schema)
            cursor = conn.cursor()
            tipo_elemento = (data.get('tipo_elemento') or 'EQUIPO').strip().upper()
            if tipo_elemento not in ('EQUIPO', 'ACCESORIO_REFACCION'):
                tipo_elemento = 'EQUIPO'
            no_inv = (data.get('no_inventario') or '').strip()
            if tipo_elemento == 'ACCESORIO_REFACCION' and not no_inv:
                no_inv = f"AR-{id_equipo:04d}"
            cursor.execute(f"""
                UPDATE [{est_schema}].[tcEquipos]
                SET NoInventario = ?, Descripcion = ?, Marca = ?, Modelo = ?, NumeroSerie = ?,
                    IdResguardoPersona = ?, NombreResguardo = ?, IdEstatus = ?,
                    Observaciones = ?, TipoElemento = ?, Usuario = ?, FechaActualizacion = SYSDATETIME()
                WHERE IdEquipo = ?
            """, (
                no_inv or None,
                (data.get('descripcion') or '').strip(),
                (data.get('marca') or '').strip(),
                (data.get('modelo') or '').strip(),
                (data.get('numero_serie') or '').strip(),
                int(data['id_resguardo']) if str(data.get('id_resguardo', '')).strip().isdigit() else None,
                (data.get('nombre_resguardo') or '').strip(),
                int(data['id_estatus']),
                (data.get('observaciones') or '').strip(),
                tipo_elemento,
                usuario,
                id_equipo
            ))
            registrar_bitacora(conn, est_schema, user, 'EQUIPO', id_equipo, 'ACTUALIZAR', None, {
                'id_estatus': int(data['id_estatus']), 'observaciones': (data.get('observaciones') or '').strip()
            })
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'id_equipo': id_equipo})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/equipos/importar-excel', methods=['POST'])
    def importar_equipos_excel():
        try:
            est_schema = get_est_schema()
            if 'file' in request.files and request.files['file'].filename:
                items = parse_equipos_costeo_excel(io.BytesIO(request.files['file'].read()))
            elif os.path.exists(DEFAULT_EQUIPOS_EXCEL):
                items = parse_equipos_costeo_excel(DEFAULT_EQUIPOS_EXCEL)
            else:
                return jsonify({'success': False, 'error': 'Archivo Equipos costeo.xlsx no encontrado'}), 404

            conn = get_conn()
            stats = _sync_equipos_to_sql(conn, est_schema, items)
            conn.close()
            return jsonify({'success': True, 'stats': stats})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    # --------------------------------------------------------------------------
    # ESTADO Y COMPOSICIÓN DE SM Y PN
    # --------------------------------------------------------------------------
    @bp.route('/sistemas-estado', methods=['GET'])
    def get_sistemas_estado():
        try:
            est_schema = get_est_schema()
            conn = get_conn()
            _, _, sm_effective, _, _ = _compute_impact_context(conn, est_schema)
            conn.close()

            sm_to_cis = collections.defaultdict(list)
            for cis, s_list in (dm.service_to_systems or {}).items():
                for s_ref in s_list:
                    try:
                        sm_to_cis[int(s_ref.get('id'))].append(cis)
                    except Exception:
                        pass

            user = get_current_user()
            sistemas = [
                {
                    'id_sm': sid,
                    'clave': info['meta'].get('clave', ''),
                    'descripcion': info['meta'].get('descripcion', ''),
                    'direccion': info['meta'].get('direccion', ''),
                    'nombre_direccion': dm.excel_divisiones_map.get(str(info['meta'].get('direccion', '')).strip(), ''),
                    'puede_editar': user_can_edit_division(user, info['meta'].get('direccion', '')),
                    'own_estatus': info['own_estatus'],
                    'effective_estatus': info['effective_estatus'],
                    'observaciones': info['observaciones'],
                    'equipos': info['equipos'],
                    'equipos_con_problema': info['equipos_con_problema'],
                    'cis_vinculados': sorted(sm_to_cis.get(sid, []))
                }
                for sid, info in sorted(sm_effective.items(), key=lambda x: x[1]['meta'].get('descripcion', ''))
            ]
            return jsonify({'total': len(sistemas), 'sistemas': sistemas})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/sistemas/<int:id_sm>/estado', methods=['POST'])
    def save_sistema_estado(id_sm):
        user = get_current_user()
        sm_meta = next((s for s in dm.sistemas_maestros if int(s['id']) == id_sm), None)
        sm_div = sm_meta.get('direccion', '') if sm_meta else ''
        if not user_can_edit_division(user, sm_div):
            return jsonify({'success': False, 'error': f"Sin permiso para modificar SM del área '{sm_div or 'Sin área'}'"}), 403
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            id_estatus = int(data['id_estatus'])
            observaciones = (data.get('observaciones') or '').strip()
            equipos = data.get('equipos') or []
            usuario = user.get('username', 'admin')

            conn = get_conn()
            cursor = conn.cursor()
            cursor.execute(f"""
                MERGE [{est_schema}].[trEstadoSistema] AS tgt
                USING (SELECT ? AS IdSM) AS src ON tgt.IdtdSistemasReferencia = src.IdSM
                WHEN MATCHED THEN UPDATE SET IdEstatus = ?, Observaciones = ?, Usuario = ?, FechaActualizacion = SYSDATETIME()
                WHEN NOT MATCHED THEN INSERT (IdtdSistemasReferencia, IdEstatus, Observaciones, Usuario) VALUES (?, ?, ?, ?);
            """, (id_sm, id_estatus, observaciones, usuario, id_sm, id_estatus, observaciones, usuario))

            cursor.execute(f"DELETE FROM [{est_schema}].[trSistemaEquipo] WHERE IdtdSistemasReferencia = ?", (id_sm,))
            for eq in equipos:
                eid = int(eq['id_equipo']) if isinstance(eq, dict) else int(eq)
                crit = 1 if (isinstance(eq, dict) and eq.get('es_critico', True)) else 0
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[trSistemaEquipo] (IdtdSistemasReferencia, IdEquipo, EsCritico, Usuario)
                    VALUES (?, ?, ?, ?)
                """, (id_sm, eid, crit, usuario))

            registrar_bitacora(conn, est_schema, user, 'SM', id_sm, 'ACTUALIZAR', None, {
                'id_estatus': id_estatus, 'equipos_count': len(equipos), 'observaciones': observaciones[:200]
            })
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'id_sm': id_sm})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/patrones-estado', methods=['GET'])
    def get_patrones_estado():
        try:
            est_schema = get_est_schema()
            conn = get_conn()
            _, _, _, pn_effective, _ = _compute_impact_context(conn, est_schema)
            conn.close()

            pn_by_clave = {p['clave']: int(p['id']) for p in dm.patrones_maestros if p.get('clave')}
            pn_to_cis = collections.defaultdict(list)
            for cis, p_list in (dm.service_to_direct_pn or {}).items():
                for p_ref in p_list:
                    pid = p_ref.get('id') or pn_by_clave.get(p_ref.get('codigo'))
                    if pid is not None:
                        pn_to_cis[int(pid)].append(cis)

            user = get_current_user()
            patrones = [
                {
                    'id_patron': pid,
                    'clave': info['meta'].get('clave', ''),
                    'nombre': info['meta'].get('nombre', ''),
                    'direccion': info['meta'].get('direccion', ''),
                    'nombre_direccion': dm.excel_divisiones_map.get(str(info['meta'].get('direccion', '')).strip(), ''),
                    'puede_editar': user_can_edit_division(user, info['meta'].get('direccion', '')),
                    'own_estatus': info['own_estatus'],
                    'effective_estatus': info['effective_estatus'],
                    'observaciones': info['observaciones'],
                    'equipos': info['equipos'],
                    'equipos_con_problema': info['equipos_con_problema'],
                    'cis_vinculados': sorted(pn_to_cis.get(pid, []))
                }
                for pid, info in sorted(pn_effective.items(), key=lambda x: x[1]['meta'].get('clave', ''))
            ]
            return jsonify({'total': len(patrones), 'patrones': patrones})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/patrones/<int:id_pn>/estado', methods=['POST'])
    def save_patron_estado(id_pn):
        user = get_current_user()
        pn_meta = next((p for p in dm.patrones_maestros if int(p['id']) == id_pn), None)
        pn_div = pn_meta.get('direccion', '') if pn_meta else ''
        if not user_can_edit_division(user, pn_div):
            return jsonify({'success': False, 'error': f"Sin permiso para modificar PN del área '{pn_div or 'Sin área'}'"}), 403
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            id_estatus = int(data['id_estatus'])
            observaciones = (data.get('observaciones') or '').strip()
            equipos = data.get('equipos') or []
            usuario = user.get('username', 'admin')

            conn = get_conn()
            cursor = conn.cursor()
            cursor.execute(f"""
                MERGE [{est_schema}].[trEstadoPatron] AS tgt
                USING (SELECT ? AS IdPN) AS src ON tgt.IdPatron = src.IdPN
                WHEN MATCHED THEN UPDATE SET IdEstatus = ?, Observaciones = ?, Usuario = ?, FechaActualizacion = SYSDATETIME()
                WHEN NOT MATCHED THEN INSERT (IdPatron, IdEstatus, Observaciones, Usuario) VALUES (?, ?, ?, ?);
            """, (id_pn, id_estatus, observaciones, usuario, id_pn, id_estatus, observaciones, usuario))

            cursor.execute(f"DELETE FROM [{est_schema}].[trPatronEquipo] WHERE IdPatron = ?", (id_pn,))
            for eq in equipos:
                eid = int(eq['id_equipo']) if isinstance(eq, dict) else int(eq)
                crit = 1 if (isinstance(eq, dict) and eq.get('es_critico', True)) else 0
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[trPatronEquipo] (IdPatron, IdEquipo, EsCritico, Usuario)
                    VALUES (?, ?, ?, ?)
                """, (id_pn, eid, crit, usuario))

            registrar_bitacora(conn, est_schema, user, 'PN', id_pn, 'ACTUALIZAR', None, {
                'id_estatus': id_estatus, 'equipos_count': len(equipos), 'observaciones': observaciones[:200]
            })
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'id_patron': id_pn})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    # --------------------------------------------------------------------------
    # SERVICIOS AFECTADOS (CIS) Y CONDICIONES OPERATIVAS
    # --------------------------------------------------------------------------
    @bp.route('/servicios-afectados', methods=['GET'])
    def get_servicios_afectados():
        try:
            est_schema = get_est_schema()
            search = (request.args.get('search') or '').strip().lower()
            division = (request.args.get('division') or '').strip()
            conn = get_conn()
            _, _, _, _, servicios = _compute_impact_context(conn, est_schema)
            conn.close()

            if division:
                servicios = [s for s in servicios if s['division'] == division]
            if search:
                servicios = [
                    s for s in servicios
                    if search in s['cis'].lower() or search in s['origen_nombre'].lower() or search in s['nombre_lab'].lower()
                ]
            return jsonify({'total': len(servicios), 'servicios': servicios})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/servicios-condicion', methods=['POST'])
    def save_servicio_condicion():
        user = get_current_user()
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            cis = (data.get('cis') or '').strip()
            div_cis = cis.split('-')[0].strip() if cis else ''
            if not user_can_edit_division(user, div_cis):
                return jsonify({'success': False, 'error': f"Sin permiso para editar condiciones del área '{div_cis}'"}), 403
            origen_tipo = (data.get('origen_tipo') or 'GENERAL').upper()
            origen_id = int(data.get('origen_id') or 0)
            estatus_serv = (data.get('estatus_servicio') or 'CON_CONDICION').upper()
            if not cis or estatus_serv not in ('NORMAL', 'CON_CONDICION', 'SUSPENDIDO'):
                return jsonify({'success': False, 'error': 'Datos inválidos para condición de servicio'}), 400

            sust = 1 if data.get('por_sustitucion_equipo') else 0
            incert = 1 if data.get('aumento_incertidumbre') else 0
            tiempo = 1 if data.get('incremento_tiempo') else 0
            otra = (data.get('otra_condicion') or '').strip()
            obs = (data.get('observaciones') or '').strip()
            usuario = user.get('username', 'admin')

            conn = get_conn()
            cursor = conn.cursor()
            cursor.execute(f"""
                MERGE [{est_schema}].[trServicioImpactoCondicion] AS tgt
                USING (SELECT ? AS CIS, ? AS OrigenTipo, ? AS OrigenId) AS src
                ON tgt.CIS = src.CIS AND tgt.OrigenTipo = src.OrigenTipo AND tgt.OrigenId = src.OrigenId
                WHEN MATCHED THEN UPDATE SET
                    EstatusServicio = ?, PorSustitucionEquipo = ?, AumentoIncertidumbre = ?,
                    IncrementoTiempo = ?, OtraCondicion = ?, Observaciones = ?,
                    Usuario = ?, FechaActualizacion = SYSDATETIME()
                WHEN NOT MATCHED THEN INSERT (
                    CIS, OrigenTipo, OrigenId, EstatusServicio, PorSustitucionEquipo,
                    AumentoIncertidumbre, IncrementoTiempo, OtraCondicion, Observaciones, Usuario
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
            """, (
                cis, origen_tipo, origen_id,
                estatus_serv, sust, incert, tiempo, otra, obs, usuario,
                cis, origen_tipo, origen_id, estatus_serv, sust, incert, tiempo, otra, obs, usuario
            ))
            registrar_bitacora(conn, est_schema, user, 'SERVICIO_CONDICION', cis, 'ACTUALIZAR', None, {
                'estatus_servicio': estatus_serv, 'por_sustitucion': bool(sust),
                'aumento_incertidumbre': bool(incert), 'incremento_tiempo': bool(tiempo)
            })
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'cis': cis})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    # --------------------------------------------------------------------------
    # RESUMEN GERENCIAL (TOTAL, POR ÁREA Y POR LABORATORIO)
    # --------------------------------------------------------------------------
    @bp.route('/resumen-gerencial', methods=['GET'])
    def get_resumen_gerencial():
        try:
            est_schema = get_est_schema()
            conn = get_conn()
            estatus_list, equipos_map, sm_effective, pn_effective, servicios_afectados = _compute_impact_context(conn, est_schema)
            conn.close()

            def count_by_status(items_iter):
                counts = collections.Counter()
                problemas = 0
                total = 0
                for est in items_iter:
                    total += 1
                    if est:
                        counts[est['codigo']] += 1
                        if est['es_problema']:
                            problemas += 1
                return {'total': total, 'con_problema': problemas, 'por_estatus': dict(counts)}

            pn_stats = count_by_status(v['effective_estatus'] for v in pn_effective.values())
            sm_stats = count_by_status(v['effective_estatus'] for v in sm_effective.values())
            eq_stats = count_by_status(v['estatus'] for v in equipos_map.values())

            serv_suspendidos = sum(1 for s in servicios_afectados if s['condicion'] and s['condicion']['estatus_servicio'] == 'SUSPENDIDO')
            serv_con_condicion = sum(1 for s in servicios_afectados if s['condicion'] and s['condicion']['estatus_servicio'] == 'CON_CONDICION')

            # Desglose por Área / Dirección
            area_map = collections.defaultdict(lambda: {
                'division': '', 'nombre_division': '',
                'pn_problema': 0, 'sm_problema': 0, 'servicios_afectados': set()
            })
            for p_info in pn_effective.values():
                if p_info['effective_estatus'] and p_info['effective_estatus']['es_problema']:
                    div = str(p_info['meta'].get('direccion') or 'General').strip()
                    area_map[div]['division'] = div
                    area_map[div]['nombre_division'] = dm.excel_divisiones_map.get(div, f"Dirección {div}")
                    area_map[div]['pn_problema'] += 1

            for s_info in sm_effective.values():
                if s_info['effective_estatus'] and s_info['effective_estatus']['es_problema']:
                    div = str(s_info['meta'].get('direccion') or 'General').strip()
                    area_map[div]['division'] = div
                    area_map[div]['nombre_division'] = dm.excel_divisiones_map.get(div, f"Dirección {div}")
                    area_map[div]['sm_problema'] += 1

            lab_map = collections.defaultdict(lambda: {
                'division': '', 'nombre_division': '', 'laboratorio': '', 'nombre_lab': '',
                'sm_problema': set(), 'pn_problema': set(), 'servicios_afectados': set(),
                'suspendidos': 0, 'con_condicion': 0
            })
            for s in servicios_afectados:
                div = s['division'] or 'General'
                area_map[div]['division'] = div
                area_map[div]['nombre_division'] = s['nombre_division']
                area_map[div]['servicios_afectados'].add(s['cis'])

                lkey = (div, s['laboratorio'] or 'General')
                lab_map[lkey]['division'] = div
                lab_map[lkey]['nombre_division'] = s['nombre_division']
                lab_map[lkey]['laboratorio'] = s['laboratorio'] or 'General'
                lab_map[lkey]['nombre_lab'] = s['nombre_lab']
                lab_map[lkey]['servicios_afectados'].add(s['cis'])
                if s['origen_tipo'] == 'SM':
                    lab_map[lkey]['sm_problema'].add(s['origen_id'])
                elif s['origen_tipo'] == 'PN':
                    lab_map[lkey]['pn_problema'].add(s['origen_id'])
                if s['condicion']:
                    if s['condicion']['estatus_servicio'] == 'SUSPENDIDO':
                        lab_map[lkey]['suspendidos'] += 1
                    elif s['condicion']['estatus_servicio'] == 'CON_CONDICION':
                        lab_map[lkey]['con_condicion'] += 1

            por_area = [
                {
                    'division': v['division'],
                    'nombre_division': v['nombre_division'],
                    'pn_problema': v['pn_problema'],
                    'sm_problema': v['sm_problema'],
                    'servicios_afectados': len(v['servicios_afectados'])
                }
                for v in sorted(area_map.values(), key=lambda x: x['division'])
            ]
            por_laboratorio = [
                {
                    'division': v['division'],
                    'nombre_division': v['nombre_division'],
                    'laboratorio': v['laboratorio'],
                    'nombre_lab': v['nombre_lab'],
                    'pn_problema': len(v['pn_problema']),
                    'sm_problema': len(v['sm_problema']),
                    'servicios_afectados': len(v['servicios_afectados']),
                    'suspendidos': v['suspendidos'],
                    'con_condicion': v['con_condicion']
                }
                for v in sorted(lab_map.values(), key=lambda x: (x['division'], x['laboratorio']))
            ]

            return jsonify({
                'estatus_catalogo': estatus_list,
                'totales': {
                    'pn': pn_stats,
                    'sm': sm_stats,
                    'equipos': eq_stats,
                    'servicios_afectados': {
                        'total': len({s['cis'] for s in servicios_afectados}),
                        'suspendidos': serv_suspendidos,
                        'con_condicion': serv_con_condicion
                    }
                },
                'por_area': por_area,
                'por_laboratorio': por_laboratorio
            })
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    # --------------------------------------------------------------------------
    # ASISTENTE DE COMPOSICIÓN DESDE EQUIPOS COSTEO_SERVICIO (CIS -> EQUIPOS)
    # --------------------------------------------------------------------------
    @bp.route('/costeo-servicio/cis', methods=['GET'])
    def get_costeo_servicio_cis():
        """Lista paginada/buscable de servicios CIS que tienen equipos en costeo."""
        try:
            est_schema = get_est_schema()
            search = (request.args.get('search') or '').strip()
            page = max(1, request.args.get('page', default=1, type=int))
            page_size = min(100, max(5, request.args.get('page_size', default=30, type=int)))
            offset = (page - 1) * page_size

            conn = get_conn()
            _ensure_costeo_servicio_seeded(conn, est_schema)
            cursor = conn.cursor()

            where_sql = "1=1"
            params = []
            if search:
                like = f"%{search}%"
                where_sql = "(CIS LIKE ? OR ISNULL(DescripcionServicio, '') LIKE ?)"
                params = [like, like]

            cursor.execute(f"""
                SELECT COUNT(DISTINCT CIS)
                FROM [{est_schema}].[trServicioEquipoCosteo]
                WHERE {where_sql}
            """, params)
            total = int(cursor.fetchone()[0])

            cursor.execute(f"""
                SELECT CIS, MAX(ISNULL(DescripcionServicio, '')) AS Descripcion, COUNT(*) AS NumEquipos
                FROM [{est_schema}].[trServicioEquipoCosteo]
                WHERE {where_sql}
                GROUP BY CIS
                ORDER BY CIS
                OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """, params + [offset, page_size])

            items = [
                {'cis': r[0], 'descripcion': r[1], 'num_equipos': int(r[2])}
                for r in cursor.fetchall()
            ]
            conn.close()
            return jsonify({'total': total, 'page': page, 'page_size': page_size, 'servicios': items})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/costeo-servicio/sugerir-equipos', methods=['POST'])
    def sugerir_equipos_desde_cis():
        """
        Dado un conjunto de CIS y un SM/PN destino, devuelve la unión sin duplicados
        de equipos ordenados por frecuencia e incluye advertencias no bloqueantes
        sobre posibles inconsistencias.
        """
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            cis_list = [str(c).strip() for c in (data.get('cis_list') or []) if str(c).strip()]
            target_tipo = (data.get('target_tipo') or '').upper()  # 'SM' | 'PN'
            target_id = data.get('target_id')

            if not cis_list:
                return jsonify({'equipos': [], 'inconsistencias': []})

            conn = get_conn()
            _ensure_costeo_servicio_seeded(conn, est_schema)
            cursor = conn.cursor()

            placeholders = ",".join("?" * len(cis_list))
            cursor.execute(f"""
                SELECT e.IdEquipo, ISNULL(e.NoInventario, ''), e.Descripcion,
                       ISNULL(e.Marca, ''), ISNULL(e.Modelo, ''), ISNULL(e.NumeroSerie, ''),
                       st.Codigo, st.Nombre, st.ColorHex, st.EsProblema,
                       COUNT(DISTINCT sec.CIS) AS Frecuencia
                FROM [{est_schema}].[trServicioEquipoCosteo] sec
                INNER JOIN [{est_schema}].[tcEquipos] e ON sec.IdEquipo = e.IdEquipo
                INNER JOIN [{est_schema}].[tcEstatusOperativo] st ON e.IdEstatus = st.IdEstatus
                WHERE sec.CIS IN ({placeholders}) AND e.Activo = 1
                GROUP BY e.IdEquipo, e.NoInventario, e.Descripcion, e.Marca, e.Modelo, e.NumeroSerie,
                         st.Codigo, st.Nombre, st.ColorHex, st.EsProblema
                ORDER BY Frecuencia DESC, e.Descripcion
            """, cis_list)

            equipos = []
            inconsistencias = []
            for r in cursor.fetchall():
                eq = {
                    'id_equipo': int(r[0]),
                    'no_inventario': r[1],
                    'descripcion': r[2],
                    'marca': r[3],
                    'modelo': r[4],
                    'numero_serie': r[5],
                    'estatus_codigo': r[6],
                    'estatus_nombre': r[7],
                    'estatus_color': r[8],
                    'es_problema': bool(r[9]),
                    'frecuencia': int(r[10]),
                    'total_cis': len(cis_list)
                }
                equipos.append(eq)
                if eq['es_problema']:
                    inconsistencias.append(
                        f"El equipo {eq['no_inventario'] or eq['id_equipo']} ({eq['descripcion'][:45]}) está actualmente en estatus '{eq['estatus_nombre']}'."
                    )

            # Detectar si algún CIS seleccionado no pertenece al SM/PN destino o no está en el catálogo
            cis_con_costeo = set()
            cursor.execute(f"SELECT DISTINCT CIS FROM [{est_schema}].[trServicioEquipoCosteo] WHERE CIS IN ({placeholders})", cis_list)
            for row in cursor.fetchall():
                cis_con_costeo.add(row[0])

            for c in cis_list:
                if c not in cis_con_costeo:
                    inconsistencias.append(f"El servicio {c} no tiene equipos registrados en 'Equipos costeo_servicio.xlsx'.")
                elif target_tipo == 'SM' and target_id is not None:
                    s_refs = (dm.service_to_systems or {}).get(c, [])
                    if s_refs and not any(str(sr.get('id')) == str(target_id) for sr in s_refs):
                        inconsistencias.append(
                            f"El servicio {c} está asociado a otro SM en el catálogo (no al SM #{target_id}); puedes usarlo igualmente si así lo decides."
                        )
                    elif not s_refs:
                        inconsistencias.append(
                            f"El servicio {c} no tiene un SM vinculado en el catálogo actual (puedes incluir sus equipos libremente)."
                        )
                elif target_tipo == 'PN' and target_id is not None:
                    p_refs = (dm.service_to_direct_pn or {}).get(c, [])
                    if p_refs and not any(str(pr.get('id')) == str(target_id) for pr in p_refs):
                        inconsistencias.append(
                            f"El servicio {c} está asociado a otro PN en el catálogo (no al PN #{target_id}); puedes usarlo igualmente si así lo decides."
                        )

            conn.close()
            return jsonify({
                'equipos': equipos,
                'inconsistencias': inconsistencias
            })
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/costeo-servicio/importar-excel', methods=['POST'])
    def importar_costeo_servicio_excel():
        try:
            est_schema = get_est_schema()
            if 'file' in request.files and request.files['file'].filename:
                parsed = parse_equipos_costeo_servicio_excel(io.BytesIO(request.files['file'].read()))
            elif os.path.exists(DEFAULT_COSTEO_SERVICIO_EXCEL):
                parsed = parse_equipos_costeo_servicio_excel(DEFAULT_COSTEO_SERVICIO_EXCEL)
            else:
                return jsonify({'success': False, 'error': 'Archivo Equipos costeo_servicio.xlsx no encontrado'}), 404

            conn = get_conn()
            stats = _sync_costeo_servicio_to_sql(conn, est_schema, parsed)
            conn.close()
            return jsonify({'success': True, 'stats': stats})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    # --------------------------------------------------------------------------
    # ADVERTENCIA DE EQUIPOS COMPARTIDOS ENTRE ÁREAS Y BITÁCORA DE CAMBIOS
    # --------------------------------------------------------------------------
    @bp.route('/equipos/uso-areas', methods=['POST'])
    def check_equipos_uso_otras_areas():
        """
        Indica si los equipos seleccionados ya son utilizados por SM o PN de otra área.
        Solo informativo (no bloquea).
        """
        try:
            est_schema = get_est_schema()
            data = request.get_json(silent=True) or {}
            equipos_ids = [int(x) for x in (data.get('equipos_ids') or []) if str(x).isdigit()]
            target_div = str(data.get('target_division') or '').strip()
            target_tipo = str(data.get('target_tipo') or '').upper()
            target_id = data.get('target_id')

            if not equipos_ids:
                return jsonify({'advertencias': []})

            sm_lookup = {int(s['id']): s for s in dm.sistemas_maestros}
            pn_lookup = {int(p['id']): p for p in dm.patrones_maestros}

            conn = get_conn()
            cursor = conn.cursor()
            placeholders = ",".join("?" * len(equipos_ids))

            advertencias = []
            cursor.execute(f"SELECT IdEquipo, IdtdSistemasReferencia FROM [{est_schema}].[trSistemaEquipo] WHERE IdEquipo IN ({placeholders})", equipos_ids)
            for eid, sid in cursor.fetchall():
                eid, sid = int(eid), int(sid)
                if target_tipo == 'SM' and target_id is not None and sid == int(target_id):
                    continue
                meta = sm_lookup.get(sid, {})
                other_div = str(meta.get('direccion') or '').strip()
                if other_div and other_div != target_div:
                    advertencias.append({
                        'id_equipo': eid,
                        'otra_area': other_div,
                        'sistema_tipo': 'SM',
                        'sistema_nombre': meta.get('descripcion', f'SM #{sid}')
                    })

            cursor.execute(f"SELECT IdEquipo, IdPatron FROM [{est_schema}].[trPatronEquipo] WHERE IdEquipo IN ({placeholders})", equipos_ids)
            for eid, pid in cursor.fetchall():
                eid, pid = int(eid), int(pid)
                if target_tipo == 'PN' and target_id is not None and pid == int(target_id):
                    continue
                meta = pn_lookup.get(pid, {})
                other_div = str(meta.get('direccion') or '').strip()
                if other_div and other_div != target_div:
                    advertencias.append({
                        'id_equipo': eid,
                        'otra_area': other_div,
                        'sistema_tipo': 'PN',
                        'sistema_nombre': f"{meta.get('clave', '')} {meta.get('nombre', '')}".strip()
                    })

            conn.close()
            return jsonify({'advertencias': advertencias})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/bitacora', methods=['GET'])
    def get_bitacora_cambios():
        """Consulta paginada de la bitácora de cambios en BD."""
        try:
            est_schema = get_est_schema()
            modulo = (request.args.get('modulo') or '').strip()
            username = (request.args.get('username') or '').strip()
            page = max(1, request.args.get('page', default=1, type=int))
            page_size = min(100, max(5, request.args.get('page_size', default=30, type=int)))
            offset = (page - 1) * page_size

            where = ["1=1"]
            params = []
            if modulo:
                where.append("Modulo = ?")
                params.append(modulo)
            if username:
                where.append("Username LIKE ?")
                params.append(f"%{username}%")
            where_sql = " AND ".join(where)

            conn = get_conn()
            cursor = conn.cursor()
            cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[thBitacoraCambios] WHERE {where_sql}", params)
            total = int(cursor.fetchone()[0])

            cursor.execute(f"""
                SELECT IdBitacora, FechaHora, Username, ISNULL(Rol, ''), ISNULL(DivisionUsuario, ''),
                       Modulo, EntidadId, Accion, ISNULL(DetalleAnterior, ''), ISNULL(DetalleNuevo, '')
                FROM [{est_schema}].[thBitacoraCambios]
                WHERE {where_sql}
                ORDER BY IdBitacora DESC
                OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """, params + [offset, page_size])

            items = [
                {
                    'id_bitacora': int(r[0]),
                    'fecha_hora': r[1].strftime('%Y-%m-%d %H:%M:%S') if hasattr(r[1], 'strftime') else str(r[1]),
                    'username': r[2],
                    'rol': r[3],
                    'division': r[4],
                    'modulo': r[5],
                    'entidad_id': r[6],
                    'accion': r[7],
                    'detalle_anterior': r[8],
                    'detalle_nuevo': r[9]
                }
                for r in cursor.fetchall()
            ]
            conn.close()
            return jsonify({'total': total, 'page': page, 'page_size': page_size, 'registros': items})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    return bp
