import os
import sys
import unittest
from unittest.mock import MagicMock, patch

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

os.environ['DASHBOARD_ACCESS_KEY'] = 'TEST_CLAVE_2026'

from app import app


class TestSaludInfraestructura(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def _login_headers(self):
        res = self.client.post('/api/auth/login', json={'clave': 'TEST_CLAVE_2026'})
        self.assertEqual(res.status_code, 200)
        return {'Authorization': f"Bearer {res.get_json()['token']}"}

    def test_01_salud_endpoints_require_auth(self):
        for method, path in [
            ('GET', '/api/salud/estatus'),
            ('GET', '/api/salud/equipos'),
            ('GET', '/api/salud/resumen-gerencial'),
            ('POST', '/api/salud/servicios-condicion'),
        ]:
            res = self.client.open(path, method=method)
            self.assertEqual(res.status_code, 401, f"{method} {path} debe devolver 401 sin login")

    @patch('infraestructura_salud_routes.pyodbc.connect')
    def test_02_estatus_catalog_crud(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        headers = self._login_headers()
        bad_pwd = self.client.post(
            '/api/salud/estatus',
            json={'codigo': 'CALIBRACION', 'nombre': 'En calibración', 'estatus_password': 'WRONG'},
            headers=headers
        )
        self.assertEqual(bad_pwd.status_code, 403)

        bad = self.client.post('/api/salud/estatus', json={'codigo': '', 'estatus_password': 'ESTATUS2026!'}, headers=headers)
        self.assertEqual(bad.status_code, 400)

        ok = self.client.post(
            '/api/salud/estatus',
            json={'codigo': 'CALIBRACION', 'nombre': 'En calibración externa', 'color_hex': '#0284c7', 'es_problema': True, 'estatus_password': 'ESTATUS2026!'},
            headers=headers
        )
        self.assertEqual(ok.status_code, 200)
        self.assertTrue(ok.get_json()['success'])
        mock_conn.commit.assert_called()

    @patch('infraestructura_salud_routes.pyodbc.connect')
    def test_03_equipos_paginated_search_and_crud(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_cursor.fetchone.side_effect = [
            [1],  # _ensure_equipos_seeded COUNT(*) WHERE NoInventario IS NOT NULL
            [1],  # SELECT COUNT(*) paginated
            [1099]  # SELECT MAX(IdEquipo)+1 if needed
        ]
        mock_cursor.fetchall.side_effect = [
            [(1001, '510308103197', 'Multímetro', 'Fluke', '8588A', 'FLK-001', 101, 'Laura', 1, 'COMPLETO', 'Completo', '#16a34a', 0, 'OK')],
            [],  # trSistemaEquipo
            []   # trPatronEquipo
        ]
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        headers = self._login_headers()
        res = self.client.get('/api/salud/equipos?search=Fluke&page=1&page_size=20', headers=headers)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data['total'], 1)
        self.assertEqual(data['equipos'][0]['id_equipo'], 1001)

        post_res = self.client.post(
            '/api/salud/equipos',
            json={'id_equipo': 1099, 'descripcion': 'Equipo prueba', 'marca': 'Fluke', 'id_estatus': 1},
            headers=headers
        )
        self.assertEqual(post_res.status_code, 200)
        self.assertTrue(post_res.get_json()['success'])

    @patch('infraestructura_salud_routes.pyodbc.connect')
    def test_04_composicion_sm_y_pn(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        headers = self._login_headers()
        res_sm = self.client.post(
            '/api/salud/sistemas/13/estado',
            json={'id_estatus': 2, 'observaciones': 'Operando parcial', 'equipos': [{'id_equipo': 1001, 'es_critico': True}]},
            headers=headers
        )
        self.assertEqual(res_sm.status_code, 200)
        self.assertTrue(res_sm.get_json()['success'])

        res_pn = self.client.post(
            '/api/salud/patrones/33/estado',
            json={'id_estatus': 3, 'observaciones': 'Equipo dañado', 'equipos': [{'id_equipo': 1002, 'es_critico': True}]},
            headers=headers
        )
        self.assertEqual(res_pn.status_code, 200)
        self.assertTrue(res_pn.get_json()['success'])

    @patch('infraestructura_salud_routes.pyodbc.connect')
    def test_05_servicio_condicion_validation_and_save(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        headers = self._login_headers()
        bad = self.client.post(
            '/api/salud/servicios-condicion',
            json={'cis': '410-E009-001-CC', 'estatus_servicio': 'INVALIDO'},
            headers=headers
        )
        self.assertEqual(bad.status_code, 400)

        ok = self.client.post(
            '/api/salud/servicios-condicion',
            json={
                'cis': '410-E009-001-CC',
                'origen_tipo': 'SM',
                'origen_id': 13,
                'estatus_servicio': 'CON_CONDICION',
                'por_sustitucion_equipo': True,
                'aumento_incertidumbre': True,
                'incremento_tiempo': False,
                'otra_condicion': 'Uso de patrón secundario',
                'observaciones': 'Validado por laboratorio'
            },
            headers=headers
        )
        self.assertEqual(ok.status_code, 200)
        self.assertTrue(ok.get_json()['success'])

    def test_06_backup_matriz_cis_loaded(self):
        from data_manager import DataManager
        backup_xlsx = os.path.abspath(os.path.join(BASE_DIR, '..', 'SistemasServicios_PN_SQL 1.xlsx'))
        if not os.path.exists(backup_xlsx):
            self.skipTest('Respaldo SistemasServicios_PN_SQL 1.xlsx no presente')
        dm_test = DataManager.__new__(DataManager)
        dm_test.sistemas_maestros = []
        dm_test.patrones_maestros = []
        dm_test.service_to_systems = {}
        dm_test.service_to_direct_pn = {}
        import collections
        dm_test.div_to_labs_map = collections.defaultdict(set)
        ok = dm_test.load_backup_sm_pn_catalogs()
        self.assertTrue(ok)
        self.assertGreater(len(dm_test.service_to_systems), 1000)
        self.assertGreater(len(dm_test.service_to_direct_pn), 200)

    def test_07_equipos_costeo_excel_parsed(self):
        from infraestructura_salud_routes import parse_equipos_costeo_excel, DEFAULT_EQUIPOS_EXCEL
        if not os.path.exists(DEFAULT_EQUIPOS_EXCEL):
            self.skipTest('Equipos costeo.xlsx no presente')
        items = parse_equipos_costeo_excel(DEFAULT_EQUIPOS_EXCEL)
        self.assertEqual(len(items), 1808)
        invs = {it['no_inventario'] for it in items}
        self.assertIn('510308103197', invs)
        self.assertIn('C00099', invs)

    def test_08_costeo_servicio_excel_parsed(self):
        from infraestructura_salud_routes import parse_equipos_costeo_servicio_excel, DEFAULT_COSTEO_SERVICIO_EXCEL
        if not os.path.exists(DEFAULT_COSTEO_SERVICIO_EXCEL):
            self.skipTest('Equipos costeo_servicio.xlsx no presente')
        parsed = parse_equipos_costeo_servicio_excel(DEFAULT_COSTEO_SERVICIO_EXCEL)
        self.assertEqual(parsed['duplicados_omitidos'], 30)
        self.assertEqual(len(parsed['relaciones']), 12616)
        self.assertIn('CN-OYPY4N 64180-26B-11PS', parsed['equipos_meta'])

    @patch('infraestructura_salud_routes.pyodbc.connect')
    def test_09_sugerir_equipos_desde_cis_con_inconsistencias(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_cursor.fetchone.return_value = [1]  # _ensure_costeo_servicio_seeded
        mock_cursor.fetchall.side_effect = [
            [(1001, '510308103197', 'Multímetro', 'Fluke', '8588A', 'FLK-001', 'PARCIAL', 'Parcial', '#d97706', 1, 2)],
            [('410-E009-001-CC',)]
        ]
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        headers = self._login_headers()
        res = self.client.post(
            '/api/salud/costeo-servicio/sugerir-equipos',
            json={'cis_list': ['410-E009-001-CC', '999-NOEXISTE-001'], 'target_tipo': 'SM', 'target_id': 999},
            headers=headers
        )
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(len(data['equipos']), 1)
        self.assertGreaterEqual(len(data['inconsistencias']), 2)

    def test_10_jerarquia_permisos_area_700_y_3_digitos(self):
        from auth import user_can_edit_division
        u_admin = {'rol': 'ADMIN', 'division': ''}
        u_700 = {'rol': 'AREA', 'division': '700'}
        u_730 = {'rol': 'AREA', 'division': '730'}
        u_cons = {'rol': 'CONSULTA', 'division': '700'}

        self.assertTrue(user_can_edit_division(u_admin, '410'))
        self.assertTrue(user_can_edit_division(u_700, '710'))
        self.assertTrue(user_can_edit_division(u_700, '730'))
        self.assertTrue(user_can_edit_division(u_700, '740'))
        self.assertFalse(user_can_edit_division(u_700, '410'))
        self.assertFalse(user_can_edit_division(u_700, '610'))
        self.assertTrue(user_can_edit_division(u_730, '730'))
        self.assertFalse(user_can_edit_division(u_730, '740'))
        self.assertFalse(user_can_edit_division(u_cons, '730'))

    @patch('infraestructura_salud_routes.pyodbc.connect')
    def test_11_equipo_uso_otras_areas_advertencia(self, mock_connect):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_cursor.fetchall.side_effect = [
            [(1001, 13)],  # trSistemaEquipo
            []             # trPatronEquipo
        ]
        mock_conn.cursor.return_value = mock_cursor
        mock_connect.return_value = mock_conn

        from app import dm
        orig_sm = dm.sistemas_maestros
        dm.sistemas_maestros = [{'id': 13, 'clave': 'SM-13', 'descripcion': 'Sistema Capacitancia', 'direccion': '410'}]
        try:
            headers = self._login_headers()
            res = self.client.post(
                '/api/salud/equipos/uso-areas',
                json={'equipos_ids': [1001], 'target_division': '730', 'target_tipo': 'SM', 'target_id': 99},
                headers=headers
            )
            self.assertEqual(res.status_code, 200)
            advs = res.get_json()['advertencias']
            self.assertEqual(len(advs), 1)
            self.assertEqual(advs[0]['otra_area'], '410')
        finally:
            dm.sistemas_maestros = orig_sm


if __name__ == '__main__':
    unittest.main(verbosity=2)
