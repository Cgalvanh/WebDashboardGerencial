import React from 'react';
import { Sun, Moon, Layers, RefreshCw, CheckCircle, ChevronRight, CalendarCheck, Clapperboard, LogOut, KeyRound } from 'lucide-react';

export default function Navbar({ 
  theme, 
  onToggleTheme, 
  onRefresh, 
  loading,
  lastUpdated,
  onOpenTour,
  onLogout,
  sqlStatus,
  currentUser,
  onOpenChangePassword
}) {
  // Formatear hora de última sincronización asegurando indicación UTC-6
  const formatTimeUtc6 = (dtStr) => {
    if (!dtStr) return 'Pendiente';
    if (dtStr.includes('UTC-6')) return dtStr;
    const parts = dtStr.split(' ');
    const timePart = parts.length > 1 ? parts[1] : dtStr;
    return `${timePart} (UTC-6)`;
  };

  return (
    <header className="app-header">
      <div className="brand-wrapper">
        <div className="brand-icon-box">
          <Layers size={24} />
        </div>
        <div>
          {/* Breadcrumbs estilo SCS-AT */}
          <div className="brand-breadcrumb">
            <span>Inicio</span>
            <ChevronRight size={12} className="brand-breadcrumb-sep" />
            <span>Metrólogo</span>
            <ChevronRight size={12} className="brand-breadcrumb-sep" />
            <span>Calibración</span>
            <ChevronRight size={12} className="brand-breadcrumb-sep" />
            <span className="brand-breadcrumb-active">Indicadores de Servicios</span>
          </div>

          <h1 className="brand-title">SCS_AT &bull; Indicadores y Trazabilidad Metrológica</h1>
          
          <div className="brand-subtitle">
            <span>Centro Nacional de Metrología (CENAM)</span>
            <span className="brand-tag-v2">
              <CalendarCheck size={12} />
              Vista: vServicios700v2 (Entregables)
            </span>
          </div>
        </div>
      </div>

      <div className="header-actions">
        {/* Botón Recorrido Guiado & Ayuda Visual para Gerencia */}
        <button 
          onClick={onOpenTour}
          className="btn-tour-nav"
          title="Ver animación y recorrido interactivo por todas las opciones"
        >
          <Clapperboard size={15} />
          <span>Tour Guiado</span>
        </button>

        {/* Indicador de Estado de Conexión en Vivo (Seguro / Sin credenciales expuestas) */}
        <div 
          className="btn-outline-secondary"
          style={{
            background: 'var(--cenam-emerald-light)',
            borderColor: '#86efac',
            color: '#15803d',
            cursor: 'default',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
          title="Conexión en vivo activa con la Base de Datos Institucional"
        >
          <CheckCircle size={14} color="#16a34a" />
          <span style={{ fontWeight: 600 }}>
            {sqlStatus?.scs_admin_enabled === false ? 'Modo Estrategia (Independiente)' : 'Base de Datos en Vivo'}
          </span>
        </div>

        {/* Botón Refrescar con fecha/hora de sincronización UTC-6 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {lastUpdated && (
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }} title="Hora del Centro de México (UTC-6) de la última consulta">
              Sincronizado: <strong>{formatTimeUtc6(lastUpdated)}</strong>
            </span>
          )}
          <button 
            onClick={onRefresh}
            disabled={loading}
            className="btn-primary"
            title="Sincronizar y recargar datos directamente desde la Base de Datos (Hora UTC-6)"
          >
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            <span>{loading ? 'Sincronizando...' : 'Actualizar'}</span>
          </button>
        </div>

        {/* Toggle Dark / Light Theme */}
        <button 
          onClick={onToggleTheme}
          className="btn-outline-secondary"
          style={{ width: '36px', height: '36px', padding: 0, justifyContent: 'center' }}
          title={`Cambiar a modo ${theme === 'dark' ? 'claro' : 'oscuro'}`}
        >
          {theme === 'dark' ? <Sun size={17} color="#f59e0b" /> : <Moon size={17} color="#1e40af" />}
        </button>

        {currentUser && (
          <span style={{
            fontSize: '0.76rem', fontWeight: 600, padding: '5px 10px', borderRadius: '8px',
            background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)'
          }}>
            {currentUser.username} &bull; {currentUser.rol}{currentUser.division ? ` (${currentUser.division})` : ''}
          </span>
        )}

        {onOpenChangePassword && (
          <button
            onClick={onOpenChangePassword}
            className="btn-outline-secondary"
            style={{ width: '36px', height: '36px', padding: 0, justifyContent: 'center' }}
            title="Cambiar mi contraseña"
          >
            <KeyRound size={16} />
          </button>
        )}

        {onLogout && (
          <button
            onClick={onLogout}
            className="btn-outline-secondary"
            style={{ width: '36px', height: '36px', padding: 0, justifyContent: 'center' }}
            title="Cerrar sesión"
          >
            <LogOut size={16} />
          </button>
        )}
      </div>
    </header>
  );
}
