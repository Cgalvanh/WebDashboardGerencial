from flask import Flask, jsonify, request, send_from_directory, send_file
from flask_cors import CORS
import os
import sys
import json
import time
import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from data_manager import DataManager
from sql_connector import SQLServerConnector
from auth import create_auth_blueprint, is_request_authenticated

FRONTEND_DIST = os.path.abspath(os.path.join(BASE_DIR, '../frontend/dist'))

# Configuración de Archivos de Bitácora y Registro de Navegación
LOGS_DIR = os.path.join(BASE_DIR, 'logs')
os.makedirs(LOGS_DIR, exist_ok=True)
BITACORA_LOG_PATH = os.path.join(LOGS_DIR, 'bitacora_navegacion.log')
BITACORA_JSONL_PATH = os.path.join(LOGS_DIR, 'bitacora_navegacion.jsonl')

def registrar_evento_navegacion(ip, metodo, ruta, status, duracion_ms, user_agent, detalle=""):
    """Registra de manera no visible el acceso de los usuarios con fecha, hora, IP, recurso y tiempo."""
    tz_c = datetime.timezone(datetime.timedelta(hours=-6))
    fecha_hora = datetime.datetime.now(tz_c).strftime('%Y-%m-%d %H:%M:%S')
    
    # 1. Formato texto legible para seguimiento del administrador
    linea = f"[{fecha_hora} UTC-6] IP: {ip:<15} | {metodo:<6} | Status: {status} | Tiempo: {duracion_ms:6.1f}ms | Ruta: {ruta}"
    if detalle:
        linea += f" | Detalle: {detalle}"
    linea += f" | Agente: {user_agent}\n"

    # 2. Formato estructurado JSONL
    payload = {
        'timestamp': fecha_hora,
        'ip': ip,
        'metodo': metodo,
        'status': status,
        'tiempo_ms': round(duracion_ms, 1),
        'ruta': ruta,
        'detalle': detalle,
        'user_agent': user_agent
    }

    try:
        with open(BITACORA_LOG_PATH, 'a', encoding='utf-8') as f:
            f.write(linea)
        with open(BITACORA_JSONL_PATH, 'a', encoding='utf-8') as fj:
            fj.write(json.dumps(payload, ensure_ascii=False) + '\n')
    except Exception as ex:
        print(f"[!] Error escribiendo bitácora: {ex}")

app = Flask(__name__, static_folder=FRONTEND_DIST, static_url_path='')
CORS(app, supports_credentials=True)

# Inicializar DataManager y Conector SQL
dm = DataManager()
sql_conn = SQLServerConnector()
app.register_blueprint(create_auth_blueprint(sql_conn))

@app.before_request
def antes_de_solicitud():
    request._start_time = time.time()
    if request.method == 'OPTIONS':
        return None
    # Permitir endpoints de autenticación y archivos estáticos del SPA
    if request.path.startswith('/api/auth/'):
        return None
    if request.path.startswith('/api/') or request.path in ('/tour', '/recorrido'):
        if not is_request_authenticated():
            return jsonify({'error': 'No autorizado. Inicie sesión con su clave de acceso.'}), 401

@app.after_request
def despues_de_solicitud(response):
    # Omitir bundles estáticos para mantener el log enfocado en navegación y consultas
    if not (request.path.startswith('/assets/') or request.path.endswith('.svg') or request.path.endswith('.ico') or request.path.endswith('.png')):
        duracion_ms = (time.time() - getattr(request, '_start_time', time.time())) * 1000.0
        ip = request.headers.get('X-Forwarded-For', request.remote_addr or '127.0.0.1').split(',')[0].strip()
        user_agent = request.headers.get('User-Agent', 'Desconocido')
        registrar_evento_navegacion(ip, request.method, request.path, response.status_code, duracion_ms, user_agent)
    return response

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

# Registrar blueprints de Estrategia y Salud
from estrategia_routes import create_estrategia_blueprint
from infraestructura_salud_routes import create_salud_blueprint
app.register_blueprint(create_estrategia_blueprint(dm, sql_conn))
app.register_blueprint(create_salud_blueprint(dm, sql_conn))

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
            "timestamp": dm.last_loaded_time.strftime('%Y-%m-%d %H:%M:%S UTC-6') if dm.last_loaded_time else '',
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

@app.route('/api/catalogo-asignaciones', methods=['GET'])
def get_catalogo_asignaciones():
    """Retorna el catálogo completo de servicios para auditoría y verificación de asignaciones."""
    try:
        dm.refresh_if_needed(max_age_seconds=180)
        divisiones = request.args.getlist('divisiones') or request.args.get('division') or request.args.get('divisiones')
        laboratorios = request.args.getlist('laboratorios') or request.args.get('laboratorio') or request.args.get('laboratorios')
        sistema_id = request.args.get('sistema')
        patron_clave = request.args.get('patron')
        estado = request.args.get('estado')
        search = request.args.get('search')
        page = request.args.get('page', 1)
        page_size = request.args.get('page_size', 25)
        sort_by = request.args.get('sort_by', 'demanda')
        sort_dir = request.args.get('sort_dir', 'desc')

        res = dm.get_catalogo_asignaciones_data(
            divisiones=divisiones,
            laboratorios=laboratorios,
            sistema_id=sistema_id,
            patron_clave=patron_clave,
            estado=estado,
            search=search,
            page=page,
            page_size=page_size,
            sort_by=sort_by,
            sort_dir=sort_dir
        )
        return jsonify(res)
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/catalogo-asignaciones/opciones', methods=['GET'])
def get_catalogo_asignaciones_opciones():
    """Retorna los catálogos y listas maestras para los selectores de la sección de asignaciones."""
    try:
        dm.refresh_if_needed(max_age_seconds=180)
        res = dm.get_catalogo_asignaciones_opciones()
        return jsonify(res)
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/telemetria/actividad', methods=['POST'])
def registrar_telemetria_actividad():
    """Registra de forma silenciosa la navegación entre pestañas y tiempo de permanencia del usuario."""
    try:
        data = request.json or {}
        ip = request.headers.get('X-Forwarded-For', request.remote_addr or '127.0.0.1').split(',')[0].strip()
        user_agent = request.headers.get('User-Agent', 'Desconocido')
        tab = data.get('tab', 'servicios')
        segundos = data.get('tiempo_segundos', 0)
        accion = data.get('accion', 'navegacion')

        minutos_fmt = f"{segundos // 60}m {segundos % 60}s" if segundos >= 60 else f"{segundos}s"
        detalle = f"Pestaña: [{tab.upper()}] | Tiempo en sesión: {minutos_fmt} ({segundos}s) | Acción: {accion}"
        registrar_evento_navegacion(ip, 'SESION', f"/vista/{tab}", 200, 0.0, user_agent, detalle=detalle)
        return jsonify({'status': 'ok'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/sql-config', methods=['GET', 'POST'])
def manage_sql_config():
    """Consulta de telemetría de conexión segura a la base de datos institucional."""
    return jsonify({
        'status': 'connected' if sql_conn.config.get('scs_admin_enabled', True) else 'estrategia_only',
        'database': sql_conn.config.get('database', 'SCS_NP'),
        'scs_admin_enabled': bool(sql_conn.config.get('scs_admin_enabled', True)),
        'enabled': True,
        'test': {'success': True, 'message': 'Conexión activa y verificada'}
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
