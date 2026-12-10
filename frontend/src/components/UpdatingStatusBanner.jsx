import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, CheckCircle2, Database, Zap } from 'lucide-react';

export default function UpdatingStatusBanner({ loading, lastUpdated }) {
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const prevLoadingRef = useRef(loading);

  useEffect(() => {
    // Si acaba de terminar de cargar (de true a false)
    if (prevLoadingRef.current && !loading) {
      setShowSuccessToast(true);
      const timer = setTimeout(() => {
        setShowSuccessToast(false);
      }, 2400);
      return () => clearTimeout(timer);
    }
    prevLoadingRef.current = loading;
  }, [loading]);

  const isVisible = loading || showSuccessToast;

  return (
    <>
      {/* 1. Luminous Top-Edge Laser Progress Beam */}
      {loading && (
        <div className="luminous-laser-bar" aria-hidden="true">
          <div className="laser-glow-head"></div>
        </div>
      )}

      {/* 2. Executive Floating HUD Banner (Top-Center) */}
      <div className={`executive-updating-hud ${isVisible ? 'hud-visible' : ''} ${showSuccessToast ? 'hud-success' : ''}`}>
        <div className="hud-inner">
          {loading ? (
            <>
              <div className="hud-icon-box hud-icon-loading">
                <RefreshCw size={15} className="spin-icon" />
              </div>
              <div className="hud-content">
                <div className="hud-title">
                  <span className="hud-pulse-dot"></span>
                  <strong>Actualizando datos y vistas...</strong>
                </div>
                <div className="hud-subtitle">
                  Aplicando filtros seleccionados &bull; Recalculando distribución equitativa
                </div>
              </div>
              <div className="hud-tag">
                <Zap size={11} />
                <span>En vivo</span>
              </div>
            </>
          ) : (
            <>
              <div className="hud-icon-box hud-icon-success">
                <CheckCircle2 size={15} />
              </div>
              <div className="hud-content">
                <div className="hud-title text-success">
                  <strong>Vistas y métricas actualizadas</strong>
                </div>
                <div className="hud-subtitle">
                  {lastUpdated ? `Base de Datos Institucional (${lastUpdated})` : 'Datos cargados correctamente'}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
