import os
import sys
import unittest
from unittest.mock import MagicMock, patch

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

os.environ['DASHBOARD_ACCESS_KEY'] = 'TEST_CLAVE_2026'

from app import app
from excel_estrategia_loader import parse_estrategia_excel, DEFAULT_EXCEL_PATH


class TestAuthAndEstrategia(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def _login_headers(self):
        res = self.client.post('/api/auth/login', json={'clave': 'TEST_CLAVE_2026'})
        self.assertEqual(res.status_code, 200)
        token = res.get_json()['token']
        return {'Authorization': f'Bearer {token}'}

    def test_01_unauthenticated_requests_blocked(self):
        protected_paths = [
            ('GET', '/api/kpis'),
            ('GET', '/api/filtros'),
            ('GET', '/api/estrategia/resumen'),
            ('GET', '/api/estrategia/proyectos'),
            ('POST', '/api/estrategia/proyecto/1/relaciones'),
            ('GET', '/tour'),
        ]
        for method, path in protected_paths:
            res = self.client.open(path, method=method)
            self.assertEqual(res.status_code, 401, f"{method} {path} debe devolver 401 sin login")

    def test_02_login_invalid_key(self):
        res = self.client.post('/api/auth/login', json={'clave': 'CLAVE_INCORRECTA'})
        self.assertEqual(res.status_code, 401)
        data = res.get_json()
        self.assertFalse(data['success'])

        st = self.client.get('/api/auth/status')
        self.assertEqual(st.status_code, 200)
        self.assertFalse(st.get_json()['authenticated'])

    def test_03_login_valid_key_and_logout(self):
        res = self.client.post('/api/auth/login', json={'clave': 'TEST_CLAVE_2026'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data['success'])
        self.assertIn('token', data)

        st = self.client.get('/api/auth/status', headers={'Authorization': f"Bearer {data['token']}"})
        self.assertTrue(st.get_json()['authenticated'])

        out = self.client.post('/api/auth/logout')
        self.assertEqual(out.status_code, 200)
        st_after = self.client.get('/api/auth/status')
        self.assertFalse(st_after.get_json()['authenticated'])

    @patch('estrategia_routes.pyodbc.connect')
    def test_04_proyecto_relaciones_crud(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        headers = self._login_headers()
        payload = {
            'requiere_sm_pn': True,
            'sistemas_ids': [1, 2],
            'equipos_cartera_ids': [5],
            'patrones_ids': [3, 4],
            'observaciones': 'Prueba unitaria 0..N'
        }
        res = self.client.post('/api/estrategia/proyecto/10/relaciones', json=payload, headers=headers)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.get_json()['success'])
        mock_conn.commit.assert_called_once()
        # 1 UPDATE + 1 DELETE PS + 2 SM + 1 Cartera + 1 DELETE PP + 2 PN = 8 execute calls
        self.assertEqual(mock_cursor.execute.call_count, 8)

    @patch('estrategia_routes.pyodbc.connect')
    def test_05_cartera_clasificar_validation_and_success(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        headers = self._login_headers()

        bad = self.client.post('/api/estrategia/cartera/1/clasificar', json={'tipo_accion': 'INVALIDO'}, headers=headers)
        self.assertEqual(bad.status_code, 400)

        ok_nuevo = self.client.post(
            '/api/estrategia/cartera/1/clasificar',
            json={'tipo_accion': 'NUEVO_SM', 'sistemas_ids': [99], 'patrones_ids': []},
            headers=headers
        )
        self.assertEqual(ok_nuevo.status_code, 200)
        self.assertEqual(ok_nuevo.get_json()['tipo_accion'], 'NUEVO_SM')

        ok_reemplazo = self.client.post(
            '/api/estrategia/cartera/2/clasificar',
            json={'tipo_accion': 'REEMPLAZO_SM', 'sistemas_ids': [1], 'patrones_ids': [2]},
            headers=headers
        )
        self.assertEqual(ok_reemplazo.status_code, 200)
        self.assertEqual(ok_reemplazo.get_json()['tipo_accion'], 'REEMPLAZO_SM')

    @patch('estrategia_routes.pyodbc.connect')
    def test_06_convenio_relaciones(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        headers = self._login_headers()
        res = self.client.post('/api/estrategia/convenio/3/relaciones', json={'proyectos_ids': [1, 4, 7]}, headers=headers)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.get_json()['success'])
        mock_conn.commit.assert_called_once()
        # 1 DELETE + 3 INSERTs = 4 execute calls
        self.assertEqual(mock_cursor.execute.call_count, 4)

    def test_07_excel_parser_handles_anomalies(self):
        if not os.path.exists(DEFAULT_EXCEL_PATH):
            self.skipTest('Archivo Excel base no presente en entorno de prueba')
        parsed = parse_estrategia_excel(DEFAULT_EXCEL_PATH)
        self.assertEqual(len(parsed['lineas_trabajo']), 24)
        self.assertEqual(len(parsed['proyectos']), 85)
        self.assertEqual(len(parsed['convenios']), 43)
        self.assertEqual(len(parsed['cartera']), 62)
        consecutivos = [c['consecutivo'] for c in parsed['cartera']]
        self.assertEqual(len(consecutivos), len(set(consecutivos)))
        self.assertIn(32, consecutivos)
        self.assertGreater(len(parsed['componentes']), 400)
        self.assertTrue(any('20230' in w for w in parsed['warnings']))
        self.assertTrue(any('31' in w and '32' in w for w in parsed['warnings']))

    def test_08_sql_connector_env_override(self):
        from sql_connector import SQLServerConnector
        with patch.dict(os.environ, {
            'SQL_SERVER': 'db.ejemplo.com,1433',
            'SQL_DATABASE': 'DB_TEST',
            'SQL_USER': 'usr_test',
            'SQL_PASSWORD': 'pwd_test',
            'SQL_SCHEMA_ESTRATEGIA': 'EstrategiaTest',
            'SCS_ADMIN_ENABLED': 'false'
        }):
            conn = SQLServerConnector()
            self.assertEqual(conn.config['server'], 'db.ejemplo.com,1433')
            self.assertEqual(conn.config['database'], 'DB_TEST')
            self.assertEqual(conn.config['username'], 'usr_test')
            self.assertEqual(conn.config['schema_estrategia'], 'EstrategiaTest')
            self.assertFalse(conn.config['scs_admin_enabled'])

    def test_09_backup_catalogs_loaded(self):
        from data_manager import DataManager
        backup_xlsx = os.path.abspath(os.path.join(BASE_DIR, '..', 'SistemasServicios_PN_SQL 1.xlsx'))
        if not os.path.exists(backup_xlsx):
            self.skipTest('Respaldo SistemasServicios_PN_SQL 1.xlsx no presente')
        dm_test = DataManager.__new__(DataManager)
        dm_test.sistemas_maestros = []
        dm_test.patrones_maestros = []
        ok = dm_test.load_backup_sm_pn_catalogs()
        self.assertTrue(ok)
        self.assertGreaterEqual(len(dm_test.sistemas_maestros), 150)
        self.assertGreaterEqual(len(dm_test.patrones_maestros), 50)
        self.assertTrue(all('id' in s and 'descripcion' in s for s in dm_test.sistemas_maestros))
        self.assertTrue(all('id' in p and 'clave' in p for p in dm_test.patrones_maestros))


if __name__ == '__main__':
    unittest.main(verbosity=2)
