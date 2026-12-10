import React from 'react';
import { RefreshCw, ChevronUp, Layers, CalendarCheck, ShieldCheck } from 'lucide-react';

export default function Footer({
  lastUpdated,
  loading,
  onRefresh
}) {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const formatTimestampUtc6 = (str) => {
    if (!str) return 'Pendiente';
    return str.includes('UTC-6') ? str : `${str} (UTC-6)`;
  };

  return (
    <footer className="app-footer">
      <div className="footer-container">
        {/* Lado izquierdo: Metadatos institucionales */}
        <div className="footer-meta">
          <div className="footer-brand">
            <div className="footer-logo">
              <Layers size={18} />
            </div>
            <div>
              <div className="footer-title">
                SCS_AT &bull; Dashboard de Servicios y Trazabilidad Metrológica
              </div>
              <div className="footer-org">
                Centro Nacional de Metrología (CENAM) &bull; Dirección de Metrología Física & Dimensional
              </div>
            </div>
          </div>

          <div className="footer-db-tags">
            <span className="footer-tag" title="Origen de datos institucional">
              <Layers size={13} />
              Fuente: <strong>SCS &bull; Servicios Metrológicos</strong>
            </span>
            <span className="footer-tag" title="Modelos de datos activos">
              <CalendarCheck size={13} />
              Modelos: <strong>Servicios Entregados</strong> &bull; <strong>Sistemas & Patrones</strong>
            </span>
            <span className="footer-tag footer-tag-active">
              <ShieldCheck size={13} color="#16a34a" />
              Base de Datos Institucional en Vivo
            </span>
          </div>
        </div>

        {/* Lado derecho: Acciones de actualización y subida */}
        <div className="footer-actions">
          <div className="footer-sync-info">
            <span className="footer-sync-label">Última sincronización (UTC-6):</span>
            <span className="footer-sync-timestamp">
              {formatTimestampUtc6(lastUpdated)}
            </span>
          </div>

          <button
            onClick={onRefresh}
            disabled={loading}
            className="btn-primary footer-btn"
            title="Sincronizar y recargar datos directamente desde la Base de Datos (Hora UTC-6)"
          >
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            <span>{loading ? 'Sincronizando...' : 'Actualizar Datos'}</span>
          </button>

          <button
            onClick={scrollToTop}
            className="btn-outline-secondary footer-btn-top"
            title="Volver al inicio (Filtros y Métricas)"
          >
            <ChevronUp size={16} />
            <span>Subir</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
