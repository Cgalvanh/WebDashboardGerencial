from flask import Flask, jsonify, request, send_from_directory, send_file
from flask_cors import CORS
import os
import sys
import json

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from data_manager import DataManager
from sql_connector import SQLServerConnector

FRONTEND_DIST = os.path.abspath(os.path.join(BASE_DIR, '../frontend/dist'))

app = Flask(__name__, static_folder=FRONTEND_DIST, static_url_path='')
CORS(app)

@app.route('/')
def serve_index():
    if os.path.exists(os.path.join(FRONTEND_DIST, 'index.html')):
        return send_from_directory(FRONTEND_DIST, 'index.html')
    return "Frontend no compilado. Ejecute 'npm run build' en la carpeta frontend.", 404

@app.route('/tour')
@app.route('/recorrido')
def serve_tour():
    tour_file = os.path.abspath(os.path.join(BASE_DIR, '../recorrido_guiado_gerencial.html'))
    if os.path.exists(tour_file):
        return send_file(tour_file)
    return "Recorrido guiado no encontrado", 404

# Inicializar DataManager y Conector SQL
dm = DataManager()
sql_conn = SQLServerConnector()

def parse_multi_param(param_name):
    """Extrae valores de parámetros admitiendo listas (?param=a&param=b) o comas (?param=a,b)."""
    values = []
    for item in request.args.getlist(param_name):
        for part in item.split(','):
            p = part.strip()
            if p and p not in values:
                values.append(p)
    return values

def get_filtered_df_from_request():
    """Helper para obtener DataFrame filtrado según los parámetros de la solicitud."""
    # Sincronización automática periódica con SQL Server (TTL de 2 minutos)
    dm.refresh_if_needed(max_age_seconds=120)

    divisiones = parse_multi_param('divisiones')
    laboratorios = parse_multi_param('laboratorios')
    fecha_inicio = request.args.get('fecha_inicio')
    fecha_fin = request.args.get('fecha_fin')
    origen = request.args.get('origen')
    secundario = request.args.get('secundario')
    
    return dm.filter_data(
        divisiones=divisiones if divisiones else None,
        laboratorios=laboratorios if laboratorios else None,
        fecha_inicio=fecha_inicio,
        fecha_fin=fecha_fin,
        origen=origen,
        secundario=secundario
    )

@app.route('/api/reload', methods=['GET', 'POST'])
def reload_data():
    """Endpoint para forzar recarga en caliente directa desde SQL Server."""
    try:
        dm.reload_from_db()
        return jsonify({
            "success": True,
            "timestamp": dm.last_loaded_time.strftime('%Y-%m-%d %H:%M:%S') if dm.last_loaded_time else '',
            "total_servicios": len(dm.transacciones_df) if dm.transacciones_df is not None else 0
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/filtros', methods=['GET'])
def get_filtros():
    """Catálogos para selectores de filtro en la interfaz."""
    try:
        filtros = dm.get_filter_options()
        return jsonify(filtros)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/kpis', methods=['GET'])
def get_kpis():
    """Métricas clave del periodo y divisiones seleccionadas."""
    try:
        df_filtered = get_filtered_df_from_request()
        kpis = dm.compute_kpis(df_filtered)
        return jsonify(kpis)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/cobertura', methods=['GET'])
def get_cobertura():
    """Distribución de cobertura de servicios (Sistemas / PN / Sin Relación)."""
    try:
        df_filtered = get_filtered_df_from_request()
        cobertura = dm.compute_cobertura(df_filtered)
        return jsonify(cobertura)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/patrones-nacionales', methods=['GET'])
def get_patrones_nacionales():
    """Métricas por Patrón Nacional, distinguiendo Camino Directo vs Vía Sistemas."""
    try:
        df_filtered = get_filtered_df_from_request()
        pns = dm.compute_trazabilidad_pn(df_filtered)
        return jsonify(pns)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/sistemas-medida', methods=['GET'])
def get_sistemas_medida():
    """Métricas por Sistema de Medida con reparto de ingresos equitativo (1/K)."""
    try:
        df_filtered = get_filtered_df_from_request()
        sistemas = dm.compute_trazabilidad_sistemas(df_filtered)
        return jsonify(sistemas)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/temporal', methods=['GET'])
def get_temporal():
    """Evolución temporal mensual y separación por año en caso de traslape."""
    try:
        df_filtered = get_filtered_df_from_request()
        temporal = dm.compute_temporal(df_filtered)
        return jsonify(temporal)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/servicios-detalle', methods=['GET'])
def get_servicios_detalle():
    """Explorador tabular de servicios ofrecidos con paginación y búsqueda."""
    try:
        df_filtered = get_filtered_df_from_request()
        page = int(request.args.get('page', 1))
        page_size = int(request.args.get('page_size', 25))
        search = request.args.get('search')
        categoria = request.args.get('categoria')
        camino = request.args.get('camino')
        
        detalle = dm.get_servicios_detalle(
            df_filtered,
            page=page,
            page_size=page_size,
            search=search,
            categoria=categoria,
            camino=camino
        )
        return jsonify(detalle)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/infraestructura-mm', methods=['GET'])
def get_infraestructura_mm():
    """Endpoint gerencial para consultar las relaciones M-M Sistemas - PN y sus métricas de impacto."""
    try:
        df_filtered = get_filtered_df_from_request()
        divisiones = parse_multi_param('divisiones')
        laboratorios = parse_multi_param('laboratorios')
        search = request.args.get('search')
        direccion = request.args.get('direccion')
        data = dm.get_infraestructura_mm_data(
            df_filtered=df_filtered,
            divisiones=divisiones,
            laboratorios=laboratorios,
            search=search,
            direccion=direccion
        )
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/servicios-sector', methods=['GET'])
def get_servicios_sector():
    """Endpoint gerencial para consultar indicadores de atención a sectores (vServicioSector) y alertas de sin asignación."""
    try:
        df_filtered = get_filtered_df_from_request()
        data = dm.compute_servicios_sector(df_filtered)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/verificacion-cis-sectores', methods=['GET'])
def get_verificacion_cis_sectores():
    """
    Verificación CIS→Sector para directores de división y responsables de PN/Sistema.
    Filtros: divisiones, laboratorios, sistema, patron_nacional, search, estado, paginación.
    """
    try:
        dm.refresh_if_needed(max_age_seconds=120)
        divisiones = parse_multi_param('divisiones')
        laboratorios = parse_multi_param('laboratorios')
        sistema = request.args.get('sistema')
        patron_nacional = request.args.get('patron_nacional')
        search = request.args.get('search')
        estado = request.args.get('estado', 'TODOS')
        page = int(request.args.get('page', 1))
        page_size = int(request.args.get('page_size', 30))

        data = dm.get_verificacion_cis_sectores(
            divisiones=divisiones if divisiones else None,
            laboratorios=laboratorios if laboratorios else None,
            sistema=sistema,
            patron_nacional=patron_nacional,
            search=search,
            estado_asignacion=estado,
            page=page,
            page_size=page_size
        )
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/sql-config', methods=['GET', 'POST'])
def manage_sql_config():
    """Consulta o actualiza la configuración de conexión a SQL Server."""
    if request.method == 'GET':
        cfg = sql_conn.config.copy()
        # Ocultar contraseña por seguridad
        if 'password' in cfg and cfg['password']:
            cfg['password'] = '********'
        test_res = sql_conn.test_connection()
        return jsonify({
            'config': cfg,
            'test': test_res
        })
    else:
        data = request.json or {}
        if data.get('password') == '********' or not data.get('password'):
            data['password'] = sql_conn.config.get('password', '')
        updated = sql_conn.save_config(data)
        test_res = sql_conn.test_connection()
        return jsonify({
            'config': updated,
            'test': test_res
        })

@app.errorhandler(404)
def not_found(e):
    if not request.path.startswith('/api'):
        if os.path.exists(os.path.join(FRONTEND_DIST, 'index.html')):
            return send_from_directory(FRONTEND_DIST, 'index.html')
    return jsonify({"error": "Ruta no encontrada"}), 404

if __name__ == '__main__':
    print("[*] Iniciando API y Dashboard CENAM en http://0.0.0.0:5000...")
    app.run(debug=False, host='0.0.0.0', port=5000, use_reloader=False)
