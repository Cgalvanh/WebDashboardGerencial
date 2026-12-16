"""
estrategia_routes.py
Blueprint de Flask para el esquema independiente [SCS_NP].[Estrategia]:
- Consulta gerencial (LT, Proyectos, Cartera 2610K2H0001, Convenios, Proyección 2026-2029)
- Cruce analítico deduplicado con ingresos/servicios de [SCSAdmin]
- Plataforma de gestión de relaciones 0..N (Proyecto<->SM/PN, Cartera<->SM/PN, Convenio<->Proyecto)
- Importación y exportación bidireccional de Excel
"""
import io
import re
import collections
from flask import Blueprint, jsonify, request, send_file
import pyodbc
from auth import get_current_user, registrar_bitacora

from excel_estrategia_loader import (
    DEFAULT_EXCEL_PATH,
    parse_estrategia_excel,
    sync_estrategia_to_sql,
    export_estrategia_to_excel,
)


def create_estrategia_blueprint(dm, sql_conn):
    bp = Blueprint('estrategia', __name__, url_prefix='/api/estrategia')

    def get_schemas():
        scs_schema = sql_conn.config.get('schema', 'SCSAdmin')
        est_schema = sql_conn.config.get('schema_estrategia', 'Estrategia')
        scs_enabled = bool(sql_conn.config.get('scs_admin_enabled', True))
        return scs_schema, est_schema, scs_enabled

    def get_conn():
        return pyodbc.connect(sql_conn.get_connection_string(), timeout=10)

    def ensure_seeded(conn, est_schema):
        """Si las tablas de Estrategia están vacías (o sin componentes v2) y existe el Excel base, sincroniza."""
        cursor = conn.cursor()
        cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[tcLineasTrabajo]")
        count_lt = cursor.fetchone()[0]
        cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[tcCarteraComponentes]")
        count_comp = cursor.fetchone()[0]
        if count_lt == 0 or count_comp == 0:
            import os
            if os.path.exists(DEFAULT_EXCEL_PATH):
                parsed = parse_estrategia_excel(DEFAULT_EXCEL_PATH)
                sync_estrategia_to_sql(conn, parsed, schema=est_schema)

    def _tokenize(text):
        stop = {'de', 'la', 'el', 'en', 'para', 'por', 'con', 'los', 'las', 'del', 'y', 'sistema', 'medicion', 'medición'}
        words = set(re.findall(r'[a-záéíóúñ0-9]{3,}', (text or '').lower()))
        return words - stop

    @bp.route('/resumen', methods=['GET'])
    def get_resumen():
        try:
            scs_schema, est_schema, _ = get_schemas()
            conn = get_conn()
            ensure_seeded(conn, est_schema)
            cursor = conn.cursor()

            # Conteos base
            cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[tcLineasTrabajo] WHERE Activo = 1")
            total_lt = cursor.fetchone()[0]

            cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[tcProyectos] WHERE Activo = 1")
            total_proyectos = cursor.fetchone()[0]

            cursor.execute(f"SELECT COUNT(DISTINCT IdProyecto) FROM [{est_schema}].[trProyectoSistema]")
            proyectos_con_sm = cursor.fetchone()[0]

            cursor.execute(f"SELECT COUNT(DISTINCT IdProyecto) FROM [{est_schema}].[trProyectoPatron]")
            proyectos_con_pn_directo = cursor.fetchone()[0]

            # Cartera por acción
            cursor.execute(f"""
                SELECT TipoAccionSM, COUNT(*)
                FROM [{est_schema}].[tcCarteraInversionEquipos]
                WHERE Activo = 1
                GROUP BY TipoAccionSM
            """)
            cartera_acc = {r[0]: int(r[1]) for r in cursor.fetchall()}
            total_cartera = sum(cartera_acc.values())

            # Nuevos SM sin PN proyectado
            cursor.execute(f"""
                SELECT COUNT(*)
                FROM [{est_schema}].[tcCarteraInversionEquipos] ec
                WHERE ec.Activo = 1 AND ec.TipoAccionSM = 'NUEVO_SM'
                  AND NOT EXISTS (
                      SELECT 1 FROM [{est_schema}].[trCarteraPatron] cp
                      WHERE cp.IdEquipoCartera = ec.IdEquipoCartera
                  )
            """)
            nuevos_sm_sin_pn = cursor.fetchone()[0]

            # Convenios
            cursor.execute(f"""
                SELECT Estatus, COUNT(*)
                FROM [{est_schema}].[tcConvenios]
                GROUP BY Estatus
            """)
            conv_stats = {r[0]: int(r[1]) for r in cursor.fetchall()}

            # Líneas de trabajo + cruce con SM y demanda real en SCSAdmin
            cursor.execute(f"""
                SELECT
                    lt.IdLT, lt.Consecutivo, lt.Nombre,
                    COUNT(DISTINCT lp.IdProyecto) AS num_proyectos,
                    COUNT(DISTINCT ps.IdtdSistemasReferencia) AS num_sm,
                    COUNT(DISTINCT pp.IdPatron) AS num_pn_directo
                FROM [{est_schema}].[tcLineasTrabajo] lt
                LEFT JOIN [{est_schema}].[trLineaProyecto] lp ON lt.IdLT = lp.IdLT
                LEFT JOIN [{est_schema}].[trProyectoSistema] ps ON lp.IdProyecto = ps.IdProyecto
                LEFT JOIN [{est_schema}].[trProyectoPatron] pp ON lp.IdProyecto = pp.IdProyecto
                WHERE lt.Activo = 1
                GROUP BY lt.IdLT, lt.Consecutivo, lt.Nombre
                ORDER BY lt.Consecutivo
            """)
            lt_rows = cursor.fetchall()

            # Mapear LT -> set of SM IDs para calcular ingresos reales deduplicados
            cursor.execute(f"""
                SELECT DISTINCT lp.IdLT, ps.IdtdSistemasReferencia
                FROM [{est_schema}].[trLineaProyecto] lp
                INNER JOIN [{est_schema}].[trProyectoSistema] ps ON lp.IdProyecto = ps.IdProyecto
                WHERE ps.IdtdSistemasReferencia IS NOT NULL
            """)
            lt_to_sm_ids = collections.defaultdict(set)
            for id_lt, id_sm in cursor.fetchall():
                lt_to_sm_ids[int(id_lt)].add(int(id_sm))

            # Precalcular ingresos por SM desde dm.transacciones_df (reparto 1/K si servicio tiene K sistemas)
            sm_revenue = collections.defaultdict(float)
            sm_services = collections.defaultdict(int)
            if dm.transacciones_df is not None and len(dm.transacciones_df) > 0:
                for _, trow in dm.transacciones_df.iterrows():
                    s_list = trow.get('SistemasList') or []
                    k = len(s_list)
                    if k > 0:
                        ing = float(trow.get('Ingreso', 0.0)) / k
                        for s in s_list:
                            sid = s.get('id')
                            if isinstance(sid, int) or (isinstance(sid, str) and sid.isdigit()):
                                sm_revenue[int(sid)] += ing
                                sm_services[int(sid)] += 1

            lineas_trabajo = []
            for id_lt, cons, nom, n_proy, n_sm, n_pn in lt_rows:
                sm_ids = lt_to_sm_ids.get(int(id_lt), set())
                ing_lt = round(sum(sm_revenue[sid] for sid in sm_ids), 2)
                serv_lt = sum(sm_services[sid] for sid in sm_ids)
                lineas_trabajo.append({
                    'id_lt': int(id_lt),
                    'consecutivo': int(cons),
                    'nombre': nom,
                    'num_proyectos': int(n_proy),
                    'num_sm': int(n_sm),
                    'num_pn_directo': int(n_pn),
                    'servicios_actuales': int(serv_lt),
                    'ingresos_actuales': ing_lt
                })

            conn.close()
            return jsonify({
                'kpis': {
                    'total_lt': total_lt,
                    'total_proyectos': total_proyectos,
                    'proyectos_con_sm': proyectos_con_sm,
                    'proyectos_con_pn_directo': proyectos_con_pn_directo,
                    'total_cartera': total_cartera,
                    'cartera_por_accion': cartera_acc,
                    'nuevos_sm_sin_pn': nuevos_sm_sin_pn,
                    'convenios_vigentes': conv_stats.get('VIGENTE', 0),
                    'convenios_en_proceso': conv_stats.get('EN_PROCESO', 0)
                },
                'lineas_trabajo': lineas_trabajo
            })
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/proyectos', methods=['GET'])
    def get_proyectos():
        try:
            scs_schema, est_schema, scs_enabled = get_schemas()
            conn = get_conn()
            ensure_seeded(conn, est_schema)
            cursor = conn.cursor()

            lt_id = request.args.get('lt_id', type=int)
            search = (request.args.get('search') or '').strip().lower()
            estado = (request.args.get('estado') or 'TODOS').upper()

            cursor.execute(f"""
                SELECT p.IdProyecto, p.Consecutivo, p.Nombre, p.RequiereSMPN, lt.IdLT, lt.Consecutivo, lt.Nombre
                FROM [{est_schema}].[tcProyectos] p
                LEFT JOIN [{est_schema}].[trLineaProyecto] lp ON p.IdProyecto = lp.IdProyecto
                LEFT JOIN [{est_schema}].[tcLineasTrabajo] lt ON lp.IdLT = lt.IdLT
                WHERE p.Activo = 1
                ORDER BY p.Consecutivo
            """)
            proyectos_map = {}
            for pid, pcons, pnom, req, id_lt, lt_cons, lt_nom in cursor.fetchall():
                pid = int(pid)
                if pid not in proyectos_map:
                    proyectos_map[pid] = {
                        'id_proyecto': pid,
                        'consecutivo': int(pcons),
                        'nombre': pnom,
                        'requiere_sm_pn': bool(req),
                        'lineas_trabajo': [],
                        'sistemas': [],
                        'patrones': [],
                        'convenios': []
                    }
                if id_lt is not None:
                    proyectos_map[pid]['lineas_trabajo'].append({
                        'id_lt': int(id_lt),
                        'consecutivo': int(lt_cons),
                        'nombre': lt_nom
                    })

            sm_lookup = {s['id']: s for s in dm.sistemas_maestros}
            pn_lookup = {p['id']: p for p in dm.patrones_maestros}

            # Sistemas ligados a proyectos
            if scs_enabled:
                cursor.execute(f"""
                    SELECT ps.IdProyecto, ps.IdRelacion, ps.IdtdSistemasReferencia, sm.Clave, sm.Descripcion,
                           ps.IdEquipoCartera, ec.NombreSistema, COALESCE(ps.TipoAccionSM, ec.TipoAccionSM, '')
                    FROM [{est_schema}].[trProyectoSistema] ps
                    LEFT JOIN [{scs_schema}].[tdSistemasReferencia] sm ON ps.IdtdSistemasReferencia = sm.IdtdSistemasReferencia
                    LEFT JOIN [{est_schema}].[tcCarteraInversionEquipos] ec ON ps.IdEquipoCartera = ec.IdEquipoCartera
                """)
            else:
                cursor.execute(f"""
                    SELECT ps.IdProyecto, ps.IdRelacion, ps.IdtdSistemasReferencia, '' AS Clave, '' AS Descripcion,
                           ps.IdEquipoCartera, ec.NombreSistema, COALESCE(ps.TipoAccionSM, ec.TipoAccionSM, '')
                    FROM [{est_schema}].[trProyectoSistema] ps
                    LEFT JOIN [{est_schema}].[tcCarteraInversionEquipos] ec ON ps.IdEquipoCartera = ec.IdEquipoCartera
                """)
            for pid, id_rel, id_sm, sm_cl, sm_nom, id_ec, ec_nom, accion in cursor.fetchall():
                pid = int(pid)
                if pid in proyectos_map:
                    sm_meta = sm_lookup.get(int(id_sm)) if id_sm is not None else None
                    resolved_cl = sm_cl or (sm_meta['clave'] if sm_meta else '') or (f'SM-{id_sm}' if id_sm else '')
                    resolved_nom = sm_nom or (sm_meta['descripcion'] if sm_meta else '') or ec_nom or (f'SM #{id_sm}' if id_sm else '')
                    proyectos_map[pid]['sistemas'].append({
                        'id_relacion': int(id_rel),
                        'id_sm': int(id_sm) if id_sm is not None else None,
                        'clave_sm': resolved_cl,
                        'nombre_sm': resolved_nom,
                        'id_equipo_cartera': int(id_ec) if id_ec is not None else None,
                        'tipo_accion': accion
                    })

            # Patrones ligados directamente a proyectos
            if scs_enabled:
                cursor.execute(f"""
                    SELECT pp.IdProyecto, pp.IdRelacion, pp.IdPatron, pat.Clave, pat.Nombre, pp.TipoVinculo
                    FROM [{est_schema}].[trProyectoPatron] pp
                    LEFT JOIN [{scs_schema}].[tcPatrones] pat ON pp.IdPatron = pat.IdPatron
                """)
            else:
                cursor.execute(f"""
                    SELECT pp.IdProyecto, pp.IdRelacion, pp.IdPatron, '' AS Clave, '' AS Nombre, pp.TipoVinculo
                    FROM [{est_schema}].[trProyectoPatron] pp
                """)
            for pid, id_rel, id_pat, p_cl, p_nom, tipo_v in cursor.fetchall():
                pid = int(pid)
                if pid in proyectos_map:
                    pn_meta = pn_lookup.get(int(id_pat)) if id_pat is not None else None
                    proyectos_map[pid]['patrones'].append({
                        'id_relacion': int(id_rel),
                        'id_patron': int(id_pat),
                        'clave': p_cl or (pn_meta['clave'] if pn_meta else '') or f'PN-{id_pat}',
                        'nombre': p_nom or (pn_meta['nombre'] if pn_meta else '') or f'PN #{id_pat}',
                        'tipo_vinculo': tipo_v
                    })

            # Convenios ligados a proyectos
            cursor.execute(f"""
                SELECT cp.IdProyecto, c.IdConvenio, c.Folio, c.Institucion, c.Estatus
                FROM [{est_schema}].[trConvenioProyecto] cp
                INNER JOIN [{est_schema}].[tcConvenios] c ON cp.IdConvenio = c.IdConvenio
                WHERE cp.IdProyecto IS NOT NULL
            """)
            for pid, id_conv, folio, inst, est in cursor.fetchall():
                pid = int(pid)
                if pid in proyectos_map:
                    proyectos_map[pid]['convenios'].append({
                        'id_convenio': int(id_conv),
                        'folio': folio,
                        'institucion': inst,
                        'estatus': est
                    })

            conn.close()

            result = list(proyectos_map.values())
            if lt_id:
                result = [p for p in result if any(lt['id_lt'] == lt_id for lt in p['lineas_trabajo'])]
            if search:
                result = [p for p in result if search in p['nombre'].lower() or str(p['consecutivo']) == search]
            if estado == 'CON_SM_Y_PN':
                result = [p for p in result if len(p['sistemas']) > 0 and len(p['patrones']) > 0]
            elif estado == 'SOLO_SM':
                result = [p for p in result if len(p['sistemas']) > 0 and len(p['patrones']) == 0]
            elif estado == 'SOLO_PN':
                result = [p for p in result if len(p['sistemas']) == 0 and len(p['patrones']) > 0]
            elif estado == 'SIN_RELACION':
                result = [p for p in result if len(p['sistemas']) == 0 and len(p['patrones']) == 0]

            return jsonify({'total': len(result), 'proyectos': result})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/cartera', methods=['GET'])
    def get_cartera():
        try:
            scs_schema, est_schema, scs_enabled = get_schemas()
            conn = get_conn()
            ensure_seeded(conn, est_schema)
            cursor = conn.cursor()

            cursor.execute(f"""
                SELECT IdEquipoCartera, CodigoCartera, Consecutivo, NombreSistema, ISNULL(TextoSR_Excel, ''), TipoAccionSM, Observaciones
                FROM [{est_schema}].[tcCarteraInversionEquipos]
                WHERE Activo = 1
                ORDER BY Consecutivo
            """)
            cartera_map = {}
            for eid, cod, cons, nom, txt_sr, acc, obs in cursor.fetchall():
                eid = int(eid)
                cartera_map[eid] = {
                    'id_equipo': eid,
                    'codigo_cartera': cod,
                    'consecutivo': int(cons),
                    'nombre_sistema': nom,
                    'texto_sr': txt_sr or '',
                    'tipo_accion': acc,
                    'observaciones': obs or '',
                    'componentes': [],
                    'sistemas_vinculados': [],
                    'patrones_proyectados': [],
                    'sugerencias_sm': []
                }

            cursor.execute(f"""
                SELECT IdEquipoCartera, Cantidad, DescripcionComponente
                FROM [{est_schema}].[tcCarteraComponentes]
                ORDER BY IdComponente
            """)
            for eid, cant, desc_c in cursor.fetchall():
                eid = int(eid)
                if eid in cartera_map:
                    cartera_map[eid]['componentes'].append({
                        'cantidad': int(cant),
                        'descripcion': desc_c
                    })

            sm_lookup = {s['id']: s for s in dm.sistemas_maestros}
            pn_lookup = {p['id']: p for p in dm.patrones_maestros}

            if scs_enabled:
                cursor.execute(f"""
                    SELECT cs.IdEquipoCartera, cs.IdtdSistemasReferencia, sm.Clave, sm.Descripcion, cs.TipoAccionSM
                    FROM [{est_schema}].[trCarteraSistema] cs
                    LEFT JOIN [{scs_schema}].[tdSistemasReferencia] sm ON cs.IdtdSistemasReferencia = sm.IdtdSistemasReferencia
                """)
            else:
                cursor.execute(f"""
                    SELECT cs.IdEquipoCartera, cs.IdtdSistemasReferencia, '' AS Clave, '' AS Descripcion, cs.TipoAccionSM
                    FROM [{est_schema}].[trCarteraSistema] cs
                """)
            for eid, id_sm, cl, nom, acc in cursor.fetchall():
                eid = int(eid)
                if eid in cartera_map and id_sm is not None:
                    sm_meta = sm_lookup.get(int(id_sm))
                    cartera_map[eid]['sistemas_vinculados'].append({
                        'id_sm': int(id_sm),
                        'clave': cl or (sm_meta['clave'] if sm_meta else '') or f'SM-{id_sm}',
                        'nombre': nom or (sm_meta['descripcion'] if sm_meta else '') or f'SM #{id_sm}',
                        'tipo_accion': acc
                    })

            if scs_enabled:
                cursor.execute(f"""
                    SELECT cp.IdEquipoCartera, cp.IdPatron, pat.Clave, pat.Nombre, cp.EstadoTrazabilidad
                    FROM [{est_schema}].[trCarteraPatron] cp
                    LEFT JOIN [{scs_schema}].[tcPatrones] pat ON cp.IdPatron = pat.IdPatron
                """)
            else:
                cursor.execute(f"""
                    SELECT cp.IdEquipoCartera, cp.IdPatron, '' AS Clave, '' AS Nombre, cp.EstadoTrazabilidad
                    FROM [{est_schema}].[trCarteraPatron] cp
                """)
            for eid, id_pat, cl, nom, est in cursor.fetchall():
                eid = int(eid)
                if eid in cartera_map:
                    pn_meta = pn_lookup.get(int(id_pat)) if id_pat is not None else None
                    cartera_map[eid]['patrones_proyectados'].append({
                        'id_patron': int(id_pat),
                        'clave': cl or (pn_meta['clave'] if pn_meta else '') or f'PN-{id_pat}',
                        'nombre': nom or (pn_meta['nombre'] if pn_meta else '') or f'PN #{id_pat}',
                        'estado': est
                    })

            conn.close()

            # Sugerencias automáticas usando TextoSR_Excel (v2) y NombreSistema contra dm.sistemas_maestros
            sm_tokens = [(s, _tokenize(s.get('descripcion', ''))) for s in dm.sistemas_maestros]
            for item in cartera_map.values():
                if not item['sistemas_vinculados']:
                    fuente_texto = item['texto_sr'] if item['texto_sr'] else item['nombre_sistema']
                    t_car = _tokenize(fuente_texto)
                    if t_car:
                        scored = []
                        for sm_obj, t_sm in sm_tokens:
                            inter = len(t_car & t_sm)
                            if inter >= 2:
                                score = inter / max(len(t_sm), 1)
                                scored.append((score, sm_obj))
                        scored.sort(key=lambda x: x[0], reverse=True)
                        item['sugerencias_sm'] = [
                            {'id': s['id'], 'clave': s['clave'], 'descripcion': s['descripcion'], 'score': round(sc, 2)}
                            for sc, s in scored[:5]
                        ]

            return jsonify({'total': len(cartera_map), 'cartera': list(cartera_map.values())})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/convenios', methods=['GET'])
    def get_convenios():
        try:
            _, est_schema, _ = get_schemas()
            conn = get_conn()
            ensure_seeded(conn, est_schema)
            cursor = conn.cursor()

            cursor.execute(f"""
                SELECT IdConvenio, Consecutivo, Folio, Tipo, Institucion, Estatus, FechaInicio, FechaFin
                FROM [{est_schema}].[tcConvenios]
                ORDER BY Estatus, Consecutivo, Folio
            """)
            convs = {}
            for cid, cons, folio, tipo, inst, est, fini, ffin in cursor.fetchall():
                cid = int(cid)
                convs[cid] = {
                    'id_convenio': cid,
                    'consecutivo': int(cons) if cons is not None else None,
                    'folio': folio,
                    'tipo': tipo,
                    'institucion': inst,
                    'estatus': est,
                    'fecha_inicio': str(fini) if fini else '',
                    'fecha_fin': str(ffin) if ffin else '',
                    'proyectos': []
                }

            cursor.execute(f"""
                SELECT cp.IdConvenio, p.IdProyecto, p.Consecutivo, p.Nombre
                FROM [{est_schema}].[trConvenioProyecto] cp
                INNER JOIN [{est_schema}].[tcProyectos] p ON cp.IdProyecto = p.IdProyecto
            """)
            for cid, pid, pcons, pnom in cursor.fetchall():
                cid = int(cid)
                if cid in convs:
                    convs[cid]['proyectos'].append({
                        'id_proyecto': int(pid),
                        'consecutivo': int(pcons),
                        'nombre': pnom
                    })

            conn.close()
            return jsonify({'total': len(convs), 'convenios': list(convs.values())})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/catalogos', methods=['GET'])
    def get_catalogos():
        try:
            _, est_schema, _ = get_schemas()
            conn = get_conn()
            ensure_seeded(conn, est_schema)
            cursor = conn.cursor()

            cursor.execute(f"SELECT IdLT, Consecutivo, Nombre FROM [{est_schema}].[tcLineasTrabajo] WHERE Activo = 1 ORDER BY Consecutivo")
            lts = [{'id': int(r[0]), 'consecutivo': int(r[1]), 'nombre': r[2]} for r in cursor.fetchall()]

            cursor.execute(f"SELECT IdEquipoCartera, Consecutivo, NombreSistema, TipoAccionSM FROM [{est_schema}].[tcCarteraInversionEquipos] WHERE Activo = 1 ORDER BY Consecutivo")
            cartera = [{'id': int(r[0]), 'consecutivo': int(r[1]), 'nombre': r[2], 'tipo_accion': r[3]} for r in cursor.fetchall()]
            conn.close()

            return jsonify({
                'sistemas_maestros': dm.sistemas_maestros,
                'patrones_maestros': dm.patrones_maestros,
                'lineas_trabajo': lts,
                'cartera': cartera
            })
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/proyecto/<int:id_proyecto>/relaciones', methods=['POST'])
    def save_proyecto_relaciones(id_proyecto):
        """Guarda relaciones 0..N de un proyecto con SM actuales, equipos de cartera y PN (solo ADMIN)."""
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'success': False, 'error': 'Solo un administrador puede modificar relaciones de Estrategia'}), 403
        try:
            _, est_schema, _ = get_schemas()
            data = request.json or {}
            usuario = user.get('username', 'admin')
            requiere_sm_pn = 1 if data.get('requiere_sm_pn', True) else 0
            sistemas_ids = data.get('sistemas_ids') or []
            equipos_cartera_ids = data.get('equipos_cartera_ids') or []
            patrones_ids = data.get('patrones_ids') or []
            observaciones = (data.get('observaciones') or '').strip()

            conn = get_conn()
            cursor = conn.cursor()

            cursor.execute(f"UPDATE [{est_schema}].[tcProyectos] SET RequiereSMPN = ? WHERE IdProyecto = ?", (requiere_sm_pn, id_proyecto))
            cursor.execute(f"DELETE FROM [{est_schema}].[trProyectoSistema] WHERE IdProyecto = ?", (id_proyecto,))
            for sid in sistemas_ids:
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[trProyectoSistema] (IdProyecto, IdtdSistemasReferencia, Observaciones, Usuario)
                    VALUES (?, ?, ?, ?)
                """, (id_proyecto, int(sid), observaciones, usuario))
            for eid in equipos_cartera_ids:
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[trProyectoSistema] (IdProyecto, IdEquipoCartera, Observaciones, Usuario)
                    VALUES (?, ?, ?, ?)
                """, (id_proyecto, int(eid), observaciones, usuario))

            cursor.execute(f"DELETE FROM [{est_schema}].[trProyectoPatron] WHERE IdProyecto = ?", (id_proyecto,))
            for pid in patrones_ids:
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[trProyectoPatron] (IdProyecto, IdPatron, TipoVinculo, Observaciones, Usuario)
                    VALUES (?, ?, 'DIRECTO', ?, ?)
                """, (id_proyecto, int(pid), observaciones, usuario))

            registrar_bitacora(conn, est_schema, user, 'ESTRATEGIA_PROYECTO', id_proyecto, 'ACTUALIZAR', None, {
                'sistemas_ids': sistemas_ids, 'equipos_cartera_ids': equipos_cartera_ids, 'patrones_ids': patrones_ids
            })
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'id_proyecto': id_proyecto})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/cartera/<int:id_equipo>/clasificar', methods=['POST'])
    def clasificar_cartera(id_equipo):
        """Clasifica un sistema de Cartera como NUEVO_SM, REEMPLAZO_SM o MEJORA_SM y guarda sus vínculos (solo ADMIN)."""
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'success': False, 'error': 'Solo un administrador puede clasificar la Cartera'}), 403
        try:
            _, est_schema, _ = get_schemas()
            data = request.json or {}
            tipo_accion = (data.get('tipo_accion') or 'SIN_CLASIFICAR').upper()
            if tipo_accion not in ('SIN_CLASIFICAR', 'NUEVO_SM', 'REEMPLAZO_SM', 'MEJORA_SM'):
                return jsonify({'success': False, 'error': 'tipo_accion inválido'}), 400

            sistemas_ids = data.get('sistemas_ids') or []
            patrones_ids = data.get('patrones_ids') or []
            observaciones = (data.get('observaciones') or '').strip()
            usuario = user.get('username', 'admin')

            conn = get_conn()
            cursor = conn.cursor()

            cursor.execute(f"""
                UPDATE [{est_schema}].[tcCarteraInversionEquipos]
                SET TipoAccionSM = ?, Observaciones = ?
                WHERE IdEquipoCartera = ?
            """, (tipo_accion, observaciones, id_equipo))

            cursor.execute(f"DELETE FROM [{est_schema}].[trCarteraSistema] WHERE IdEquipoCartera = ?", (id_equipo,))
            if tipo_accion in ('REEMPLAZO_SM', 'MEJORA_SM'):
                for sid in sistemas_ids:
                    cursor.execute(f"""
                        INSERT INTO [{est_schema}].[trCarteraSistema] (IdEquipoCartera, IdtdSistemasReferencia, TipoAccionSM, Observaciones, Usuario)
                        VALUES (?, ?, ?, ?, ?)
                    """, (id_equipo, int(sid), tipo_accion, observaciones, usuario))

            cursor.execute(f"DELETE FROM [{est_schema}].[trCarteraPatron] WHERE IdEquipoCartera = ?", (id_equipo,))
            for pid in patrones_ids:
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[trCarteraPatron] (IdEquipoCartera, IdPatron, EstadoTrazabilidad, Observaciones, Usuario)
                    VALUES (?, ?, 'PROYECTADO', ?, ?)
                """, (id_equipo, int(pid), observaciones, usuario))

            registrar_bitacora(conn, est_schema, user, 'ESTRATEGIA_CARTERA', id_equipo, 'CLASIFICAR', None, {
                'tipo_accion': tipo_accion, 'sistemas_ids': sistemas_ids, 'patrones_ids': patrones_ids
            })
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'id_equipo': id_equipo, 'tipo_accion': tipo_accion})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/convenio/<int:id_convenio>/relaciones', methods=['POST'])
    def save_convenio_relaciones(id_convenio):
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'success': False, 'error': 'Solo un administrador puede ligar convenios'}), 403
        try:
            _, est_schema, _ = get_schemas()
            data = request.json or {}
            proyectos_ids = data.get('proyectos_ids') or []
            usuario = user.get('username', 'admin')

            conn = get_conn()
            cursor = conn.cursor()
            cursor.execute(f"DELETE FROM [{est_schema}].[trConvenioProyecto] WHERE IdConvenio = ?", (id_convenio,))
            for pid in proyectos_ids:
                cursor.execute(f"""
                    INSERT INTO [{est_schema}].[trConvenioProyecto] (IdConvenio, IdProyecto, Usuario)
                    VALUES (?, ?, ?)
                """, (id_convenio, int(pid), usuario))
            registrar_bitacora(conn, est_schema, user, 'ESTRATEGIA_CONVENIO', id_convenio, 'ACTUALIZAR', None, {'proyectos_ids': proyectos_ids})
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'id_convenio': id_convenio})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/importar-excel', methods=['POST'])
    def importar_excel():
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'success': False, 'error': 'Solo un administrador puede importar Excel de Estrategia'}), 403
        try:
            _, est_schema, _ = get_schemas()
            if 'file' in request.files and request.files['file'].filename:
                file_bytes = io.BytesIO(request.files['file'].read())
                parsed = parse_estrategia_excel(file_bytes)
            else:
                parsed = parse_estrategia_excel(DEFAULT_EXCEL_PATH)

            conn = get_conn()
            stats = sync_estrategia_to_sql(conn, parsed, schema=est_schema)
            registrar_bitacora(conn, est_schema, user, 'ESTRATEGIA_EXCEL', 'CARGA_MASIVA', 'IMPORTAR', None, stats)
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'stats': stats})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/exportar-excel', methods=['GET'])
    def exportar_excel():
        try:
            scs_schema, est_schema, scs_enabled = get_schemas()
            conn = get_conn()
            sm_lookup = {s['id']: s for s in dm.sistemas_maestros}
            pn_lookup = {p['id']: p for p in dm.patrones_maestros}
            buf = export_estrategia_to_excel(
                conn, schema=est_schema, scs_schema=scs_schema,
                scs_admin_enabled=scs_enabled, sm_lookup=sm_lookup, pn_lookup=pn_lookup
            )
            conn.close()
            return send_file(
                buf,
                mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                as_attachment=True,
                download_name='Estrategia_Relaciones_CENAM_2026.xlsx'
            )
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    return bp
