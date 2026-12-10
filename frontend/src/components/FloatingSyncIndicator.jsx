import React, { useState, useEffect } from 'react';
import { RefreshCw, ChevronUp, Clock } from 'lucide-react';

export default function FloatingSyncIndicator({
  lastUpdated,
  loading,
  onRefresh
}) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      // Se activa en cuanto el usuario se desplaza hacia abajo pasando el header principal (130px)
      if (window.scrollY > 130) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Formatear hora de última actualización asegurando indicación UTC-6
  const formatTimeUtc6 = (dtStr) => {
    if (!dtStr) return 'Pendiente';
    if (dtStr.includes('UTC-6')) return dtStr;
    const parts = dtStr.split(' ');
    const timePart = parts.length > 1 ? parts[1] : dtStr;
    return `${timePart} (UTC-6)`;
  };

  const timeDisplay = formatTimeUtc6(lastUpdated);

  return (
    <>
      {/* 1. Barra de progreso fija superior visible a cualquier altura durante la carga */}
      {loading && (
        <div className="global-top-progress-bar" title="Sincronizando con Base de Datos Institucional..." />
      )}

      {/* 2. Píldora Flotante Inteligente en esquina inferior */}
      <div 
        className={`floating-sync-pill ${isVisible ? 'floating-sync-visible' : ''}`}
        role="status"
        aria-live="polite"
      >
        <div className="floating-sync-content">
          {/* Indicador de estado y pulso */}
          <div className="floating-sync-status">
            <span className={`sync-status-dot ${loading ? 'sync-status-dot-loading' : 'sync-status-dot-live'}`}>
              <span className="sync-status-pulse"></span>
            </span>

            <div className="floating-sync-text">
              <div className="floating-sync-title">
                {loading ? (
                  <span className="text-loading">Sincronizando...</span>
                ) : (
                  <span>Base de Datos en Vivo</span>
                )}
              </div>
              <div className="floating-sync-time" title={`Fecha y hora (UTC-6): ${lastUpdated || 'No disponible'}`}>
                <Clock size={11} className="inline-clock" />
                <span>{loading ? 'Consultando...' : `Actualizado: ${timeDisplay}`}</span>
              </div>
            </div>
          </div>

          <div className="floating-sync-divider" />

          {/* Botón de Actualizar Rápido */}
          <button
            onClick={onRefresh}
            disabled={loading}
            className={`floating-sync-btn-refresh ${loading ? 'loading' : ''}`}
            title="Sincronizar de inmediato con la Base de Datos Institucional (Hora UTC-6)"
          >
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            <span className="floating-sync-btn-label">
              {loading ? 'Cargando' : 'Actualizar'}
            </span>
          </button>

          {/* Botón de Scroll hacia Arriba */}
          <button
            onClick={scrollToTop}
            className="floating-sync-btn-top"
            title="Volver a los filtros superiores"
            aria-label="Volver arriba"
          >
            <ChevronUp size={16} />
          </button>
        </div>
      </div>
    </>
  );
}
