"""
auth.py
Autenticación por clave de acceso con tokens firmados HMAC-SHA256 (sin estado).
Protege todos los endpoints /api/* y rutas restringidas cuando no hay sesión válida.
"""
import os
import hmac
import time
import json
import base64
import hashlib
import secrets
from flask import Blueprint, request, jsonify, make_response

AUTH_COOKIE_NAME = 'cenam_session'
TOKEN_TTL_SECONDS = 12 * 3600  # 12 horas

# Secreto de firma por proceso (o definido por variable de entorno)
_SIGNING_SECRET = os.environ.get('DASHBOARD_AUTH_SECRET') or secrets.token_hex(32)


def get_configured_access_key():
    return os.environ.get('DASHBOARD_ACCESS_KEY', 'CENAM2026!')


def _b64url_encode(raw_bytes):
    return base64.urlsafe_b64encode(raw_bytes).rstrip(b'=').decode('ascii')


def _b64url_decode(data_str):
    pad = '=' * (-len(data_str) % 4)
    return base64.urlsafe_b64decode(data_str + pad)


def create_session_token(role='admin'):
    payload = {
        'role': role,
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


def is_request_authenticated():
    token = extract_token_from_request()
    return verify_session_token(token) is not None


def create_auth_blueprint():
    bp = Blueprint('auth', __name__, url_prefix='/api/auth')

    @bp.route('/login', methods=['POST'])
    def login():
        data = request.get_json(silent=True) or {}
        clave = str(data.get('clave', ''))
        expected = get_configured_access_key()
        if not clave or not hmac.compare_digest(clave, expected):
            return jsonify({'success': False, 'error': 'Clave de acceso incorrecta'}), 401

        token = create_session_token(role='admin')
        resp = make_response(jsonify({'success': True, 'token': token, 'expires_in': TOKEN_TTL_SECONDS}))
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
        payload = verify_session_token(extract_token_from_request())
        return jsonify({'authenticated': payload is not None})

    return bp
