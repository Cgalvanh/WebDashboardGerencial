import React, { useState, useEffect } from 'react';
import { X, Database, CheckCircle, AlertCircle, Save, Play } from 'lucide-react';

export default function SqlModal({ isOpen, onClose, sqlStatus, onSaveConfig }) {
  const [formData, setFormData] = useState({
    enabled: false,
    server: 'LOCALHOST',
    database: 'SCS_NP',
    schema: 'SCSAdmin',
    view_servicios: 'vServicios700v4',
    view_sistemas_patron: 'vServicioSistemaPatron',
    trusted_connection: true,
    username: '',
    password: '',
    driver: 'ODBC Driver 18 for SQL Server'
  });

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    if (sqlStatus?.config) {
      setFormData(prev => ({
        ...prev,
        ...sqlStatus.config
      }));
    }
    if (sqlStatus?.test) {
      setTestResult(sqlStatus.test);
    }
  }, [sqlStatus]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSaveConfig(formData);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('http://127.0.0.1:5000/api/sql-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      setTestResult(data.test);
    } catch (err) {
      setTestResult({ success: false, message: `Error conectando al backend: ${err.message}` });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Database size={20} color="var(--cenam-blue)" />
            <h3 style={{ fontSize: '1.2rem' }}>Configuración de Base de Datos SQL Server</h3>
          </div>
          <button 
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: 1.45 }}>
          Conecta directamente a las vistas del <strong>SCS_NP</strong> en CENAM:
          <br />
          <code>[SCS_NP].[SCSAdmin].[vServicios700v4]</code> y <code>[SCS_NP].[SCSAdmin].[vServicioSistemaPatron]</code>
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Activar / Desactivar conexión */}
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem' }}>
            <input
              type="checkbox"
              checked={formData.enabled}
              onChange={e => setFormData({ ...formData, enabled: e.target.checked })}
            />
            <span style={{ fontWeight: 600 }}>Activar Conexión en Vivo a SQL Server</span>
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Servidor / Instancia:
              </label>
              <input
                type="text"
                className="date-select"
                style={{ width: '100%' }}
                placeholder="ej. srv-scs-cenam o IP"
                value={formData.server}
                onChange={e => setFormData({ ...formData, server: e.target.value })}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Base de Datos:
              </label>
              <input
                type="text"
                className="date-select"
                style={{ width: '100%' }}
                value={formData.database}
                onChange={e => setFormData({ ...formData, database: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Vista Servicios:
              </label>
              <input
                type="text"
                className="date-select"
                style={{ width: '100%' }}
                value={formData.view_servicios}
                onChange={e => setFormData({ ...formData, view_servicios: e.target.value })}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Vista Sistemas Patrón:
              </label>
              <input
                type="text"
                className="date-select"
                style={{ width: '100%' }}
                value={formData.view_sistemas_patron}
                onChange={e => setFormData({ ...formData, view_sistemas_patron: e.target.value })}
              />
            </div>
          </div>

          {/* Autenticación */}
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.82rem' }}>
            <input
              type="checkbox"
              checked={formData.trusted_connection}
              onChange={e => setFormData({ ...formData, trusted_connection: e.target.checked })}
            />
            <span>Autenticación Integrada de Windows (Trusted Connection)</span>
          </label>

          {!formData.trusted_connection && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Usuario SQL:
                </label>
                <input
                  type="text"
                  className="date-select"
                  style={{ width: '100%' }}
                  value={formData.username}
                  onChange={e => setFormData({ ...formData, username: e.target.value })}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Contraseña:
                </label>
                <input
                  type="password"
                  className="date-select"
                  style={{ width: '100%' }}
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={e => setFormData({ ...formData, password: e.target.value })}
                />
              </div>
            </div>
          )}

          {/* Resultado de prueba */}
          {testResult && (
            <div style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-sm)',
              background: testResult.success ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)',
              border: `1px solid ${testResult.success ? 'rgba(16, 185, 129, 0.3)' : 'rgba(244, 63, 94, 0.3)'}`,
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: testResult.success ? '#34d399' : '#fb7185'
            }}>
              {testResult.success ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
              <span>{testResult.success ? `Conexión exitosa: ${testResult.version}` : testResult.message}</span>
            </div>
          )}

          {/* Acciones */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                fontSize: '0.85rem',
                cursor: 'pointer'
              }}
            >
              <Play size={14} />
              <span>{testing ? 'Probando...' : 'Probar Conexión'}</span>
            </button>

            <button
              type="submit"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 18px',
                borderRadius: 'var(--radius-sm)',
                background: 'linear-gradient(135deg, var(--cenam-blue), var(--cenam-indigo))',
                border: 'none',
                color: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: 'var(--glow-blue)'
              }}
            >
              <Save size={14} />
              <span>Guardar Configuración</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
