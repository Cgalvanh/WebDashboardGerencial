import os
import sys
import json
import datetime
import collections
import pandas as pd
import numpy as np

TZ_UTC6 = datetime.timezone(datetime.timedelta(hours=-6))

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from sql_connector import SQLServerConnector

LOCAL_EXCEL = os.path.join(BASE_DIR, 'data', 'Relacion_Servicios_Sistemas.xlsx')
FALLBACK_EXCEL = os.path.abspath(os.path.join(BASE_DIR, '../../Relacion Servicios Sistemas.xlsm'))
EXCEL_PATH = LOCAL_EXCEL if os.path.exists(LOCAL_EXCEL) else FALLBACK_EXCEL

class DataManager:
    def __init__(self, excel_path=EXCEL_PATH):
        self.excel_path = excel_path
        self.sql_conn = SQLServerConnector()
        self.is_sql_live = False
        
        # 1. Catálogos auxiliares provenientes EXCLUSIVAMENTE de Excel
        self.excel_divisiones_map = {}  # DivisionCode (ej. '740') -> 'Dimensional'
        self.excel_laboratorios_map = {} # LabCode (ej. 'D014A') -> 'Micrometrología'
        self.excel_pn_map = {}           # Codigo PN (ej. 'CNM-PNM-01') -> {'nombre': ..., 'custodio': ...}
        
        # 2. Estructuras de relaciones desde SQL Server
        self.service_to_systems = {}        # CIS -> list of {id, nombre, clave_sm}
        self.service_to_direct_pn = {}      # CIS -> list of {codigo, nombre, custodio}
        self.service_to_via_system_pn = {}  # CIS -> list of {codigo, nombre, custodio, via_sistema}
        self.system_to_pn = {}              # SistemaKey -> list of {codigo, nombre}
        self.pn_catalog = {}                # Codigo PN -> {codigo, nombre, custodio}
        self.sistemas_catalog = {}          # Clave/Nombre Sistema -> {nombre, clave_sm, direccion, pns}
        self.div_to_labs_map = collections.defaultdict(set)
        
        # 3. Transacciones completas (100% SQL Server)
        self.transacciones_df = None
        self.last_loaded_time = None

        # 4. Estructuras de relaciones M-M Maestro (vSistemaPatron)
        self.mm_sistemas_dict = {}
        self.mm_pns_dict = {}
        self.mm_relaciones_list = []
        self.mm_dir_matrix = collections.defaultdict(lambda: collections.defaultdict(int))
        self.mm_kpis = {}

        # 5. Estructuras de sectores atendidos (vServicioSector)
        self.cis_to_sectores_map = collections.defaultdict(list)
        self.df_servicio_sector = None

        # 6. Catálogo Maestro de Asignaciones y Auditoría
        self.sistemas_maestros = []          # List of {id, clave, descripcion, direccion}
        self.patrones_maestros = []          # List of {id, clave, nombre, direccion}
        self.sistemas_activos_ids = set()
        self.sistemas_activos_claves = set()
        self.sistemas_activos_nombres = set()
        self.patrones_activos_ids = set()
        self.patrones_activos_claves = set()
        self.patrones_activos_nombres = set()
        self.catalogo_servicios_dict = {}    # IdCServ -> dict with complete info
        self.catalogo_servicios_list = []    # List of all services in catalog
        self.catalogo_kpis = {}
        
        # Inicialización
        self.load_auxiliary_excel_catalogs()
        self.load_from_sql_server()

    def reload_from_db(self):
        """Fuerza la recarga en caliente de las transacciones y relaciones desde SQL Server."""
        print("[*] Forzando recarga de datos en caliente desde SQL Server...")
        self.load_from_sql_server()
        return True

    def refresh_if_needed(self, max_age_seconds=180):
        """Verifica la antigüedad de los datos en memoria; si supera el TTL, recarga automáticamente."""
        if not self.sql_conn.config.get('scs_admin_enabled', True):
            return
        if self.last_loaded_time is None:
            self.load_from_sql_server()
            return
        now_utc6 = datetime.datetime.now(TZ_UTC6)
        elapsed = (now_utc6 - self.last_loaded_time).total_seconds()
        if elapsed > max_age_seconds:
            print(f"[*] Caché expirada ({int(elapsed)}s > {max_age_seconds}s). Auto-sincronizando con SQL Server...")
            self.load_from_sql_server()

    def load_auxiliary_excel_catalogs(self):
        """
        Carga únicamente los catálogos descriptivos desde Excel para los datos
        que no están en SQL Server (Nombres de división, nombres de laboratorios y descripción de PN).
        """
        if not os.path.exists(self.excel_path):
            print(f"[!] Archivo Excel auxiliar no encontrado en: {self.excel_path}")
            return
            
        try:
            xl = pd.ExcelFile(self.excel_path)
            
            # Hoja 'Divisiones'
            if 'Divisiones' in xl.sheet_names:
                df_div = xl.parse('Divisiones').fillna('')
                for _, row in df_div.iterrows():
                    code = str(row.get('Division', '')).strip()
                    nombre = str(row.get('NombreDir', '')).strip()
                    if code and nombre:
                        self.excel_divisiones_map[code] = nombre

            # Hoja 'laboratorios'
            if 'laboratorios' in xl.sheet_names:
                df_lab = xl.parse('laboratorios').fillna('')
                for _, row in df_lab.iterrows():
                    code = str(row.get('field_1', '')).strip()
                    nombre = str(row.get('field_2', '')).strip()
                    if code and nombre:
                        self.excel_laboratorios_map[code] = nombre

            # Hoja 'ListaPN'
            if 'ListaPN' in xl.sheet_names:
                df_pn = xl.parse('ListaPN').fillna('')
                for _, row in df_pn.iterrows():
                    cod = str(row.get('field_2', '')).strip()
                    nom = str(row.get('field_3', '')).strip()
                    cust = str(row.get('field_4', 'CENAM')).strip()
                    if cod:
                        self.excel_pn_map[cod] = {
                            'codigo': cod,
                            'nombre': nom if nom else cod,
                            'custodio': cust
                        }

            print(f"[*] Catálogos auxiliares cargados de Excel: {len(self.excel_divisiones_map)} divisiones, {len(self.excel_laboratorios_map)} laboratorios, {len(self.excel_pn_map)} descripciones de PN.")
        except Exception as e:
            print(f"[!] Error leyendo catálogos de Excel: {e}")

    def load_backup_sm_pn_catalogs(self):
        """
        Carga Cat_tdSistemasReferencia y Cat_tcPatrones desde el respaldo local
        'SistemasServicios_PN_SQL 1.xlsx' cuando SCSAdmin no está disponible.
        """
        candidates = [
            os.path.abspath(os.path.join(BASE_DIR, '..', 'SistemasServicios_PN_SQL 1.xlsx')),
            os.path.join(BASE_DIR, 'data', 'SistemasServicios_PN_SQL 1.xlsx')
        ]
        backup_path = next((p for p in candidates if os.path.exists(p)), None)
        if not backup_path:
            print("[!] Respaldo SistemasServicios_PN_SQL 1.xlsx no encontrado.")
            return False

        try:
            xl = pd.ExcelFile(backup_path)
            if 'Cat_tdSistemasReferencia' in xl.sheet_names:
                df_sm = xl.parse('Cat_tdSistemasReferencia').fillna('')
                sistemas = []
                for _, row in df_sm.iterrows():
                    activo = str(row.get('Activo', '1')).strip().lower()
                    if activo not in ('1', 'true', '1.0', 'si', 'sí'):
                        continue
                    id_sm = row.get('IdtdSistemasReferencia')
                    if id_sm == '' or id_sm is None:
                        continue
                    sistemas.append({
                        'id': int(float(id_sm)),
                        'clave': str(row.get('Clave', '')).strip(),
                        'descripcion': str(row.get('Descripcion', '')).strip(),
                        'direccion': str(row.get('Direccion', '') or row.get('Area', '')).strip()
                    })
                sistemas.sort(key=lambda x: x['descripcion'])
                self.sistemas_maestros = sistemas
                self.sistemas_activos_ids = set(s['id'] for s in sistemas)
                self.sistemas_activos_claves = set(s['clave'].lower() for s in sistemas if s['clave'])
                self.sistemas_activos_nombres = set(s['descripcion'].lower() for s in sistemas if s['descripcion'])

            if 'Cat_tcPatrones' in xl.sheet_names:
                df_pn = xl.parse('Cat_tcPatrones').fillna('')
                patrones = []
                for _, row in df_pn.iterrows():
                    estado = str(row.get('IdEstado', '1')).strip()
                    if estado not in ('1', '1.0'):
                        continue
                    id_pn = row.get('IdPatron')
                    if id_pn == '' or id_pn is None:
                        continue
                    patrones.append({
                        'id': int(float(id_pn)),
                        'clave': str(row.get('Clave', '')).strip(),
                        'nombre': str(row.get('Nombre', '')).strip(),
                        'direccion': str(row.get('Direccion', '') or row.get('Area', '')).strip()
                    })
                patrones.sort(key=lambda x: x['clave'])
                self.patrones_maestros = patrones
                self.patrones_activos_ids = set(p['id'] for p in patrones)
                self.patrones_activos_claves = set(p['clave'].lower() for p in patrones if p['clave'])
                self.patrones_activos_nombres = set(p['nombre'].lower() for p in patrones if p['nombre'])

            if 'Matriz_Relacion_SQL' in xl.sheet_names:
                df_mat = xl.parse('Matriz_Relacion_SQL').fillna('')
                sm_lookup = {s['id']: s for s in self.sistemas_maestros}
                pn_lookup = {p['id']: p for p in self.patrones_maestros}
                self.service_to_systems = {}
                self.service_to_direct_pn = {}
                for _, row in df_mat.iterrows():
                    cis = str(row.get('CIS', '')).strip()
                    if not cis:
                        continue
                    parts = cis.split('-')
                    div_code = parts[0].strip() if len(parts) > 0 else ''
                    lab_code = parts[1].strip() if len(parts) > 1 else ''
                    if div_code and lab_code:
                        self.div_to_labs_map[div_code].add(lab_code)

                    id_sm_raw = row.get('IdtdSistemasReferencia', '')
                    if id_sm_raw != '' and str(id_sm_raw).replace('.', '', 1).isdigit():
                        sid = int(float(id_sm_raw))
                        sm_m = sm_lookup.get(sid, {'id': sid, 'clave': '', 'descripcion': str(row.get('Sistema_Referencia_SQL', '')).strip()})
                        self.service_to_systems.setdefault(cis, [])
                        if not any(x['id'] == sid for x in self.service_to_systems[cis]):
                            self.service_to_systems[cis].append({
                                'id': sid,
                                'nombre': sm_m.get('descripcion', ''),
                                'clave_sm': sm_m.get('clave', '')
                            })

                    id_pn_raw = row.get('IdPatron', '')
                    if id_pn_raw != '' and str(id_pn_raw).replace('.', '', 1).isdigit():
                        pid = int(float(id_pn_raw))
                        pn_m = pn_lookup.get(pid, {'id': pid, 'clave': str(row.get('Clave_Patron', '')).strip(), 'nombre': str(row.get('Nombre_Patron_SQL', '')).strip()})
                        self.service_to_direct_pn.setdefault(cis, [])
                        if not any(x['codigo'] == pn_m.get('clave', '') for x in self.service_to_direct_pn[cis]):
                            self.service_to_direct_pn[cis].append({
                                'id': pid,
                                'codigo': pn_m.get('clave', ''),
                                'nombre': pn_m.get('nombre', ''),
                                'custodio': 'CENAM'
                            })

            print(f"[*] Catálogos de respaldo cargados: {len(self.sistemas_maestros)} SM, {len(self.patrones_maestros)} PN, {len(self.service_to_systems)} CIS con SM, {len(self.service_to_direct_pn)} CIS con PN.")
            return True
        except Exception as e:
            print(f"[!] Error leyendo respaldo SistemasServicios_PN_SQL 1.xlsx: {e}")
            return False

    def load_from_sql_server(self):
        """
        Consulta en vivo SQL Server usando database/schema configurados en sql_conn.
        Si scs_admin_enabled=False, omite [SCSAdmin] y carga catálogos SM/PN desde respaldo Excel.
        """
        if not self.sql_conn.config.get('scs_admin_enabled', True):
            print("[*] Modo independiente activo (SCS_ADMIN_ENABLED=false): cargando catálogos SM/PN desde respaldo local.")
            self.load_backup_sm_pn_catalogs()
            self.is_sql_live = False
            self.transacciones_df = pd.DataFrame()
            self.last_loaded_time = datetime.datetime.now(TZ_UTC6)
            return

        db = self.sql_conn.config.get('database', 'SCS_NP').strip()
        sc = self.sql_conn.config.get('schema', 'SCSAdmin').strip()
        try:
            import pyodbc
            conn_str = self.sql_conn.get_connection_string()
            print(f"[*] Conectando a SQL Server [{self.sql_conn.config['server']}].[{db}]...")
            conn = pyodbc.connect(conn_str, timeout=12)
            cursor = conn.cursor()
            
            # 0. Leer Catálogo Maestro de Sistemas y Patrones (REGLA: Solo Activo=1 e IdEstado=1)
            print("[*] Consultando Catálogos Maestros filtrando Sistemas con Activo=1 y Patrones con IdEstado=1...")
            cursor.execute(f"SELECT IdtdSistemasReferencia, ISNULL(Clave, '') AS Clave, ISNULL(Descripcion, '') AS Descripcion, ISNULL(Direccion, Area) AS Direccion FROM [{db}].[{sc}].[tdSistemasReferencia] WHERE Activo = 1 ORDER BY Descripcion")
            self.sistemas_maestros = [{'id': int(r[0]), 'clave': str(r[1]).strip(), 'descripcion': str(r[2]).strip(), 'direccion': str(r[3]).strip() if r[3] else ''} for r in cursor.fetchall()]

            cursor.execute(f"SELECT IdPatron, ISNULL(Clave, '') AS Clave, ISNULL(Nombre, '') AS Nombre, Direccion FROM [{db}].[{sc}].[tcPatrones] WHERE IdEstado = 1 ORDER BY Clave")
            self.patrones_maestros = [{'id': int(r[0]), 'clave': str(r[1]).strip(), 'nombre': str(r[2]).strip(), 'direccion': str(r[3]).strip() if r[3] else ''} for r in cursor.fetchall()]
            
            # Conjuntos de búsqueda rápida para validación de relaciones activas
            self.sistemas_activos_ids = set(s['id'] for s in self.sistemas_maestros)
            self.sistemas_activos_claves = set(s['clave'].strip().lower() for s in self.sistemas_maestros if s['clave'])
            self.sistemas_activos_nombres = set(s['descripcion'].strip().lower() for s in self.sistemas_maestros if s['descripcion'])

            self.patrones_activos_ids = set(p['id'] for p in self.patrones_maestros)
            self.patrones_activos_claves = set(p['clave'].strip().lower() for p in self.patrones_maestros if p['clave'])
            self.patrones_activos_nombres = set(p['nombre'].strip().lower() for p in self.patrones_maestros if p['nombre'])
            
            print(f"[*] Maestros activos cargados: {len(self.sistemas_maestros)} Sistemas (Activo=1), {len(self.patrones_maestros)} Patrones (IdEstado=1).")

            # 1. Leer vServicioSistemaPatron
            print(f"[*] Consultando [{sc}].[vServicioSistemaPatron]...")
            cursor.execute(f"SELECT * FROM [{db}].[{sc}].[vServicioSistemaPatron]")
            cols_sp = [c[0] for c in cursor.description]
            rows_sp = cursor.fetchall()
            df_sp = pd.DataFrame.from_records(rows_sp, columns=cols_sp)
            print(f"[*] Relaciones obtenidas: {len(df_sp)} filas.")
            
            self.process_sql_relations(df_sp, cols_sp)

            # 2. Leer vServicios700v2 (cruzando CIS con tdCotizaciones y usando Entregable para estadísticas mensuales)
            # Excluir cancelados (EstadoCert <> 'CA') según regla de negocio
            print(f"[*] Consultando [{sc}].[vServicios700v2]...")
            cols_serv = [
                'Servicio', 'CIS', 'Codigo', 'Descripcion', 'IdArea', 'Laboratorio', 
                'Tipo', 'PrecioUnitario', 'Cantidad', 'Subtotal', 'IdMon',
                'Entregable', 'FechaRecepcion', 'FechaEmision',
                'Origen', 'Secundario', 'EstadoCert'
            ]
            query_serv = f"""
            SELECT 
                v2.Servicio, 
                ISNULL(coti.CIS, '') AS CIS, 
                v2.Codigo,
                v2.Descripcion, 
                v2.IdArea, 
                v2.Laboratorio, 
                v2.Tipo, 
                v2.PrecioUnitario, 
                v2.Cantidad, 
                v2.Subtotal, 
                v2.IdMon,
                v2.Entregable, 
                v2.FechaRecepcion, 
                v2.FechaEmision,
                v2.Origen,
                v2.Secundario,
                v2.EstadoCert
            FROM [{db}].[{sc}].[vServicios700v2] v2
            LEFT JOIN [{db}].[{sc}].[ProgramacionServicio] ps ON v2.IdServ = ps.IdServ
            LEFT JOIN [{db}].[{sc}].[ProgServiciosCal] psc ON ps.IdProgSer = psc.IdProgSer AND ps.PartidaP = psc.PartidaP AND ps.NoProgramacion = psc.NoProgramacion
            LEFT JOIN [{db}].[{sc}].[tdCotizaciones] coti ON psc.IdCoti = coti.IdCoti AND psc.Partida = coti.Partida
            WHERE v2.Entregable >= '2020-01-01' 
              AND v2.Subtotal >= 0
              AND ISNULL(v2.EstadoCert, '') <> 'CA'
            ORDER BY v2.Entregable DESC
            """
            cursor.execute(query_serv)
            rows_serv = cursor.fetchall()
            df_serv = pd.DataFrame.from_records(rows_serv, columns=cols_serv)
            print(f"[*] Servicios entregados válidos obtenidos de vServicios700v2: {len(df_serv)} registros (excluyendo cancelados CA).")

            # 3. Leer vSistemaPatron (Relaciones Maestras M-M Sistemas-Patrones)
            print(f"[*] Consultando [{sc}].[vSistemaPatron]...")
            cursor.execute(f"SELECT * FROM [{db}].[{sc}].[vSistemaPatron]")
            cols_mm = [c[0] for c in cursor.description]
            rows_mm = cursor.fetchall()
            df_mm = pd.DataFrame.from_records(rows_mm, columns=cols_mm)

            # 4. Leer vServicioSector (Asignación de CIS a Sectores Industriales/Sociales)
            print(f"[*] Consultando [{sc}].[vServicioSector]...")
            cursor.execute(f"SELECT * FROM [{db}].[{sc}].[vServicioSector]")
            cols_sec = [c[0] for c in cursor.description]
            rows_sec = cursor.fetchall()
            df_sec = pd.DataFrame.from_records(rows_sec, columns=cols_sec)
            conn.close()
            print(f"[*] Asignaciones de Sector obtenidas: {len(df_sec)} filas.")

            self.process_sql_services(df_serv)
            self.enrich_catalog_with_demand()
            self.process_sistema_patron_mm(df_mm)
            self.process_servicio_sector(df_sec)
            self.is_sql_live = True
            utc_minus_6 = datetime.timezone(datetime.timedelta(hours=-6))
            self.last_loaded_time = datetime.datetime.now(utc_minus_6)
            print(f"[*] ¡Motor analítico sincronizado con SQL Server a las {self.last_loaded_time.strftime('%H:%M:%S UTC-6')}!")
        except Exception as e:
            print(f"[!] Error conectando o leyendo SQL Server: {e}")
            self.is_sql_live = False
            # Intentar cargar cache local offline de vServicioSector si existe
            offline_json = os.path.join(BASE_DIR, 'data', 'vServicioSector.json')
            if os.path.exists(offline_json):
                try:
                    df_sec_offline = pd.read_json(offline_json)
                    self.process_servicio_sector(df_sec_offline)
                    print(f"[*] Cargado cache offline de vServicioSector desde {offline_json}")
                except Exception as ex:
                    print(f"[!] Error cargando cache offline de sectores: {ex}")

    def process_sql_relations(self, df_sp, cols_sp):
        """Procesa vServicioSistemaPatron para mapear sistemas y patrones por CIS y armar el catálogo completo de auditoría."""
        col_cis = cols_sp[0]        # CIS
        col_desc = cols_sp[1]       # Descripcion
        col_tipo = cols_sp[2]       # Tipo Servicio
        col_sis_ref = cols_sp[3]    # Clave Sistema Referencia
        col_sis_desc = cols_sp[4]   # Descripción Sistema Referencia
        col_pn_sis = cols_sp[5]     # Clave Patrón Sistema (Vía Sistema)
        col_pn_serv = cols_sp[6]    # Clave Patrón Servicio (Directo)
        col_idcserv = cols_sp[7] if len(cols_sp) > 7 else None   # IdCServ
        col_idsis = cols_sp[8] if len(cols_sp) > 8 else None     # IdtdSistemaReferencia

        self.service_to_systems = {}
        self.service_to_direct_pn = {}
        self.service_to_via_system_pn = {}
        self.system_to_pn = {}
        self.pn_catalog = {}
        self.sistemas_catalog = {}
        self.catalogo_servicios_dict = {}

        for _, row in df_sp.iterrows():
            cis = str(row[col_cis]).strip() if pd.notna(row[col_cis]) and str(row[col_cis]).strip() not in ['', 'None', 'nan', 'NULL'] else ''
            if not cis: continue

            # Extraer división y laboratorio del CIS o de las columnas
            parts = cis.split('-')
            div_code = parts[0].strip() if len(parts) > 0 else ''
            lab_code = parts[1].strip() if len(parts) > 1 else ''
            clave_serv = parts[2].strip() if len(parts) > 2 else ''

            desc_serv = str(row[col_desc]).strip() if pd.notna(row[col_desc]) else ''
            tipo_serv = str(row[col_tipo]).strip() if pd.notna(row[col_tipo]) else 'Calibración'

            # Sistema de Referencia
            sis_nombre = str(row[col_sis_desc]).strip() if pd.notna(row[col_sis_desc]) and str(row[col_sis_desc]).strip() not in ['', 'None', 'nan', 'NULL'] else ''
            sis_clave = str(row[col_sis_ref]).strip() if pd.notna(row[col_sis_ref]) and str(row[col_sis_ref]).strip() not in ['', 'None', 'nan', 'NULL'] else ''
            id_sis = int(row[col_idsis]) if col_idsis and pd.notna(row[col_idsis]) and str(row[col_idsis]).isdigit() else None
            id_cserv = int(row[col_idcserv]) if col_idcserv and pd.notna(row[col_idcserv]) and str(row[col_idcserv]).isdigit() else None

            # Patrones
            pn_sis_code = str(row[col_pn_sis]).strip() if pd.notna(row[col_pn_sis]) and str(row[col_pn_sis]).strip() not in ['', 'None', 'nan', 'NULL'] else ''
            pn_serv_code = str(row[col_pn_serv]).strip() if pd.notna(row[col_pn_serv]) and str(row[col_pn_serv]).strip() not in ['', 'None', 'nan', 'NULL'] else ''

            # Validar si el Sistema de Referencia está Activo (Activo = 1)
            sis_es_activo = False
            if sis_nombre or sis_clave or id_sis:
                if self.sistemas_activos_ids or self.sistemas_activos_claves or self.sistemas_activos_nombres:
                    if id_sis and id_sis in self.sistemas_activos_ids:
                        sis_es_activo = True
                    elif sis_clave and sis_clave.strip().lower() in self.sistemas_activos_claves:
                        sis_es_activo = True
                    elif sis_nombre and sis_nombre.strip().lower() in self.sistemas_activos_nombres:
                        sis_es_activo = True
                else:
                    sis_es_activo = True

            # Validar si el Patrón Nacional Vía Sistema está Activo (IdEstado = 1)
            pn_sis_es_activo = False
            if pn_sis_code:
                if self.patrones_activos_claves:
                    if pn_sis_code.strip().lower() in self.patrones_activos_claves:
                        pn_sis_es_activo = True
                else:
                    pn_sis_es_activo = True

            # Validar si el Patrón Nacional Directo está Activo (IdEstado = 1)
            pn_serv_es_activo = False
            if pn_serv_code:
                if self.patrones_activos_claves:
                    if pn_serv_code.strip().lower() in self.patrones_activos_claves:
                        pn_serv_es_activo = True
                else:
                    pn_serv_es_activo = True

            # Registrar Sistema si existe y está activo
            if sis_es_activo and (sis_nombre or sis_clave):
                sis_id_str = sis_nombre if sis_nombre else sis_clave
                if sis_id_str not in self.sistemas_catalog:
                    self.sistemas_catalog[sis_id_str] = {
                        'id': id_sis,
                        'nombre': sis_nombre if sis_nombre else sis_clave,
                        'clave_sm': sis_clave,
                        'pns': set()
                    }
                if pn_sis_code and pn_sis_es_activo:
                    self.sistemas_catalog[sis_id_str]['pns'].add(pn_sis_code)

                if cis not in self.service_to_systems:
                    self.service_to_systems[cis] = []
                if not any(s['nombre'] == sis_nombre for s in self.service_to_systems[cis]):
                    self.service_to_systems[cis].append({
                        'id': id_sis if id_sis else sis_id_str,
                        'nombre': sis_nombre if sis_nombre else sis_clave,
                        'clave_sm': sis_clave
                    })

            # Registrar Patrón Vía Sistema si tanto sistema como patrón están activos
            if sis_es_activo and pn_sis_es_activo and pn_sis_code:
                pn_meta = self.excel_pn_map.get(pn_sis_code, {
                    'codigo': pn_sis_code,
                    'nombre': f"Patrón Nacional {pn_sis_code}",
                    'custodio': 'CENAM'
                })
                self.pn_catalog[pn_sis_code] = pn_meta

                if cis not in self.service_to_via_system_pn:
                    self.service_to_via_system_pn[cis] = []
                if not any(p['codigo'] == pn_sis_code for p in self.service_to_via_system_pn[cis]):
                    self.service_to_via_system_pn[cis].append({
                        **pn_meta,
                        'via_sistema': sis_nombre
                    })

            # Registrar Patrón Directo si está activo (IdEstado = 1)
            if pn_serv_es_activo and pn_serv_code:
                pn_meta = self.excel_pn_map.get(pn_serv_code, {
                    'codigo': pn_serv_code,
                    'nombre': f"Patrón Nacional {pn_serv_code}",
                    'custodio': 'CENAM'
                })
                self.pn_catalog[pn_serv_code] = pn_meta

                if cis not in self.service_to_direct_pn:
                    self.service_to_direct_pn[cis] = []
                if not any(p['codigo'] == pn_serv_code for p in self.service_to_direct_pn[cis]):
                    self.service_to_direct_pn[cis].append(pn_meta)

            # Poblar Catálogo Maestro de Asignaciones (Indexado por IdCServ o CIS)
            cserv_key = id_cserv if id_cserv else cis
            nom_div = self.excel_divisiones_map.get(div_code, f"Dirección {div_code}" if div_code else 'General')
            nom_lab = self.excel_laboratorios_map.get(lab_code, lab_code if lab_code else 'Laboratorio General')
            grupo_id, grupo_titulo = self.get_grupo_area(div_code)

            if cserv_key not in self.catalogo_servicios_dict:
                self.catalogo_servicios_dict[cserv_key] = {
                    'id_cserv': id_cserv,
                    'cis': cis,
                    'descripcion': desc_serv,
                    'tipo_servicio': tipo_serv,
                    'division': div_code,
                    'nombre_division': nom_div,
                    'grupo_area_id': grupo_id,
                    'grupo_area_titulo': grupo_titulo,
                    'laboratorio': lab_code,
                    'nombre_lab': nom_lab,
                    'clave_serv': clave_serv,
                    'sistemas': {}, # id_sis -> {id, clave, descripcion}
                    'patrones_directos': {}, # clave -> {codigo, nombre, custodio}
                    'patrones_via_sistema': {}, # clave -> {codigo, nombre, custodio, via_sistema}
                    'total_entregados_historico': 0,
                    'ingresos_historico': 0.0
                }

            if sis_es_activo and (sis_nombre or sis_clave or id_sis):
                sk = id_sis if id_sis else (sis_clave if sis_clave else sis_nombre)
                self.catalogo_servicios_dict[cserv_key]['sistemas'][sk] = {
                    'id': id_sis,
                    'clave': sis_clave,
                    'descripcion': sis_nombre if sis_nombre else sis_clave
                }

            if pn_serv_es_activo and pn_serv_code:
                pn_meta = self.excel_pn_map.get(pn_serv_code, {'codigo': pn_serv_code, 'nombre': f"Patrón Nacional {pn_serv_code}", 'custodio': 'CENAM'})
                self.catalogo_servicios_dict[cserv_key]['patrones_directos'][pn_serv_code] = pn_meta

            if sis_es_activo and pn_sis_es_activo and pn_sis_code:
                pn_meta = self.excel_pn_map.get(pn_sis_code, {'codigo': pn_sis_code, 'nombre': f"Patrón Nacional {pn_sis_code}", 'custodio': 'CENAM'})
                self.catalogo_servicios_dict[cserv_key]['patrones_via_sistema'][pn_sis_code] = {
                    **pn_meta,
                    'via_sistema': sis_nombre
                }

        # Finalizar clasificación de estados de calidad para el catálogo
        self.catalogo_servicios_list = []
        tot_comp = 0
        tot_solo_sis = 0
        tot_solo_pn = 0
        tot_huerfano = 0

        for item in self.catalogo_servicios_dict.values():
            has_sis = len(item['sistemas']) > 0
            has_pn_dir = len(item['patrones_directos']) > 0
            has_pn_sis = len(item['patrones_via_sistema']) > 0
            has_any_pn = has_pn_dir or has_pn_sis

            if has_sis and has_any_pn:
                item['estado_calidad'] = 'COMPLETO'
                tot_comp += 1
            elif has_sis:
                item['estado_calidad'] = 'SOLO_SISTEMA'
                tot_solo_sis += 1
            elif has_pn_dir:
                item['estado_calidad'] = 'SOLO_PATRON'
                tot_solo_pn += 1
            else:
                item['estado_calidad'] = 'HUERFANO'
                tot_huerfano += 1

            self.catalogo_servicios_list.append(item)

        total_cat = len(self.catalogo_servicios_list)
        pct_cobertura = round((tot_comp / total_cat * 100.0), 1) if total_cat > 0 else 0.0
        pct_sin_asig = round((tot_huerfano / total_cat * 100.0), 1) if total_cat > 0 else 0.0

        self.catalogo_kpis = {
            'total_servicios': total_cat,
            'sm_pn': tot_comp,
            'pct_sm_pn': pct_cobertura,
            'sm_o_pn': tot_solo_sis + tot_solo_pn,
            'solo_sm': tot_solo_sis,
            'solo_pn': tot_solo_pn,
            'sin_asignar': tot_huerfano,
            'pct_sin_asignar': pct_sin_asig,
            # Compatibilidad
            'completos': tot_comp,
            'pct_completos': pct_cobertura,
            'solo_sistema': tot_solo_sis,
            'solo_patron': tot_solo_pn,
            'huerfanos': tot_huerfano,
            'pct_huerfanos': pct_sin_asig,
            'total_sistemas_maestros': len(self.sistemas_maestros),
            'total_patrones_maestros': len(self.patrones_maestros)
        }
        print(f"[*] Catálogo de auditoría procesado: {total_cat} servicios ({tot_comp} SM+PN, {tot_solo_sis} solo SM, {tot_solo_pn} solo PN, {tot_huerfano} sin asignar).")

    def get_grupo_area(self, div_code):
        """Agrupa las áreas/direcciones en 400's, 500's, 600's, 700's, 800's."""
        c = str(div_code).strip()
        if c.startswith('4'):
            return "400's", "Direcciones Serie 400 (Metrología Eléctrica)"
        elif c.startswith('5'):
            return "500's", "Direcciones Serie 500 (Metrología Física)"
        elif c.startswith('6'):
            return "600's", "Direcciones Serie 600 (Metrología de Materiales)"
        elif c.startswith('7'):
            return "700's", "Direcciones Serie 700 (Metrología Mecánica)"
        elif c.startswith('8'):
            return "800's", "Direcciones Serie 800 (Apoyo Tecnológico)"
        return "Otras", "Otras Direcciones"

    def process_sql_services(self, df_serv):
        """
        Transforma las filas de vServicios700v2 en transacciones enriquecidas.
        La fecha base del servicio para la elaboración de estadísticas mensuales es Entregable.
        Aplica la regla de negocio de moneda:
        - Si IdMon == 1: Ingreso = Subtotal (Pesos MXN).
        - Si IdMon == 2: Ingreso = Subtotal * 18 (Dólares convertidos a MXN).
        """
        transacciones = []
        self.div_to_labs_map = collections.defaultdict(set)

        for idx, row in df_serv.iterrows():
            cis_raw = str(row['CIS']).strip() if pd.notna(row['CIS']) and str(row['CIS']).strip() not in ['', 'None', 'nan', 'NULL'] else ''
            if not cis_raw:
                cod = str(row.get('Codigo', '')).strip() if pd.notna(row.get('Codigo')) and str(row.get('Codigo')).strip() not in ['', 'None', 'nan', 'NULL'] else ''
                area = str(row.get('IdArea', '')).strip() if pd.notna(row.get('IdArea')) and str(row.get('IdArea')).strip() not in ['', 'None', 'nan', 'NULL'] else ''
                if area and cod:
                    cis = f"{area}-{cod}"
                elif cod:
                    cis = cod
                else:
                    cis = str(row['Servicio']).strip()
            else:
                cis = cis_raw

            sistemas = self.service_to_systems.get(cis, [])
            pns_dir = self.service_to_direct_pn.get(cis, [])
            pns_via_sis = self.service_to_via_system_pn.get(cis, [])

            tiene_sis = len(sistemas) > 0
            tiene_pn_d = len(pns_dir) > 0
            tiene_pn_v = len(pns_via_sis) > 0

            if tiene_sis and tiene_pn_d:
                cat = 'AMBOS'
            elif tiene_sis:
                cat = 'SOLO_SISTEMA'
            elif tiene_pn_d:
                cat = 'SOLO_DIRECTO'
            else:
                cat = 'SIN_RELACION'

            # Fechas: La fecha de entrega del servicio está en Entregable para estadísticas mensuales
            dt = row.get('Entregable')
            if dt is None or pd.isna(dt) or dt is pd.NaT:
                dt = row.get('FechaEmision')
            if dt is None or pd.isna(dt) or dt is pd.NaT:
                dt = row.get('FechaRecepcion')
            
            if dt is None or pd.isna(dt) or dt is pd.NaT:
                dt = datetime.datetime(2024, 1, 1)
            elif not isinstance(dt, (datetime.datetime, datetime.date)):
                try:
                    dt = pd.to_datetime(dt)
                    if pd.isna(dt) or dt is pd.NaT:
                        dt = datetime.datetime(2024, 1, 1)
                except Exception:
                    dt = datetime.datetime(2024, 1, 1)

            ano = int(dt.year)
            mes = int(dt.month)
            periodo = dt.strftime('%Y-%m')
            fecha_str = dt.strftime('%Y-%m-%d')

            # Mapeo de Nombres de Dirección y Laboratorio
            div_code = str(row['IdArea']).strip() if row['IdArea'] is not None else ''
            nom_div = self.excel_divisiones_map.get(div_code, f"Dirección {div_code}" if div_code else 'General')
            
            lab_raw = str(row['Laboratorio']).strip() if row['Laboratorio'] else ''
            nom_lab = self.excel_laboratorios_map.get(lab_raw, lab_raw if lab_raw else 'Laboratorio General')

            # Grupo de Área (400's, 500's, etc.)
            grupo_id, grupo_titulo = self.get_grupo_area(div_code)

            # Registrar relación división -> laboratorio
            if nom_div and nom_lab:
                self.div_to_labs_map[nom_div].add(nom_lab)

            # Origen del servicio (Interno vs Externo)
            origen_raw = str(row.get('Origen', '')).strip() if pd.notna(row.get('Origen')) else 'Externo'
            es_interno = (origen_raw.lower() == 'interno')
            origen = 'Interno' if es_interno else 'Externo'

            # Destino / Secundario (Industria vs Laboratorio Secundario para servicios externos)
            secundario_raw = str(row.get('Secundario', '')).strip() if pd.notna(row.get('Secundario')) and str(row.get('Secundario')).strip() not in ['', 'None', 'nan', 'NULL'] else ''

            # Regla de Negocio sobre IdMon y Moneda:
            # Si IdMon=1 => Subtotal (Pesos MXN)
            # Si IdMon=2 => Subtotal * 18 (Dólares convertidos a MXN)
            subtotal_raw = float(row['Subtotal']) if pd.notna(row['Subtotal']) else 0.0
            try:
                id_mon = int(row['IdMon']) if pd.notna(row['IdMon']) else 1
            except (ValueError, TypeError):
                id_mon = 1

            if id_mon == 2:
                monto_total = round(subtotal_raw * 18.0, 2)
                moneda_orig = 'USD'
            else:
                monto_total = round(subtotal_raw, 2)
                moneda_orig = 'MXN'

            # REGLA DE NEGOCIO INSTITUCIONAL:
            # - Servicios Externos: Representan ingresos comerciales ordinarios para CENAM.
            # - Servicios Internos: NO se consideran como ingreso comercial (ingreso = 0), pero sí tienen un precio,
            #   el cual se clasifica con la etiqueta "Costo servicio interno" (costo_interno = monto_total).
            if es_interno:
                ingreso = 0.0
                costo_interno = monto_total
            else:
                ingreso = monto_total
                costo_interno = 0.0

            # Fecha de recepción secundaria para trazabilidad de tiempos
            f_recep = row.get('FechaRecepcion')
            fecha_recep_str = ''
            if f_recep is not None and not pd.isna(f_recep) and f_recep is not pd.NaT:
                if isinstance(f_recep, (datetime.datetime, datetime.date)):
                    try:
                        fecha_recep_str = f_recep.strftime('%Y-%m-%d')
                    except Exception:
                        fecha_recep_str = str(f_recep)[:10]
                else:
                    fecha_recep_str = str(f_recep)[:10]

            transacciones.append({
                'id_orden': str(row['Servicio']).strip(),
                'fecha': fecha_str,
                'fecha_entregable': fecha_str,
                'fecha_recepcion': fecha_recep_str,
                'ano': ano,
                'mes': mes,
                'periodo': periodo,
                'servicio_id': str(row['Servicio']).strip(),
                'clave_servicio': cis,
                'descripcion': str(row['Descripcion']).strip() if row['Descripcion'] else '',
                'division': div_code,
                'nombre_division': nom_div,
                'grupo_area_id': grupo_id,
                'grupo_area_titulo': grupo_titulo,
                'laboratorio': lab_raw,
                'nombre_lab': nom_lab,
                'tipo_servicio': str(row['Tipo']).strip() if row['Tipo'] else 'Calibración',
                'origen': origen,
                'es_interno': es_interno,
                'secundario': secundario_raw,
                'tipo_destino': secundario_raw if secundario_raw else ('Interno' if es_interno else 'Sin Asignar'),
                'id_mon': id_mon,
                'moneda_original': moneda_orig,
                'subtotal_original': subtotal_raw,
                'monto_total': monto_total,
                'ingreso': ingreso,
                'costo_interno': costo_interno,
                'num_sistemas': len(sistemas),
                'num_pn_directos': len(pns_dir),
                'num_pn_via_sistema': len(pns_via_sis),
                'categoria_cobertura': cat,
                'tiene_sistema': tiene_sis,
                'tiene_pn_directo': tiene_pn_d,
                'tiene_pn_via_sistema': tiene_pn_v
            })

        self.transacciones_df = pd.DataFrame(transacciones)

    def filter_data(self, divisiones=None, laboratorios=None, fecha_inicio=None, fecha_fin=None, origen=None, secundario=None):
        """
        Aplica filtros por:
        - Múltiples divisiones (array o string con comas)
        - Múltiples laboratorios (solo de las divisiones seleccionadas)
        - Rango de periodos
        - Origen: 'Todos', 'Solo Externos' (Externo), 'Solo Internos' (Interno)
        - Secundario: 'Todos', 'Solo Industria' (Industria), 'Solo Secundario' (Secundario) - Aplica a externos
        """
        if self.transacciones_df is None or len(self.transacciones_df) == 0:
            return pd.DataFrame()
            
        df = self.transacciones_df.copy()
        
        # 1. Normalizar y filtrar por División
        div_list = []
        if divisiones:
            if isinstance(divisiones, str):
                for part in divisiones.split(','):
                    if part.strip(): div_list.append(part.strip())
            elif isinstance(divisiones, (list, tuple)):
                for item in divisiones:
                    for part in str(item).split(','):
                        if part.strip(): div_list.append(part.strip())
                        
        if div_list and 'Todas' not in div_list and 'todas' not in [d.lower() for d in div_list]:
            df = df[df['nombre_division'].isin(div_list) | df['division'].isin(div_list) | df['grupo_area_id'].isin(div_list)]

        # 2. Normalizar y filtrar por Laboratorio
        lab_list = []
        if laboratorios:
            if isinstance(laboratorios, str):
                for part in laboratorios.split(','):
                    if part.strip(): lab_list.append(part.strip())
            elif isinstance(laboratorios, (list, tuple)):
                for item in laboratorios:
                    for part in str(item).split(','):
                        if part.strip(): lab_list.append(part.strip())

        if lab_list and 'Todos' not in lab_list and 'todos' not in [l.lower() for l in lab_list]:
            df = df[df['nombre_lab'].isin(lab_list) | df['laboratorio'].isin(lab_list)]
                
        # 3. Filtro por Fecha (Entregable)
        if fecha_inicio:
            if len(fecha_inicio) == 7:
                fecha_inicio = f"{fecha_inicio}-01"
            df = df[df['fecha'] >= fecha_inicio]
            
        if fecha_fin:
            if len(fecha_fin) == 7:
                fecha_fin = f"{fecha_fin}-31"
            df = df[df['fecha'] <= fecha_fin]

        # 4. Filtro por Origen (Todos, Solo Externos, Solo Internos)
        if origen and origen != 'Todos' and origen != 'TODOS':
            o_clean = str(origen).strip().lower()
            if 'extern' in o_clean:
                df = df[df['origen'] == 'Externo']
            elif 'intern' in o_clean:
                df = df[df['origen'] == 'Interno']

        # 5. Filtro por Secundario (Industria vs Laboratorio Secundario)
        # Aplica a servicios externos
        if secundario and secundario != 'Todos' and secundario != 'TODOS' and 'todos' not in str(secundario).lower():
            s_clean = str(secundario).strip().lower()
            if 'industria' in s_clean:
                df = df[df['secundario'] == 'Industria']
            elif 'secundario' in s_clean:
                df = df[df['secundario'] == 'Secundario']
            
        return df

    def get_filter_options(self):
        """Retorna las opciones de filtro agrupadas por 400's, 500's, etc., y mapa de laboratorios."""
        if self.transacciones_df is None or len(self.transacciones_df) == 0:
            return {
                'divisiones': [], 'anos': [], 'fecha_minima': '', 'fecha_maxima': '', 
                'origenes': ['Todos', 'Solo Externos', 'Solo Internos'],
                'secundarios': ['Todos (Industria y Secundario)', 'Solo Industria', 'Solo Secundario'],
                'is_sql_live': False, 'grupos_divisiones': [], 'laboratorios_por_division': {}
            }
            
        divisiones = sorted([d for d in self.transacciones_df['nombre_division'].unique() if d])
        anos = sorted([int(a) for a in self.transacciones_df['ano'].unique()])
        min_date = self.transacciones_df['fecha'].min()
        max_date = self.transacciones_df['fecha'].max()

        # Construir estructura agrupada por serie (400's, 500's, 600's, 700's, 800's)
        grupos_dict = collections.defaultdict(lambda: {'titulo': '', 'divisiones': set()})
        for _, row in self.transacciones_df[['division', 'nombre_division', 'grupo_area_id', 'grupo_area_titulo']].drop_duplicates().iterrows():
            gid = row['grupo_area_id']
            gtitulo = row['grupo_area_titulo']
            nom_div = row['nombre_division']
            grupos_dict[gid]['titulo'] = gtitulo
            grupos_dict[gid]['divisiones'].add(nom_div)

        grupos_divisiones = []
        orden_grupos = ["400's", "500's", "600's", "700's", "800's", "Otras"]
        for gid in orden_grupos:
            if gid in grupos_dict:
                grupos_divisiones.append({
                    'id': gid,
                    'titulo': grupos_dict[gid]['titulo'],
                    'divisiones': sorted(list(grupos_dict[gid]['divisiones']))
                })

        # Mapeo de laboratorios por división serializable
        labs_map = {div: sorted(list(labs)) for div, labs in self.div_to_labs_map.items()}

        return {
            'divisiones': divisiones,
            'grupos_divisiones': grupos_divisiones,
            'laboratorios_por_division': labs_map,
            'origenes': ['Todos', 'Solo Externos', 'Solo Internos'],
            'secundarios': ['Todos (Industria y Secundario)', 'Solo Industria', 'Solo Secundario'],
            'anos': anos,
            'fecha_minima': min_date,
            'fecha_maxima': max_date,
            'total_servicios_catalogo': len(self.transacciones_df['clave_servicio'].unique()),
            'total_sistemas_catalogo': len(self.sistemas_catalog),
            'total_pn_catalogo': len(self.pn_catalog),
            'is_sql_live': self.is_sql_live,
            'last_updated': self.last_loaded_time.strftime('%Y-%m-%d %H:%M:%S UTC-6') if self.last_loaded_time else ''
        }

    def compute_kpis(self, df_filtered):
        total_servicios = len(df_filtered)
        if total_servicios == 0:
            return {
                'totalServicios': 0, 
                'totalIngresos': 0, 
                'totalCostoInterno': 0,
                'totalExternos': 0,
                'totalInternos': 0,
                'serviciosIndustria': 0,
                'ingresosIndustria': 0,
                'pctIndustria': 0.0,
                'serviciosSecundario': 0,
                'ingresosSecundario': 0,
                'pctSecundario': 0.0,
                'serviciosUnicosCatalogo': 0,
                'conTrazabilidad': 0, 
                'pctConTrazabilidad': 0, 
                'sinRelacion': 0,
                'pctSinRelacion': 0, 
                'ingresoSinRelacion': 0, 
                'serviciosDirectosPN': 0,
                'serviciosViaSistema': 0, 
                'serviciosAmbos': 0
            }

        externos_mask = (df_filtered['origen'] == 'Externo')
        internos_mask = (df_filtered['origen'] == 'Interno')

        total_externos = int(externos_mask.sum())
        total_internos = int(internos_mask.sum())

        total_ingresos = float(df_filtered['ingreso'].sum())
        total_costo_interno = float(df_filtered['costo_interno'].sum())

        # Desglose Industria vs Laboratorio Secundario para servicios externos
        industria_mask = externos_mask & (df_filtered['secundario'] == 'Industria')
        secundario_mask = externos_mask & (df_filtered['secundario'] == 'Secundario')

        servicios_industria = int(industria_mask.sum())
        ingresos_industria = float(df_filtered[industria_mask]['ingreso'].sum())

        servicios_secundario = int(secundario_mask.sum())
        ingresos_secundario = float(df_filtered[secundario_mask]['ingreso'].sum())

        pct_industria = round((servicios_industria / total_externos * 100), 1) if total_externos > 0 else 0.0
        pct_secundario = round((servicios_secundario / total_externos * 100), 1) if total_externos > 0 else 0.0

        servicios_unicos = int(df_filtered['clave_servicio'].nunique())
        
        con_relacion_mask = (df_filtered['tiene_sistema'] | df_filtered['tiene_pn_directo'])
        con_trazabilidad = int(con_relacion_mask.sum())
        pct_con_trazabilidad = round((con_trazabilidad / total_servicios) * 100, 1)
        
        sin_relacion = total_servicios - con_trazabilidad
        pct_sin_relacion = round((sin_relacion / total_servicios) * 100, 1)
        ingreso_sin_relacion = float(df_filtered[~con_relacion_mask]['ingreso'].sum())
        
        dir_count = int(df_filtered['tiene_pn_directo'].sum())
        via_sis_count = int(df_filtered['tiene_pn_via_sistema'].sum())
        ambos_count = int((df_filtered['tiene_pn_directo'] & df_filtered['tiene_pn_via_sistema']).sum())
        
        return {
            'totalServicios': total_servicios,
            'totalIngresos': round(total_ingresos, 2),
            'totalCostoInterno': round(total_costo_interno, 2),
            'totalExternos': total_externos,
            'totalInternos': total_internos,
            'serviciosIndustria': servicios_industria,
            'ingresosIndustria': round(ingresos_industria, 2),
            'pctIndustria': pct_industria,
            'serviciosSecundario': servicios_secundario,
            'ingresosSecundario': round(ingresos_secundario, 2),
            'pctSecundario': pct_secundario,
            'serviciosUnicosCatalogo': servicios_unicos,
            'conTrazabilidad': con_trazabilidad,
            'pctConTrazabilidad': pct_con_trazabilidad,
            'sinRelacion': sin_relacion,
            'pctSinRelacion': pct_sin_relacion,
            'ingresoSinRelacion': round(ingreso_sin_relacion, 2),
            'serviciosDirectosPN': dir_count,
            'serviciosViaSistema': via_sis_count,
            'serviciosAmbos': ambos_count
        }

    def compute_cobertura(self, df_filtered):
        total = len(df_filtered)
        if total == 0:
            return []
            
        counts = df_filtered['categoria_cobertura'].value_counts()
        ingresos = df_filtered.groupby('categoria_cobertura')['ingreso'].sum()
        
        labels_map = {
            'AMBOS': {'label': 'SM + PN', 'color': '#6366f1'},
            'SOLO_SISTEMA': {'label': 'Solo SM', 'color': '#06b6d4'},
            'SOLO_DIRECTO': {'label': 'Solo PN', 'color': '#10b981'},
            'SIN_RELACION': {'label': 'Sin Asignar', 'color': '#f43f5e'}
        }
        
        resultado = []
        for cat, meta in labels_map.items():
            cnt = int(counts.get(cat, 0))
            ing = float(ingresos.get(cat, 0.0))
            pct = round((cnt / total) * 100, 1) if total > 0 else 0
            resultado.append({
                'categoria': cat,
                'nombre': meta['label'],
                'color': meta['color'],
                'cantidad': cnt,
                'porcentaje': pct,
                'ingreso': round(ing, 2)
            })
        return resultado

    def compute_trazabilidad_pn(self, df_filtered):
        """Métricas por Patrón Nacional con regla de reparto proporcional (1/M y 1/K)."""
        pn_stats = {}
        for cod, meta in self.pn_catalog.items():
            pn_stats[cod] = {
                'id': cod,
                'codigo': cod,
                'nombre': meta['nombre'],
                'custodio': meta.get('custodio', 'CENAM'),
                'servicios_directos': 0,
                'servicios_via_sistema': 0,
                'servicios_unicos_set': set(),
                'ingreso_directo_atribuido': 0.0,
                'ingreso_via_sistema_atribuido': 0.0
            }

        for _, row in df_filtered.iterrows():
            cis = row['clave_servicio']
            ingreso = float(row['ingreso'])
            orden = row['id_orden']
            
            # 1. Camino Directo
            direct_pns = self.service_to_direct_pn.get(cis, [])
            num_dir = len(direct_pns)
            if num_dir > 0:
                cuota_dir = ingreso / num_dir
                for dpn in direct_pns:
                    cod = dpn['codigo']
                    if cod in pn_stats:
                        pn_stats[cod]['servicios_directos'] += 1
                        pn_stats[cod]['servicios_unicos_set'].add(orden)
                        pn_stats[cod]['ingreso_directo_atribuido'] += cuota_dir

            # 2. Camino Vía Sistemas
            sistemas = self.service_to_systems.get(cis, [])
            num_sis = len(sistemas)
            if num_sis > 0:
                cuota_sis = ingreso / num_sis
                via_pns = self.service_to_via_system_pn.get(cis, [])
                num_via = len(via_pns)
                if num_via > 0:
                    cuota_pn_sis = cuota_sis / num_via
                    for vpn in via_pns:
                        cod = vpn['codigo']
                        if cod in pn_stats:
                            pn_stats[cod]['servicios_via_sistema'] += 1
                            pn_stats[cod]['servicios_unicos_set'].add(orden)
                            pn_stats[cod]['ingreso_via_sistema_atribuido'] += cuota_pn_sis

        resultado = []
        for cod, data in pn_stats.items():
            tot_serv = len(data['servicios_unicos_set'])
            if tot_serv > 0:
                tot_ing = data['ingreso_directo_atribuido'] + data['ingreso_via_sistema_atribuido']
                resultado.append({
                    'id': cod,
                    'codigo': cod,
                    'nombre': data['nombre'],
                    'custodio': data['custodio'],
                    'servicios_directos': data['servicios_directos'],
                    'servicios_via_sistema': data['servicios_via_sistema'],
                    'servicios_totales_unicos': tot_serv,
                    'ingreso_directo': round(data['ingreso_directo_atribuido'], 2),
                    'ingreso_via_sistema': round(data['ingreso_via_sistema_atribuido'], 2),
                    'ingreso_total': round(tot_ing, 2)
                })

        resultado.sort(key=lambda x: x['ingreso_total'], reverse=True)
        return resultado

    def compute_trazabilidad_sistemas(self, df_filtered):
        """Métricas por Sistema de Medida con reparto equitativo 1/K."""
        sis_stats = {}
        for sid, sdata in self.sistemas_catalog.items():
            sis_stats[sid] = {
                'id': sid,
                'nombre': sdata['nombre'],
                'clave_sm': sdata.get('clave_sm', ''),
                'pns_vinculados': list(sdata.get('pns', [])),
                'servicios_conteo': 0,
                'ingreso_atribuido': 0.0
            }

        for _, row in df_filtered.iterrows():
            cis = row['clave_servicio']
            ingreso = float(row['ingreso'])
            sistemas = self.service_to_systems.get(cis, [])
            num_sis = len(sistemas)
            if num_sis > 0:
                cuota_sis = ingreso / num_sis
                for sis in sistemas:
                    sid = sis['id']
                    if sid in sis_stats:
                        sis_stats[sid]['servicios_conteo'] += 1
                        sis_stats[sid]['ingreso_atribuido'] += cuota_sis

        resultado = []
        for sid, data in sis_stats.items():
            if data['servicios_conteo'] > 0:
                resultado.append({
                    'id': sid,
                    'nombre': data['nombre'],
                    'clave_sm': data['clave_sm'],
                    'num_pns': len(data['pns_vinculados']),
                    'pns_codigos': ', '.join(data['pns_vinculados']),
                    'servicios_asociados': data['servicios_conteo'],
                    'ingreso_atribuido': round(data['ingreso_atribuido'], 2)
                })

        resultado.sort(key=lambda x: x['ingreso_atribuido'], reverse=True)
        return resultado

    def compute_temporal(self, df_filtered):
        """Evolución temporal con detección y separación por año en caso de traslape e inclusión de costos de servicios internos."""
        if len(df_filtered) == 0:
            return {'tiene_traslape_ano': False, 'anos_presentes': [], 'resumen_mensual': [], 'series_por_ano': {}}

        anos = sorted([int(a) for a in df_filtered['ano'].unique()])
        tiene_traslape = len(anos) > 1

        agrupado = df_filtered.groupby(['ano', 'mes', 'periodo']).agg(
            total_servicios=('id_orden', 'count'),
            total_ingresos=('ingreso', 'sum'),
            total_costo_interno=('costo_interno', 'sum'),
            servicios_internos=('es_interno', lambda x: int(x.sum()) if 'es_interno' in df_filtered.columns else 0),
            servicios_con_trazabilidad=('tiene_sistema', lambda x: int((x | df_filtered.loc[x.index, 'tiene_pn_directo']).sum()))
        ).reset_index()

        meses_nombres = {1: 'Ene', 2: 'Feb', 3: 'Mar', 4: 'Abr', 5: 'May', 6: 'Jun', 7: 'Jul', 8: 'Ago', 9: 'Sep', 10: 'Oct', 11: 'Nov', 12: 'Dic'}

        resumen_mensual = []
        for _, row in agrupado.iterrows():
            resumen_mensual.append({
                'ano': int(row['ano']),
                'mes': int(row['mes']),
                'mes_nombre': meses_nombres[int(row['mes'])],
                'periodo': row['periodo'],
                'label': f"{meses_nombres[int(row['mes'])]} {row['ano']}",
                'total_servicios': int(row['total_servicios']),
                'total_ingresos': round(float(row['total_ingresos']), 2),
                'total_costo_interno': round(float(row.get('total_costo_interno', 0.0)), 2),
                'servicios_internos': int(row.get('servicios_internos', 0)),
                'servicios_con_trazabilidad': int(row['servicios_con_trazabilidad'])
            })

        series_por_ano = {}
        for a in anos:
            df_a = df_filtered[df_filtered['ano'] == a]
            meses_ano = []
            for m in range(1, 13):
                df_m = df_a[df_a['mes'] == m]
                serv_cnt = len(df_m)
                ing_tot = float(df_m['ingreso'].sum()) if serv_cnt > 0 else 0.0
                costo_int_tot = float(df_m['costo_interno'].sum()) if serv_cnt > 0 else 0.0
                serv_int_cnt = int(df_m['es_interno'].sum()) if (serv_cnt > 0 and 'es_interno' in df_m.columns) else 0
                traz_cnt = int((df_m['tiene_sistema'] | df_m['tiene_pn_directo']).sum()) if serv_cnt > 0 else 0
                meses_ano.append({
                    'mes': m,
                    'mes_nombre': meses_nombres[m],
                    'total_servicios': serv_cnt,
                    'total_ingresos': round(ing_tot, 2),
                    'total_costo_interno': round(costo_int_tot, 2),
                    'servicios_internos': serv_int_cnt,
                    'servicios_con_trazabilidad': traz_cnt
                })
            series_por_ano[str(a)] = meses_ano

        return {
            'tiene_traslape_ano': tiene_traslape,
            'anos_presentes': anos,
            'resumen_mensual': resumen_mensual,
            'series_por_ano': series_por_ano
        }

    def get_servicios_detalle(self, df_filtered, page=1, page_size=50, search=None, categoria=None, camino=None):
        df = df_filtered.copy()
        if search:
            s = search.lower()
            df = df[
                df['clave_servicio'].str.lower().str.contains(s) |
                df['descripcion'].str.lower().str.contains(s) |
                df['nombre_division'].str.lower().str.contains(s) |
                df['nombre_lab'].str.lower().str.contains(s) |
                df['id_orden'].str.lower().str.contains(s)
            ]
            
        if categoria and categoria != 'TODAS':
            df = df[df['categoria_cobertura'] == categoria]

        total_registros = len(df)
        total_paginas = max(1, (total_registros + page_size - 1) // page_size)
        page = max(1, min(page, total_paginas))
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size
        
        subset = df.iloc[start_idx:end_idx].to_dict(orient='records')
        for item in subset:
            cis = item['clave_servicio']
            sistemas = self.service_to_systems.get(cis, [])
            pns_dir = self.service_to_direct_pn.get(cis, [])
            pns_via_sis = self.service_to_via_system_pn.get(cis, [])
            
            item['sistemas_detalle'] = [s['nombre'] for s in sistemas]
            item['pns_directos_detalle'] = [f"{p['codigo']}: {p['nombre']}" for p in pns_dir]
            item['pns_via_sis_detalle'] = [f"{p['codigo']}: {p['nombre']} (vía {p.get('via_sistema', 'Sistema')})" for p in pns_via_sis]
            item['cuota_por_sistema'] = round(item['ingreso'] / len(sistemas), 2) if len(sistemas) > 0 else 0
            item['cuota_por_pn_directo'] = round(item['ingreso'] / len(pns_dir), 2) if len(pns_dir) > 0 else 0

        return {
            'page': page,
            'page_size': page_size,
            'total_registros': total_registros,
            'total_paginas': total_paginas,
            'items': subset
        }

    def process_sistema_patron_mm(self, df_mm):
        """
        Procesa la vista [SCSAdmin].[vSistemaPatron] construyendo:
        - Catálogo M-M por Sistema con todos sus PNs asociados
        - Catálogo M-M por PN con todos sus Sistemas asociados
        - Matriz de interconexión Direccion Sistema vs Direccion Patron
        - KPIs de infraestructura y resiliencia metrológica
        """
        self.mm_sistemas_dict = collections.defaultdict(lambda: {
            'nombre': '',
            'clave': '',
            'direccion': '',
            'nombre_direccion': '',
            'pns': []
        })

        self.mm_pns_dict = collections.defaultdict(lambda: {
            'clave': '',
            'nombre': '',
            'direccion': '',
            'nombre_direccion': '',
            'sistemas': []
        })

        self.mm_relaciones_list = []
        self.mm_dir_matrix = collections.defaultdict(lambda: collections.defaultdict(int))

        for _, row in df_mm.iterrows():
            dir_sis = str(row.get('Direccion Sistema', '')).strip()
            c_sis = str(row.get('Clave Sistema Referencia', '')).strip()
            nom_sis = str(row.get('Descripción Sistema Referencia', '')).strip()
            
            dir_pat = str(row.get('Direccion Patrón', '')).strip()
            c_pat = str(row.get('Clave Patrón', '')).strip()
            nom_pat = str(row.get('Nombre Patrón', '')).strip()
            
            # REGLA: Considerar únicamente Sistemas con Activo=1 y Patrones con IdEstado=1
            if self.sistemas_activos_claves or self.sistemas_activos_nombres:
                sis_ok = (c_sis.lower() in self.sistemas_activos_claves or nom_sis.lower() in self.sistemas_activos_nombres)
                if not sis_ok:
                    continue
            if self.patrones_activos_claves or self.patrones_activos_nombres:
                pat_ok = (c_pat.lower() in self.patrones_activos_claves or nom_pat.lower() in self.patrones_activos_nombres)
                if not pat_ok:
                    continue

            es_inter = (dir_sis != dir_pat) if (dir_sis and dir_pat) else False
            
            nom_dir_sis = self.excel_divisiones_map.get(dir_sis, f"Dirección {dir_sis}")
            nom_dir_pat = self.excel_divisiones_map.get(dir_pat, f"Dirección {dir_pat}")
            
            # Agregar a sistemas
            self.mm_sistemas_dict[nom_sis]['nombre'] = nom_sis
            self.mm_sistemas_dict[nom_sis]['clave'] = c_sis
            self.mm_sistemas_dict[nom_sis]['direccion'] = dir_sis
            self.mm_sistemas_dict[nom_sis]['nombre_direccion'] = nom_dir_sis
            self.mm_sistemas_dict[nom_sis]['pns'].append({
                'clave': c_pat,
                'nombre': nom_pat,
                'direccion': dir_pat,
                'nombre_direccion': nom_dir_pat,
                'es_inter_direccion': es_inter
            })
            
            # Agregar a pns
            self.mm_pns_dict[c_pat]['clave'] = c_pat
            self.mm_pns_dict[c_pat]['nombre'] = nom_pat
            self.mm_pns_dict[c_pat]['direccion'] = dir_pat
            self.mm_pns_dict[c_pat]['nombre_direccion'] = nom_dir_pat
            self.mm_pns_dict[c_pat]['sistemas'].append({
                'nombre': nom_sis,
                'clave': c_sis,
                'direccion': dir_sis,
                'nombre_direccion': nom_dir_sis,
                'es_inter_direccion': es_inter
            })
            
            # Matriz
            self.mm_dir_matrix[dir_sis][dir_pat] += 1
            
            self.mm_relaciones_list.append({
                'dir_sistema': dir_sis,
                'nom_dir_sistema': nom_dir_sis,
                'clave_sistema': c_sis,
                'nombre_sistema': nom_sis,
                'dir_patron': dir_pat,
                'nom_dir_patron': nom_dir_pat,
                'clave_patron': c_pat,
                'nombre_patron': nom_pat,
                'es_inter_direccion': es_inter
            })

        tot_sist = len(self.mm_sistemas_dict)
        tot_pns = len(self.mm_pns_dict)
        tot_enl = len(self.mm_relaciones_list)
        sist_multi = sum(1 for s in self.mm_sistemas_dict.values() if len(s['pns']) > 1)
        enl_inter = sum(1 for r in self.mm_relaciones_list if r['es_inter_direccion'])

        self.mm_kpis = {
            'total_sistemas': tot_sist,
            'total_pns': tot_pns,
            'total_enlaces_mm': tot_enl,
            'sistemas_multipatron': sist_multi,
            'pct_multipatron': round((sist_multi / tot_sist * 100), 1) if tot_sist > 0 else 0,
            'enlaces_inter_direccion': enl_inter,
            'pct_inter_direccion': round((enl_inter / tot_enl * 100), 1) if tot_enl > 0 else 0,
            'promedio_pns_por_sistema': round(tot_enl / tot_sist, 2) if tot_sist > 0 else 0,
            'promedio_sistemas_por_pn': round(tot_enl / tot_pns, 2) if tot_pns > 0 else 0
        }
        print(f"[*] KPIs M-M procesados: {tot_sist} sistemas, {tot_pns} PNs, {tot_enl} enlaces.")

    def get_infraestructura_mm_data(self, df_filtered=None, divisiones=None, laboratorios=None, search=None, direccion=None):
        """
        Retorna la vista gerencial de Infraestructura M-M:
        - Aplica filtros globales de división/área y laboratorio
        - KPIs recalculados dinámicamente según el filtro activo
        - Lista enriquecida de Sistemas con sus PNs y sus servicios vinculados
        - Lista enriquecida de PNs con sus Sistemas y demanda de servicios
        - Matriz cruzada de interconexión entre Direcciones
        - Tabla completa de enlaces M-M
        """
        # 1. Normalizar filtros de división recibidos (nombres, códigos o grupos '400s', '700s', etc.)
        div_targets = set()
        group_targets = set()
        if divisiones:
            if isinstance(divisiones, str):
                d_parts = [p.strip() for p in divisiones.split(',') if p.strip()]
            else:
                d_parts = [str(p).strip() for p in divisiones if str(p).strip()]
            
            for part in d_parts:
                if part.lower() in ['todas', 'todos']:
                    continue
                # Si es un grupo como "700's" o "700s"
                if "00" in part or "'" in part:
                    prefix = part.replace("'", "").replace("s", "").replace("S", "")[:1]
                    group_targets.add(prefix)
                else:
                    # Puede ser nombre "Dimensional" o código "740"
                    div_targets.add(part.lower())
                    for code, name in self.excel_divisiones_map.items():
                        if name.lower() == part.lower():
                            div_targets.add(code.lower())
                        elif code.lower() == part.lower():
                            div_targets.add(name.lower())

        # 2. Normalizar laboratorios
        lab_targets = set()
        if laboratorios:
            if isinstance(laboratorios, str):
                l_parts = [p.strip() for p in laboratorios.split(',') if p.strip()]
            else:
                l_parts = [str(p).strip() for p in laboratorios if str(p).strip()]
            for part in l_parts:
                if part.lower() not in ['todos', 'todas']:
                    lab_targets.add(part.lower())

        # 3. Identificar sistemas vinculados a servicios en df_filtered
        sistema_servicios = collections.defaultdict(lambda: {'conteo': 0, 'ingreso': 0.0})
        pn_servicios = collections.defaultdict(lambda: {'conteo': 0, 'ingreso': 0.0})
        sistemas_en_servicios_filtrados = set()

        target_df = df_filtered if df_filtered is not None else self.transacciones_df
        if target_df is not None and not target_df.empty:
            for _, row in target_df.iterrows():
                cis = row.get('clave_servicio', '')
                ing = float(row.get('ingreso', 0.0))
                
                # Sistemas de este CIS
                sist_list = self.service_to_systems.get(cis, [])
                if sist_list:
                    cuota_s = ing / len(sist_list)
                    for s in sist_list:
                        s_nom = s.get('nombre', '').strip()
                        sistema_servicios[s_nom]['conteo'] += 1
                        sistema_servicios[s_nom]['ingreso'] += cuota_s
                        sistemas_en_servicios_filtrados.add(s_nom.lower())

                # PNs de este CIS
                pns_direct = self.service_to_direct_pn.get(cis, [])
                pns_via = self.service_to_via_system_pn.get(cis, [])
                pns_all = {p['codigo'] for p in pns_direct}.union({p['codigo'] for p in pns_via})
                if pns_all:
                    cuota_p = ing / len(pns_all)
                    for p_cod in pns_all:
                        pn_servicios[p_cod]['conteo'] += 1
                        pn_servicios[p_cod]['ingreso'] += cuota_p

        # 4. Función de coincidencia de un sistema con los filtros globales
        def matches_sistema(s):
            # Si hay filtro de laboratorio activo, priorizar sistemas que dieron servicio en ese lab
            if lab_targets:
                if s['nombre'].lower() in sistemas_en_servicios_filtrados:
                    return True
                return False

            # Si hay filtro de división activo
            if div_targets or group_targets:
                dir_code = str(s['direccion']).lower().strip()
                dir_name = str(s.get('nombre_direccion', '')).lower().strip()
                if dir_code in div_targets or dir_name in div_targets:
                    return True
                if dir_code and dir_code[:1] in group_targets:
                    return True
                if s['nombre'].lower() in sistemas_en_servicios_filtrados:
                    return True
                return False

            return True

        has_global_filter = bool(div_targets or group_targets or lab_targets)

        # 5. Filtrar sistemas
        sistemas_out = []
        sistemas_validos_nombres = set()
        pns_vinculados_claves = set()

        for nom, s in self.mm_sistemas_dict.items():
            if has_global_filter and not matches_sistema(s):
                continue

            if direccion and direccion != 'TODAS' and str(s['direccion']) != str(direccion):
                continue

            if search:
                s_str = search.lower()
                if s_str not in nom.lower() and s_str not in s['clave'].lower() and not any(s_str in p['clave'].lower() or s_str in p['nombre'].lower() for p in s['pns']):
                    continue

            serv_info = sistema_servicios.get(nom, {'conteo': 0, 'ingreso': 0.0})
            sistemas_out.append({
                'nombre': nom,
                'clave': s['clave'],
                'direccion': s['direccion'],
                'nombre_direccion': s.get('nombre_direccion', ''),
                'pns': s['pns'],
                'num_pns': len(s['pns']),
                'es_multipatron': len(s['pns']) > 1,
                'total_servicios': serv_info['conteo'],
                'total_ingresos': round(serv_info['ingreso'], 2)
            })
            sistemas_validos_nombres.add(nom.lower())
            for p in s['pns']:
                pns_vinculados_claves.add(p['clave'].lower())

        sistemas_out.sort(key=lambda x: (x['total_servicios'], x['num_pns']), reverse=True)

        # 6. Filtrar PNs: se muestran aquellos vinculados a los sistemas filtrados, o que pertenecen a la división filtrada
        pns_out = []
        for clave, p in self.mm_pns_dict.items():
            if has_global_filter:
                p_dir = str(p['direccion']).lower().strip()
                p_nom_dir = str(p.get('nombre_direccion', '')).lower().strip()
                matches_pn = (clave.lower() in pns_vinculados_claves) or \
                             (p_dir in div_targets or p_nom_dir in div_targets) or \
                             (p_dir and p_dir[:1] in group_targets)
                if not matches_pn:
                    continue

            if direccion and direccion != 'TODAS' and str(p['direccion']) != str(direccion):
                continue

            if search:
                s_str = search.lower()
                if s_str not in clave.lower() and s_str not in p['nombre'].lower() and not any(s_str in sis['nombre'].lower() for sis in p['sistemas']):
                    continue

            serv_info = pn_servicios.get(clave, {'conteo': 0, 'ingreso': 0.0})
            sistemas_del_pn = p['sistemas']
            if has_global_filter:
                sistemas_del_pn = [sis for sis in p['sistemas'] if sis['nombre'].lower() in sistemas_validos_nombres]

            pns_out.append({
                'clave': clave,
                'nombre': p['nombre'],
                'direccion': p['direccion'],
                'nombre_direccion': p.get('nombre_direccion', ''),
                'sistemas': sistemas_del_pn,
                'num_sistemas': len(sistemas_del_pn),
                'es_troncal': len(p['sistemas']) >= 10,
                'total_servicios': serv_info['conteo'],
                'total_ingresos': round(serv_info['ingreso'], 2)
            })

        pns_out.sort(key=lambda x: (x['num_sistemas'], x['total_servicios']), reverse=True)

        # 7. Filtrar tabla de relaciones
        relaciones_filtradas = []
        for r in self.mm_relaciones_list:
            if has_global_filter:
                if r['nombre_sistema'].lower() not in sistemas_validos_nombres:
                    continue
            if direccion and direccion != 'TODAS':
                if str(r['dir_sistema']) != str(direccion) and str(r['dir_patron']) != str(direccion):
                    continue
            if search:
                s_str = search.lower()
                if s_str not in r['nombre_sistema'].lower() and s_str not in r['clave_patron'].lower() and s_str not in r['nombre_patron'].lower():
                    continue
            relaciones_filtradas.append(r)

        # 8. Recalcular KPIs dinámicos para los elementos filtrados
        tot_sist_filt = len(sistemas_out)
        tot_pns_filt = len(pns_out)
        tot_enl_filt = len(relaciones_filtradas)
        sist_multi_filt = sum(1 for s in sistemas_out if s['es_multipatron'])
        enl_inter_filt = sum(1 for r in relaciones_filtradas if r['es_inter_direccion'])

        kpis_dinamicos = {
            'total_sistemas': tot_sist_filt,
            'total_pns': tot_pns_filt,
            'total_enlaces_mm': tot_enl_filt,
            'sistemas_multipatron': sist_multi_filt,
            'pct_multipatron': round((sist_multi_filt / tot_sist_filt * 100), 1) if tot_sist_filt > 0 else 0,
            'enlaces_inter_direccion': enl_inter_filt,
            'pct_inter_direccion': round((enl_inter_filt / tot_enl_filt * 100), 1) if tot_enl_filt > 0 else 0,
            'promedio_pns_por_sistema': round(tot_enl_filt / tot_sist_filt, 2) if tot_sist_filt > 0 else 0,
            'promedio_sistemas_por_pn': round(tot_enl_filt / tot_pns_filt, 2) if tot_pns_filt > 0 else 0,
            'tiene_filtro_activo': has_global_filter
        }

        # 9. Matriz de direcciones recalculada con las relaciones filtradas
        dir_matrix_filt = collections.defaultdict(lambda: collections.defaultdict(int))
        for r in relaciones_filtradas:
            dir_matrix_filt[r['dir_sistema']][r['dir_patron']] += 1

        dir_sist_list = sorted(list(dir_matrix_filt.keys()), key=lambda x: str(x))
        all_dir_pat = set()
        for d_s in dir_sist_list:
            all_dir_pat.update(dir_matrix_filt[d_s].keys())
        dir_pat_list = sorted(list(all_dir_pat), key=lambda x: str(x))

        matriz_grid = []
        for ds in dir_sist_list:
            row_vals = []
            for dp in dir_pat_list:
                row_vals.append(dir_matrix_filt[ds].get(dp, 0))
            matriz_grid.append({
                'dir_sistema': ds,
                'nombre_dir_sistema': self.excel_divisiones_map.get(str(ds), f"Dir {ds}"),
                'valores': row_vals,
                'total_fila': sum(row_vals)
            })

        matriz_info = {
            'columnas_dir_patron': [
                {'direccion': dp, 'nombre': self.excel_divisiones_map.get(str(dp), f"Dir {dp}")}
                for dp in dir_pat_list
            ],
            'filas': matriz_grid
        }

        return {
            'kpis': kpis_dinamicos,
            'sistemas': sistemas_out,
            'patrones': pns_out,
            'matriz': matriz_info,
            'relaciones': relaciones_filtradas,
            'filtros_activos': {
                'divisiones': list(div_targets),
                'grupos': list(group_targets),
                'laboratorios': list(lab_targets)
            }
        }

    def process_servicio_sector(self, df_sec):
        """Procesa vServicioSector para construir el mapa CIS -> Lista de Sectores con porcentaje."""
        self.cis_to_sectores_map = collections.defaultdict(list)
        if df_sec is None or len(df_sec) == 0:
            return
            
        for _, row in df_sec.iterrows():
            cis = str(row.get('CIS', '')).strip() if pd.notna(row.get('CIS')) else ''
            if not cis or cis in ['', 'None', 'nan', 'NULL']:
                continue
            
            eje = str(row.get('Eje', '')).strip() if pd.notna(row.get('Eje')) else ''
            sec = str(row.get('Sector', '')).strip() if pd.notna(row.get('Sector')) else ''
            det = str(row.get('Detalle', '')).strip() if pd.notna(row.get('Detalle')) else ''
            desc = str(row.get('Descripcion', '')).strip() if pd.notna(row.get('Descripcion')) else ''
            try:
                pct = float(row.get('Porcentaje', 0.0)) if pd.notna(row.get('Porcentaje')) else 0.0
            except (ValueError, TypeError):
                pct = 0.0
                
            self.cis_to_sectores_map[cis].append({
                'eje': eje,
                'sector': sec,
                'detalle': det,
                'descripcion': desc,
                'porcentaje': pct
            })
        print(f"[*] Map vServicioSector procesado: {len(self.cis_to_sectores_map)} CIS con sectores asignados.")

    def compute_servicios_sector(self, df_filtered):
        """
        Calcula los indicadores gerenciales de atención a sectores industriales y sociales
        basados en la vista vServicioSector y el conjunto de servicios prestados filtrado.
        """
        if df_filtered is None or len(df_filtered) == 0:
            return {
                'resumen': {
                    'total_servicios': 0,
                    'servicios_con_sector': 0,
                    'servicios_sin_sector': 0,
                    'pct_con_sector': 0.0,
                    'pct_sin_sector': 0.0,
                    'ingreso_total': 0.0,
                    'ingreso_con_sector': 0.0,
                    'ingreso_sin_sector': 0.0,
                    'pct_ingreso_sin_sector': 0.0,
                    'status_alerta': 'OK'
                },
                'por_eje': [],
                'por_sector': [],
                'unassigned_cis': [],
                'unassigned_labs': []
            }

        total_servicios = len(df_filtered)
        ing_col = 'monto_total' if 'monto_total' in df_filtered.columns else ('ingreso' if 'ingreso' in df_filtered.columns else None)
        total_ingreso = float(df_filtered[ing_col].sum()) if ing_col else 0.0

        servicios_con_sector = 0.0
        ingreso_con_sector = 0.0
        servicios_sin_sector = 0
        ingreso_sin_sector = 0.0

        sector_stats = {}
        eje_stats = {}
        cis_unassigned_counts = {}
        lab_unassigned_counts = {}

        for _, row in df_filtered.iterrows():
            cis = str(row.get('clave_servicio', row.get('CIS', ''))).strip()
            ing = float(row.get('monto_total', row.get('ingreso', 0.0)))
            div = str(row.get('division', row.get('IdArea', ''))).strip()
            lab = str(row.get('nombre_lab', row.get('laboratorio', ''))).strip()
            desc_serv = str(row.get('descripcion', '')).strip()

            sec_list = self.cis_to_sectores_map.get(cis, [])

            if sec_list and len(sec_list) > 0:
                servicios_con_sector += 1.0
                ingreso_con_sector += ing

                for s in sec_list:
                    pct = s['porcentaje'] / 100.0
                    w_serv = 1.0 * pct
                    w_ing = ing * pct

                    eje_code = s['eje']
                    sec_code = s['sector']
                    sec_desc = s['descripcion']
                    sec_key = f"{eje_code}-{sec_code}: {sec_desc}"

                    if sec_key not in sector_stats:
                        sector_stats[sec_key] = {
                            'eje': eje_code,
                            'sector': sec_code,
                            'descripcion': sec_desc,
                            'servicios_ponderados': 0.0,
                            'ingreso_ponderado': 0.0,
                            'cis_set': set()
                        }
                    sector_stats[sec_key]['servicios_ponderados'] += w_serv
                    sector_stats[sec_key]['ingreso_ponderado'] += w_ing
                    sector_stats[sec_key]['cis_set'].add(cis)

                    eje_key = f"Eje {eje_code}"
                    if eje_key not in eje_stats:
                        eje_stats[eje_key] = {
                            'eje': eje_code,
                            'servicios': 0.0,
                            'ingreso': 0.0
                        }
                    eje_stats[eje_key]['servicios'] += w_serv
                    eje_stats[eje_key]['ingreso'] += w_ing
            else:
                servicios_sin_sector += 1
                ingreso_sin_sector += ing

                # Conteo de alertas por CIS
                if cis not in cis_unassigned_counts:
                    cis_unassigned_counts[cis] = {
                        'cis': cis,
                        'descripcion': desc_serv,
                        'division': div,
                        'laboratorio': lab,
                        'servicios_count': 0,
                        'ingreso_total': 0.0
                    }
                cis_unassigned_counts[cis]['servicios_count'] += 1
                cis_unassigned_counts[cis]['ingreso_total'] += ing

                # Conteo de alertas por Laboratorio
                if lab not in lab_unassigned_counts:
                    lab_unassigned_counts[lab] = {
                        'laboratorio': lab,
                        'division': div,
                        'servicios_count': 0,
                        'ingreso_total': 0.0
                    }
                lab_unassigned_counts[lab]['servicios_count'] += 1
                lab_unassigned_counts[lab]['ingreso_total'] += ing

        pct_serv_sin_sector = round((servicios_sin_sector / total_servicios) * 100.0, 2) if total_servicios > 0 else 0.0
        pct_serv_con_sector = round(100.0 - pct_serv_sin_sector, 2)
        pct_ing_sin_sector = round((ingreso_sin_sector / total_ingreso) * 100.0, 2) if total_ingreso > 0 else 0.0
        pct_ing_con_sector = round(100.0 - pct_ing_sin_sector, 2)

        # Formatear Sectores
        lista_sectores = []
        for k, v in sector_stats.items():
            w_s = round(v['servicios_ponderados'], 2)
            w_i = round(v['ingreso_ponderado'], 2)
            pct_s = round((w_s / total_servicios) * 100.0, 2) if total_servicios > 0 else 0.0
            pct_s_asig = round((w_s / servicios_con_sector) * 100.0, 2) if servicios_con_sector > 0 else 0.0
            lista_sectores.append({
                'sector_full': k,
                'eje': v['eje'],
                'sector': v['sector'],
                'descripcion': v['descripcion'],
                'servicios': w_s,
                'pct_servicios_total': pct_s,
                'pct_servicios_asignados': pct_s_asig,
                'ingreso': w_i,
                'num_cis': len(v['cis_set'])
            })
        lista_sectores.sort(key=lambda x: x['servicios'], reverse=True)

        # Formatear Ejes
        lista_ejes = []
        nombres_ejes_map = {
            'I': 'Eje I: Bienestar, Salud y Sustentabilidad',
            'II': 'Eje II: Comercio Nacional e Internacional',
            'III': 'Eje III: Competitividad e Infraestructura Industrial'
        }
        colores_ejes = {
            'I': '#10b981',   # Emerald/Green
            'II': '#f59e0b',  # Amber/Yellow
            'III': '#3b82f6'  # Blue
        }
        for ek, ev in eje_stats.items():
            w_s = round(ev['servicios'], 2)
            w_i = round(ev['ingreso'], 2)
            pct_s = round((w_s / total_servicios) * 100.0, 2) if total_servicios > 0 else 0.0
            eje_code = ev['eje']
            lista_ejes.append({
                'eje': eje_code,
                'nombre': nombres_ejes_map.get(eje_code, f"Eje {eje_code}"),
                'servicios': w_s,
                'pct_servicios': pct_s,
                'ingreso': w_i,
                'color': colores_ejes.get(eje_code, '#6366f1')
            })
        lista_ejes.sort(key=lambda x: x['servicios'], reverse=True)

        # Top CIS y Labs unassigned
        top_unassigned_cis = sorted(cis_unassigned_counts.values(), key=lambda x: x['servicios_count'], reverse=True)[:30]
        top_unassigned_labs = sorted(lab_unassigned_counts.values(), key=lambda x: x['servicios_count'], reverse=True)[:15]

        return {
            'resumen': {
                'total_servicios': total_servicios,
                'servicios_con_sector': int(servicios_con_sector),
                'servicios_sin_sector': servicios_sin_sector,
                'pct_con_sector': pct_serv_con_sector,
                'pct_sin_sector': pct_serv_sin_sector,
                'ingreso_total': total_ingreso,
                'ingreso_con_sector': ingreso_con_sector,
                'ingreso_sin_sector': ingreso_sin_sector,
                'pct_ingreso_sin_sector': pct_ing_sin_sector,
                'status_alerta': 'ALERTA' if pct_serv_sin_sector > 0 else 'OK'
            },
            'por_eje': lista_ejes,
            'por_sector': lista_sectores,
            'unassigned_cis': top_unassigned_cis,
            'unassigned_labs': top_unassigned_labs
        }

    def enrich_catalog_with_demand(self):
        """Cruza el catálogo de servicios con las transacciones históricas de entregables para calcular demanda e ingresos."""
        if self.transacciones_df is None or len(self.transacciones_df) == 0:
            return

        # Agrupar transacciones por CIS
        demand_stats = self.transacciones_df.groupby('clave_servicio').agg(
            total_entregados=('id_orden', 'count'),
            ingresos_totales=('monto_total', 'sum')
        ).to_dict(orient='index')

        for item in self.catalogo_servicios_list:
            cis = item['cis']
            stats = demand_stats.get(cis, {'total_entregados': 0, 'ingresos_totales': 0.0})
            item['total_entregados_historico'] = int(stats['total_entregados'])
            item['ingresos_historico'] = round(float(stats['ingresos_totales']), 2)

    def get_catalogo_asignaciones_opciones(self):
        """Retorna las opciones de filtrado y autocompletado para la sección de asignaciones."""
        # Direcciones únicas
        divs = sorted(list(set(item['division'] for item in self.catalogo_servicios_list if item['division'])))
        divisiones_opciones = []
        for d in divs:
            nom = self.excel_divisiones_map.get(d, f"Dirección {d}")
            divisiones_opciones.append({'id': d, 'codigo': d, 'nombre': nom})

        # Laboratorios por dirección
        labs_por_div = collections.defaultdict(list)
        for item in self.catalogo_servicios_list:
            d = item['division']
            l = item['laboratorio']
            if d and l and l not in labs_por_div[d]:
                labs_por_div[d].append(l)
        for d in labs_por_div:
            labs_por_div[d].sort()

        # Lista de Sistemas Maestros (con sus Patrones Nacionales vinculados para filtrado jerárquico)
        sistemas_list = []
        for s in self.sistemas_maestros:
            pns_sist = []
            s_obj = self.mm_sistemas_dict.get(s['descripcion']) or self.mm_sistemas_dict.get(s['clave'])
            if s_obj and 'pns' in s_obj:
                pns_sist = [p['clave'] for p in s_obj['pns']]
            elif s['clave'] in self.system_to_pn:
                pns_sist = [p['codigo'] for p in self.system_to_pn[s['clave']]]

            sistemas_list.append({
                'id': s['id'],
                'clave': s['clave'],
                'descripcion': s['descripcion'],
                'direccion': s['direccion'],
                'pns': pns_sist,
                'label': f"{s['clave']} - {s['descripcion']}" if s['clave'] else s['descripcion']
            })

        # Lista de Patrones Maestros (con sus Sistemas vinculados para filtrado jerárquico)
        patrones_list = []
        for p in self.patrones_maestros:
            sists_pn = []
            p_obj = self.mm_pns_dict.get(p['clave'])
            if p_obj and 'sistemas' in p_obj:
                sists_pn = [sis['nombre'] for sis in p_obj['sistemas']]

            patrones_list.append({
                'id': p['id'],
                'clave': p['clave'],
                'nombre': p['nombre'],
                'direccion': p['direccion'],
                'sistemas': sists_pn,
                'label': f"{p['clave']} - {p['nombre']}"
            })

        return {
            'divisiones': divisiones_opciones,
            'laboratorios_por_division': dict(labs_por_div),
            'sistemas_maestros': sistemas_list,
            'patrones_maestros': patrones_list,
            'estados_disponibles': [
                {'id': 'TODOS', 'nombre': 'Todos los Estados', 'color': 'gray'},
                {'id': 'HUERFANO', 'nombre': 'Sin Asignar', 'color': '#ef4444'},
                {'id': 'SOLO_SISTEMA', 'nombre': 'Solo SM', 'color': '#0d9488'},
                {'id': 'SOLO_PATRON', 'nombre': 'Solo PN', 'color': '#059669'},
                {'id': 'COMPLETO', 'nombre': 'SM + PN', 'color': '#10b981'}
            ]
        }

    def get_catalogo_asignaciones_data(self, divisiones=None, laboratorios=None, sistema_id=None, patron_clave=None, estado=None, search=None, page=1, page_size=25, sort_by='demanda', sort_dir='desc'):
        """
        Filtra, busca, ordena y pagina el catálogo completo de asignaciones de servicios.
        Calcula también KPIs del subconjunto filtrado.
        """
        if not self.catalogo_servicios_list:
            return {
                'kpis': self.catalogo_kpis,
                'servicios': [],
                'total_filas': 0,
                'page': page,
                'page_size': page_size,
                'total_paginas': 0
            }

        filtered = list(self.catalogo_servicios_list)

        # 1. Filtro de División
        if divisiones:
            div_set = set()
            if isinstance(divisiones, str):
                for part in divisiones.split(','):
                    p = part.strip()
                    if p and p.lower() not in ['todos', 'todas', '']:
                        div_set.add(p)
            elif isinstance(divisiones, (list, set)):
                for d in divisiones:
                    if str(d).strip() and str(d).strip().lower() not in ['todos', 'todas', '']:
                        div_set.add(str(d).strip())
            if div_set:
                filtered = [s for s in filtered if s['division'] in div_set]

        # 2. Filtro de Laboratorio
        if laboratorios:
            lab_set = set()
            if isinstance(laboratorios, str):
                for part in laboratorios.split(','):
                    p = part.strip()
                    if p and p.lower() not in ['todos', 'todos los laboratorios', '']:
                        lab_set.add(p)
            elif isinstance(laboratorios, (list, set)):
                for l in laboratorios:
                    if str(l).strip() and str(l).strip().lower() not in ['todos', 'todos los laboratorios', '']:
                        lab_set.add(str(l).strip())
            if lab_set:
                filtered = [s for s in filtered if s['laboratorio'] in lab_set]

        # 3. Filtro por Sistema (por id o clave)
        if sistema_id and str(sistema_id).strip().lower() not in ['todos', 'todas', '']:
            sis_query = str(sistema_id).strip()
            def match_sis(s):
                for sk, sdata in s['sistemas'].items():
                    if str(sdata.get('id', '')) == sis_query: return True
                    if str(sdata.get('clave', '')).lower() == sis_query.lower(): return True
                    if sis_query.lower() in str(sdata.get('descripcion', '')).lower(): return True
                return False
            filtered = [s for s in filtered if match_sis(s)]

        # 4. Filtro por Patrón Nacional (por clave)
        if patron_clave and str(patron_clave).strip().lower() not in ['todos', 'todas', '']:
            pn_query = str(patron_clave).strip().lower()
            def match_pn(s):
                for pk in s['patrones_directos']:
                    if pn_query in pk.lower(): return True
                for pk in s['patrones_via_sistema']:
                    if pn_query in pk.lower(): return True
                return False
            filtered = [s for s in filtered if match_pn(s)]

        # 5. Filtro por Estado de Calidad (con soporte para alias como SM_PN, SM_O_PN, SIN_ASIGNAR)
        if estado and str(estado).strip().upper() not in ['TODOS', 'TODAS', '']:
            est_query = str(estado).strip().upper()
            if est_query in ['COMPLETO', 'SM_PN', 'SM+PN']:
                filtered = [s for s in filtered if s['estado_calidad'] == 'COMPLETO']
            elif est_query in ['HUERFANO', 'SIN_ASIGNAR', 'SINASIGNAR']:
                filtered = [s for s in filtered if s['estado_calidad'] == 'HUERFANO']
            elif est_query in ['SM_O_PN', 'PARCIAL']:
                filtered = [s for s in filtered if s['estado_calidad'] in ['SOLO_SISTEMA', 'SOLO_PATRON']]
            elif est_query in ['SOLO_SISTEMA', 'SOLO_SM']:
                filtered = [s for s in filtered if s['estado_calidad'] == 'SOLO_SISTEMA']
            elif est_query in ['SOLO_PATRON', 'SOLO_PN']:
                filtered = [s for s in filtered if s['estado_calidad'] == 'SOLO_PATRON']
            else:
                filtered = [s for s in filtered if s['estado_calidad'] == est_query]

        # 6. Búsqueda Universal (por CIS, Código, Descripción, Nombre Sistema, Clave PN)
        if search and str(search).strip():
            sq = str(search).strip().lower()
            def match_search(s):
                if sq in s['cis'].lower(): return True
                if sq in s['descripcion'].lower(): return True
                if sq in s['clave_serv'].lower(): return True
                if sq in s['nombre_division'].lower(): return True
                if sq in s['nombre_lab'].lower(): return True
                for sdata in s['sistemas'].values():
                    if sq in sdata.get('clave', '').lower() or sq in sdata.get('descripcion', '').lower():
                        return True
                for pcode, pdata in s['patrones_directos'].items():
                    if sq in pcode.lower() or sq in pdata.get('nombre', '').lower():
                        return True
                for pcode, pdata in s['patrones_via_sistema'].items():
                    if sq in pcode.lower() or sq in pdata.get('nombre', '').lower():
                        return True
                return False
            filtered = [s for s in filtered if match_search(s)]

        # KPIs del conjunto filtrado
        total_filas = len(filtered)
        tot_comp = sum(1 for s in filtered if s['estado_calidad'] == 'COMPLETO')
        tot_solo_sis = sum(1 for s in filtered if s['estado_calidad'] == 'SOLO_SISTEMA')
        tot_solo_pn = sum(1 for s in filtered if s['estado_calidad'] == 'SOLO_PATRON')
        tot_huerfano = sum(1 for s in filtered if s['estado_calidad'] == 'HUERFANO')
        serv_con_demanda = sum(1 for s in filtered if s.get('total_entregados_historico', 0) > 0)
        ingresos_totales_filtro = sum(s.get('ingresos_historico', 0.0) for s in filtered)

        kpis_filtro = {
            'total_servicios': total_filas,
            'sm_pn': tot_comp,
            'pct_sm_pn': round((tot_comp / total_filas * 100.0), 1) if total_filas > 0 else 0.0,
            'sm_o_pn': tot_solo_sis + tot_solo_pn,
            'solo_sm': tot_solo_sis,
            'solo_pn': tot_solo_pn,
            'sin_asignar': tot_huerfano,
            'pct_sin_asignar': round((tot_huerfano / total_filas * 100.0), 1) if total_filas > 0 else 0.0,
            # Aliases de compatibilidad
            'completos': tot_comp,
            'pct_completos': round((tot_comp / total_filas * 100.0), 1) if total_filas > 0 else 0.0,
            'solo_sistema': tot_solo_sis,
            'solo_patron': tot_solo_pn,
            'huerfanos': tot_huerfano,
            'pct_huerfanos': round((tot_huerfano / total_filas * 100.0), 1) if total_filas > 0 else 0.0,
            'servicios_con_demanda': serv_con_demanda,
            'ingresos_totales': round(ingresos_totales_filtro, 2)
        }

        # 7. Ordenamiento
        is_reverse = (sort_dir.lower() == 'desc')
        if sort_by == 'demanda':
            filtered.sort(key=lambda x: (x.get('total_entregados_historico', 0), x.get('ingresos_historico', 0.0)), reverse=is_reverse)
        elif sort_by == 'ingreso':
            filtered.sort(key=lambda x: x.get('ingresos_historico', 0.0), reverse=is_reverse)
        elif sort_by == 'cis':
            filtered.sort(key=lambda x: x['cis'], reverse=is_reverse)
        elif sort_by == 'division':
            filtered.sort(key=lambda x: (x['division'], x['laboratorio'], x['cis']), reverse=is_reverse)
        elif sort_by == 'estado':
            filtered.sort(key=lambda x: x['estado_calidad'], reverse=is_reverse)
        else:
            filtered.sort(key=lambda x: (x.get('total_entregados_historico', 0)), reverse=True)

        # 8. Paginación
        try:
            page = max(1, int(page))
            page_size = max(1, min(100, int(page_size)))
        except (ValueError, TypeError):
            page = 1
            page_size = 25

        total_paginas = (total_filas + page_size - 1) // page_size if total_filas > 0 else 1
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size
        paginated_servicios = filtered[start_idx:end_idx]

        # Formatear salida para el frontend
        servicios_out = []
        for s in paginated_servicios:
            sistemas_fmt = list(s['sistemas'].values())
            pns_dir_fmt = list(s['patrones_directos'].values())
            pns_via_fmt = list(s['patrones_via_sistema'].values())

            servicios_out.append({
                'id_cserv': s['id_cserv'],
                'cis': s['cis'],
                'descripcion': s['descripcion'],
                'tipo_servicio': s['tipo_servicio'],
                'division': s['division'],
                'nombre_division': s['nombre_division'],
                'laboratorio': s['laboratorio'],
                'nombre_lab': s['nombre_lab'],
                'estado_calidad': s['estado_calidad'],
                'sistemas': sistemas_fmt,
                'patrones_directos': pns_dir_fmt,
                'patrones_via_sistema': pns_via_fmt,
                'total_entregados_historico': s.get('total_entregados_historico', 0),
                'ingresos_historico': s.get('ingresos_historico', 0.0)
            })

        return {
            'kpis': kpis_filtro,
            'servicios': servicios_out,
            'total_filas': total_filas,
            'page': page,
            'page_size': page_size,
            'total_paginas': total_paginas
        }



