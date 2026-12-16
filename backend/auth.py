"""
auth.py
Autenticación multiusuario por clave/contraseña con tokens firmados HMAC-SHA256,
roles (ADMIN, AREA, CONSULTA), permisos jerárquicos por área (ej. 700 -> 710..740)
y registro en thBitacoraCambios.
"""
import os
import hmac
import time
import json
import base64
import hashlib
import secrets
import pyodbc
from flask import Blueprint, request, jsonify, make_response

AUTH_COOKIE_NAME = 'cenam_session'
TOKEN_TTL_SECONDS = 12 * 3600  # 12 horas
_SIGNING_SECRET = os.environ.get('DASHBOARD_AUTH_SECRET') or secrets.token_hex(32)


def get_configured_access_key():
    return os.environ.get('DASHBOARD_ACCESS_KEY', 'CENAM2026!')


def get_estatus_admin_key():
    return os.environ.get('ESTATUS_ADMIN_KEY', 'ESTATUS2026!')


def hash_password(password):
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt.encode('ascii'), 100000)
    return f"{salt}${dk.hex()}"


def verify_password(password, stored_hash):
    if not password or not stored_hash or '$' not in stored_hash:
        return False
    try:
        salt, hex_dk = stored_hash.split('$', 1)
        dk = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt.encode('ascii'), 100000)
        return hmac.compare_digest(dk.hex(), hex_dk)
    except Exception:
        return False


def _b64url_encode(raw_bytes):
    return base64.urlsafe_b64encode(raw_bytes).rstrip(b'=').decode('ascii')


def _b64url_decode(data_str):
    pad = '=' * (-len(data_str) % 4)
    return base64.urlsafe_b64decode(data_str + pad)


def create_session_token(user_dict=None, role='ADMIN'):
    u = user_dict or {
        'id_usuario': 0,
        'username': 'admin',
        'nombre': 'Administrador',
        'rol': role.upper(),
        'division': ''
    }
    payload = {
        'uid': u.get('id_usuario', 0),
        'usr': u.get('username', 'admin'),
        'nom': u.get('nombre', 'Administrador'),
        'role': u.get('rol', 'ADMIN'),
        'div': u.get('division') or '',
        'iat': int(time.time()),
        'exp': int(time.time()) + TOKEN_TTL_SECONDS
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(',', ':')).encode('utf-8'))
    sig = hmac.new(_SIGNING_SECRET.encode('utf-8'), payload_b64.encode('utf-8'), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url_encode(sig)}"


def verify_session_token(token):
    if not token or '.' not in token:
        return None
    try:
        payload_b64, sig_b64 = token.split('.', 1)
        expected_sig = hmac.new(_SIGNING_SECRET.encode('utf-8'), payload_b64.encode('utf-8'), hashlib.sha256).digest()
        if not hmac.compare_digest(_b64url_encode(expected_sig), sig_b64):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode('utf-8'))
        if int(payload.get('exp', 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def extract_token_from_request():
    auth_header = request.headers.get('Authorization', '')
    if auth_header.startswith('Bearer '):
        return auth_header[7:].strip()
    cookie_token = request.cookies.get(AUTH_COOKIE_NAME)
    if cookie_token:
        return cookie_token.strip()
    query_token = request.args.get('token')
    if query_token:
        return query_token.strip()
    return None


def get_current_user():
    payload = verify_session_token(extract_token_from_request())
    if not payload:
        return None
    return {
        'id_usuario': payload.get('uid', 0),
        'username': payload.get('usr', 'admin'),
        'nombre': payload.get('nom', 'Administrador'),
        'rol': payload.get('role', 'ADMIN'),
        'division': payload.get('div', '')
    }


def is_request_authenticated():
    return get_current_user() is not None


def user_can_edit_division(user, target_division):
    """
    Regla jerárquica de permisos por área:
    - ADMIN: puede editar cualquier área (incluso vacías).
    - CONSULTA: solo lectura.
    - AREA: si tiene código terminado en '00' (ej. '700'), edita todos sus descendientes ('700'..'799');
            si tiene código de 3 dígitos (ej. '730'), solo edita '730'.
    """
    if not user:
        return False
    rol = (user.get('rol') or '').upper()
    if rol == 'ADMIN':
        return True
    if rol != 'AREA':
        return False
    user_div = str(user.get('division') or '').strip()
    tgt = str(target_division or '').strip()
    if not user_div or not tgt:
        return False
    if len(user_div) == 3 and user_div.endswith('00'):
        return tgt.startswith(user_div[0])
    return tgt == user_div


def registrar_bitacora(conn, est_schema, user, modulo, entidad_id, accion, detalle_anterior=None, detalle_nuevo=None):
    """Registra una entrada en [Estrategia].[thBitacoraCambios] sin interrumpir si falla en mocks."""
    try:
        u = user or {'id_usuario': 0, 'username': 'sistema', 'rol': 'SYSTEM', 'division': ''}
        cursor = conn.cursor()
        ant_str = json.dumps(detalle_anterior, ensure_ascii=False, default=str) if detalle_anterior is not None else None
        nvo_str = json.dumps(detalle_nuevo, ensure_ascii=False, default=str) if detalle_nuevo is not None else None
        cursor.execute(f"""
            INSERT INTO [{est_schema}].[thBitacoraCambios]
            (IdUsuario, Username, Rol, DivisionUsuario, Modulo, EntidadId, Accion, DetalleAnterior, DetalleNuevo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            u.get('id_usuario') or None,
            str(u.get('username') or 'sistema')[:80],
            str(u.get('rol') or '')[:20],
            str(u.get('division') or '')[:20] or None,
            str(modulo)[:50],
            str(entidad_id)[:120],
            str(accion)[:30],
            ant_str,
            nvo_str
        ))
    except Exception:
        pass


def create_auth_blueprint(sql_conn=None):
    bp = Blueprint('auth', __name__, url_prefix='/api/auth')

    def _get_est_schema():
        return sql_conn.config.get('schema_estrategia', 'Estrategia') if sql_conn else 'Estrategia'

    def _get_conn():
        if not sql_conn or not sql_conn.config.get('server'):
            return None
        return pyodbc.connect(sql_conn.get_connection_string(), timeout=8)

    def _ensure_admin_seeded(conn, est_schema):
        cursor = conn.cursor()
        cursor.execute(f"SELECT COUNT(*) FROM [{est_schema}].[tcUsuarios]")
        if int(cursor.fetchone()[0]) == 0:
            pwd_hash = hash_password(get_configured_access_key())
            cursor.execute(f"""
                INSERT INTO [{est_schema}].[tcUsuarios] (Username, NombreCompleto, PasswordHash, Rol, DivisionCodigo, Activo)
                VALUES ('admin', 'Administrador General', ?, 'ADMIN', NULL, 1)
            """, (pwd_hash,))
            conn.commit()

    @bp.route('/login', methods=['POST'])
    def login():
        data = request.get_json(silent=True) or {}
        username = str(data.get('username') or '').strip().lower()
        password = str(data.get('password') if data.get('password') is not None else data.get('clave', ''))

        if not password:
            return jsonify({'success': False, 'error': 'Ingrese su contraseña o clave de acceso'}), 401

        # Intentar autenticar contra tcUsuarios en SQL Server si está disponible
        user_obj = None
        if sql_conn and sql_conn.config.get('server'):
            try:
                conn = _get_conn()
                if conn:
                    est_schema = _get_est_schema()
                    _ensure_admin_seeded(conn, est_schema)
                    cursor = conn.cursor()
                    target_usr = username or 'admin'
                    cursor.execute(f"""
                        SELECT IdUsuario, Username, NombreCompleto, PasswordHash, Rol, ISNULL(DivisionCodigo, ''), Activo, DebeCambiarPassword
                        FROM [{est_schema}].[tcUsuarios]
                        WHERE LOWER(Username) = ?
                    """, (target_usr,))
                    row = cursor.fetchone()
                    conn.close()
                    if not row:
                        return jsonify({'success': False, 'error': 'Usuario o contraseña incorrectos'}), 401
                    if not bool(row[6]):
                        return jsonify({'success': False, 'error': 'Usuario desactivado. Contacte al administrador.'}), 403
                    if not verify_password(password, row[3]):
                        return jsonify({'success': False, 'error': 'Usuario o contraseña incorrectos'}), 401
                    user_obj = {
                        'id_usuario': int(row[0]),
                        'username': row[1],
                        'nombre': row[2],
                        'rol': row[4],
                        'division': row[5] or '',
                        'debe_cambiar_password': bool(row[7])
                    }
            except Exception:
                user_obj = None

        # Respaldo sin BD (p. ej. pruebas unitarias aisladas)
        if user_obj is None:
            expected = get_configured_access_key()
            if (username and username != 'admin') or not hmac.compare_digest(password, expected):
                return jsonify({'success': False, 'error': 'Clave de acceso incorrecta'}), 401
            user_obj = {
                'id_usuario': 0,
                'username': 'admin',
                'nombre': 'Administrador',
                'rol': 'ADMIN',
                'division': '',
                'debe_cambiar_password': False
            }

        token = create_session_token(user_obj)
        resp = make_response(jsonify({
            'success': True,
            'token': token,
            'expires_in': TOKEN_TTL_SECONDS,
            'user': user_obj
        }))
        resp.set_cookie(
            AUTH_COOKIE_NAME,
            token,
            max_age=TOKEN_TTL_SECONDS,
            httponly=True,
            samesite='Lax'
        )
        return resp

    @bp.route('/logout', methods=['POST'])
    def logout():
        resp = make_response(jsonify({'success': True}))
        resp.delete_cookie(AUTH_COOKIE_NAME)
        return resp

    @bp.route('/status', methods=['GET'])
    def status():
        user = get_current_user()
        return jsonify({'authenticated': user is not None, 'user': user})

    @bp.route('/change-password', methods=['POST'])
    def change_own_password():
        user = get_current_user()
        if not user:
            return jsonify({'error': 'No autorizado'}), 401
        data = request.get_json(silent=True) or {}
        current_pwd = str(data.get('current_password') or '')
        new_pwd = str(data.get('new_password') or '')
        if len(new_pwd) < 6:
            return jsonify({'success': False, 'error': 'La nueva contraseña debe tener al menos 6 caracteres'}), 400
        try:
            conn = _get_conn()
            est_schema = _get_est_schema()
            cursor = conn.cursor()
            cursor.execute(f"SELECT PasswordHash FROM [{est_schema}].[tcUsuarios] WHERE IdUsuario = ?", (user['id_usuario'],))
            row = cursor.fetchone()
            if not row or not verify_password(current_pwd, row[0]):
                conn.close()
                return jsonify({'success': False, 'error': 'La contraseña actual no coincide'}), 400
            cursor.execute(f"""
                UPDATE [{est_schema}].[tcUsuarios]
                SET PasswordHash = ?, DebeCambiarPassword = 0
                WHERE IdUsuario = ?
            """, (hash_password(new_pwd), user['id_usuario']))
            registrar_bitacora(conn, est_schema, user, 'USUARIO', user['username'], 'CAMBIO_PASSWORD')
            conn.commit()
            conn.close()
            return jsonify({'success': True})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/users', methods=['GET'])
    def list_users():
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'error': 'Requiere rol ADMIN'}), 403
        try:
            conn = _get_conn()
            est_schema = _get_est_schema()
            _ensure_admin_seeded(conn, est_schema)
            cursor = conn.cursor()
            cursor.execute(f"""
                SELECT IdUsuario, Username, NombreCompleto, Rol, ISNULL(DivisionCodigo, ''), Activo, DebeCambiarPassword
                FROM [{est_schema}].[tcUsuarios]
                ORDER BY Rol, Username
            """)
            users = [
                {
                    'id_usuario': int(r[0]),
                    'username': r[1],
                    'nombre': r[2],
                    'rol': r[3],
                    'division': r[4] or '',
                    'activo': bool(r[5]),
                    'debe_cambiar_password': bool(r[6])
                }
                for r in cursor.fetchall()
            ]
            conn.close()
            return jsonify({'users': users})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @bp.route('/users', methods=['POST'])
    def create_user():
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'error': 'Requiere rol ADMIN'}), 403
        data = request.get_json(silent=True) or {}
        uname = str(data.get('username') or '').strip().lower()
        nombre = str(data.get('nombre') or '').strip()
        pwd = str(data.get('password') or '')
        rol = str(data.get('rol') or 'AREA').upper()
        division = str(data.get('division') or '').strip() or None
        if not uname or not nombre or len(pwd) < 6 or rol not in ('ADMIN', 'AREA', 'CONSULTA'):
            return jsonify({'success': False, 'error': 'Datos inválidos (contraseña mín. 6 caracteres)'}), 400
        try:
            conn = _get_conn()
            est_schema = _get_est_schema()
            cursor = conn.cursor()
            cursor.execute(f"""
                INSERT INTO [{est_schema}].[tcUsuarios] (Username, NombreCompleto, PasswordHash, Rol, DivisionCodigo, Activo, DebeCambiarPassword)
                VALUES (?, ?, ?, ?, ?, 1, 1)
            """, (uname, nombre, hash_password(pwd), rol, division))
            registrar_bitacora(conn, est_schema, user, 'USUARIO', uname, 'CREAR', None, {'rol': rol, 'division': division})
            conn.commit()
            conn.close()
            return jsonify({'success': True})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/users/<int:uid>', methods=['PUT'])
    def update_user(uid):
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'error': 'Requiere rol ADMIN'}), 403
        data = request.get_json(silent=True) or {}
        nombre = str(data.get('nombre') or '').strip()
        rol = str(data.get('rol') or 'AREA').upper()
        division = str(data.get('division') or '').strip() or None
        activo = 1 if data.get('activo', True) else 0
        if not nombre or rol not in ('ADMIN', 'AREA', 'CONSULTA'):
            return jsonify({'success': False, 'error': 'Datos inválidos'}), 400
        try:
            conn = _get_conn()
            est_schema = _get_est_schema()
            cursor = conn.cursor()
            cursor.execute(f"""
                UPDATE [{est_schema}].[tcUsuarios]
                SET NombreCompleto = ?, Rol = ?, DivisionCodigo = ?, Activo = ?
                WHERE IdUsuario = ?
            """, (nombre, rol, division, activo, uid))
            registrar_bitacora(conn, est_schema, user, 'USUARIO', uid, 'ACTUALIZAR', None, {'rol': rol, 'division': division, 'activo': bool(activo)})
            conn.commit()
            conn.close()
            return jsonify({'success': True})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    @bp.route('/users/<int:uid>/reset-password', methods=['POST'])
    def reset_user_password(uid):
        user = get_current_user()
        if not user or user.get('rol') != 'ADMIN':
            return jsonify({'error': 'Requiere rol ADMIN'}), 403
        data = request.get_json(silent=True) or {}
        new_pwd = str(data.get('new_password') or '')
        if len(new_pwd) < 6:
            return jsonify({'success': False, 'error': 'La contraseña debe tener al menos 6 caracteres'}), 400
        try:
            conn = _get_conn()
            est_schema = _get_est_schema()
            cursor = conn.cursor()
            cursor.execute(f"""
                UPDATE [{est_schema}].[tcUsuarios]
                SET PasswordHash = ?, DebeCambiarPassword = 1
                WHERE IdUsuario = ?
            """, (hash_password(new_pwd), uid))
            registrar_bitacora(conn, est_schema, user, 'USUARIO', uid, 'RESET_PASSWORD')
            conn.commit()
            conn.close()
            return jsonify({'success': True})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500

    return bp
