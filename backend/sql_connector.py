"""
sql_connector.py - Conector centralizado para SQL Server en CENAM
Fuente authoritative para:
- [SCS_NP].[SCSAdmin].[vServicios700v4]
- [SCS_NP].[SCSAdmin].[vServicioSistemaPatron]
"""
import os
import json
import pandas as pd

CONFIG_FILE = os.path.join(os.path.dirname(__file__), 'sql_config.json')

class SQLServerConnector:
    def __init__(self):
        self.config = self.load_config()
        
    def load_config(self):
        cfg = {
            'enabled': True,
            'scs_admin_enabled': True,
            'server': '',
            'database': 'SCS_NP',
            'schema': 'SCSAdmin',
            'schema_estrategia': 'Estrategia',
            'view_servicios': 'vServicios700v2',
            'view_sistemas_patron': 'vServicioSistemaPatron',
            'view_servicio_sector': 'vServicioSector',
            'trusted_connection': False,
            'username': '',
            'password': '',
            'driver': 'ODBC Driver 18 for SQL Server'
        }
        if os.path.exists(CONFIG_FILE):
            try:
                with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
                    cfg.update(json.load(f))
            except Exception:
                pass
        # Permitir sobrescritura vía variables de entorno (ideal para Koyeb / nube)
        env_map = {
            'SQL_SERVER': 'server',
            'SQL_DATABASE': 'database',
            'SQL_SCHEMA': 'schema',
            'SQL_SCHEMA_ESTRATEGIA': 'schema_estrategia',
            'SQL_USER': 'username',
            'SQL_PASSWORD': 'password',
            'SQL_DRIVER': 'driver',
        }
        for env_key, cfg_key in env_map.items():
            val = os.environ.get(env_key)
            if val is not None and val.strip() != '':
                cfg[cfg_key] = val.strip()
        if os.environ.get('SQL_TRUSTED_CONNECTION'):
            cfg['trusted_connection'] = os.environ.get('SQL_TRUSTED_CONNECTION', '').lower() in ('1', 'true', 'yes')
        if os.environ.get('SCS_ADMIN_ENABLED') is not None:
            cfg['scs_admin_enabled'] = os.environ.get('SCS_ADMIN_ENABLED', '').strip().lower() not in ('0', 'false', 'no')
        return cfg
        
    def save_config(self, new_config):
        self.config.update(new_config)
        with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
            json.dump(self.config, f, indent=2, ensure_ascii=False)
        return self.config

    def get_connection_string(self):
        driver = self.config.get('driver', 'ODBC Driver 18 for SQL Server')
        server = self.config.get('server', '').strip()
        database = self.config.get('database', 'SCS_NP').strip()
        
        if self.config.get('trusted_connection', False):
            return f"DRIVER={{{driver}}};SERVER={server};DATABASE={database};Trusted_Connection=yes;TrustServerCertificate=yes;"
        else:
            usr = self.config.get('username', '').strip()
            pwd = self.config.get('password', '').strip()
            return f"DRIVER={{{driver}}};SERVER={server};DATABASE={database};UID={usr};PWD={pwd};TrustServerCertificate=yes;"

    def test_connection(self):
        """Valida conectividad y permisos a las dos vistas principales."""
        if not self.config.get('server'):
            return {'success': False, 'message': 'Servidor no especificado.'}
            
        try:
            import pyodbc
        except ImportError:
            return {'success': False, 'message': 'Librería pyodbc no instalada.'}

        try:
            conn_str = self.get_connection_string()
            conn = pyodbc.connect(conn_str, timeout=6)
            cursor = conn.cursor()
            
            # Validar versión
            cursor.execute("SELECT @@VERSION")
            ver = cursor.fetchone()
            
            # Validar existencia de las vistas
            schema = self.config.get('schema', 'SCSAdmin')
            v_serv = self.config.get('view_servicios', 'vServicios700v2')
            v_sis = self.config.get('view_sistemas_patron', 'vServicioSistemaPatron')
            v_sec = self.config.get('view_servicio_sector', 'vServicioSector')
            
            cursor.execute(f"SELECT COUNT(*) FROM [{self.config['database']}].[{schema}].[{v_serv}]")
            count_serv = cursor.fetchone()[0]
            
            cursor.execute(f"SELECT COUNT(*) FROM [{self.config['database']}].[{schema}].[{v_sis}]")
            count_sis = cursor.fetchone()[0]
            
            cursor.execute(f"SELECT COUNT(*) FROM [{self.config['database']}].[{schema}].[{v_sec}]")
            count_sec = cursor.fetchone()[0]
            
            conn.close()
            return {
                'success': True,
                'version': str(ver[0]).split('\n')[0] if ver else 'OK',
                'servicios_count': count_serv,
                'sistemas_patron_count': count_sis,
                'servicio_sector_count': count_sec
            }
        except Exception as e:
            return {'success': False, 'message': str(e)}

    def introspect_views(self):
        """Inspecciona las columnas reales de las vistas en SQL Server."""
        import pyodbc
        conn_str = self.get_connection_string()
        conn = pyodbc.connect(conn_str)
        cursor = conn.cursor()
        
        schema = self.config.get('schema', 'SCSAdmin')
        v_serv = self.config.get('view_servicios', 'vServicios700v2')
        v_sis = self.config.get('view_sistemas_patron', 'vServicioSistemaPatron')
        v_sec = self.config.get('view_servicio_sector', 'vServicioSector')
        
        q = f"""
        SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE 
        FROM [{self.config['database']}].INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = '{schema}' AND TABLE_NAME IN ('{v_serv}', '{v_sis}', '{v_sec}')
        ORDER BY TABLE_NAME, ORDINAL_POSITION
        """
        cursor.execute(q)
        cols = cursor.fetchall()
        conn.close()
        
        resultado = {v_serv: [], v_sis: [], v_sec: []}
        for row in cols:
            tbl, col, dtype = row
            if tbl in resultado:
                resultado[tbl].append({'columna': col, 'tipo': dtype})
        return resultado

    def fetch_authoritative_data(self):
        """
        Lee directamente de SQL Server:
        1. [SCS_NP].[SCSAdmin].[vServicios700v2]
        2. [SCS_NP].[SCSAdmin].[vServicioSistemaPatron]
        3. [SCS_NP].[SCSAdmin].[vServicioSector]
        """
        import pyodbc
        conn_str = self.get_connection_string()
        conn = pyodbc.connect(conn_str)
        
        schema = self.config.get('schema', 'SCSAdmin')
        v_serv = self.config.get('view_servicios', 'vServicios700v2')
        v_sis = self.config.get('view_sistemas_patron', 'vServicioSistemaPatron')
        v_sec = self.config.get('view_servicio_sector', 'vServicioSector')
        
        df_servicios = pd.read_sql(f"SELECT * FROM [{self.config['database']}].[{schema}].[{v_serv}]", conn)
        df_sistemas = pd.read_sql(f"SELECT * FROM [{self.config['database']}].[{schema}].[{v_sis}]", conn)
        df_sector = pd.read_sql(f"SELECT * FROM [{self.config['database']}].[{schema}].[{v_sec}]", conn)
        
        conn.close()
        return df_servicios, df_sistemas, df_sector
