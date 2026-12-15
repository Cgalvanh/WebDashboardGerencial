import React from 'react';
import { BarChart3, Network, FileSpreadsheet, Layers, ShieldAlert, RefreshCw, Compass, Activity } from 'lucide-react';

export default function ExecutiveNavTabs({
  activeTab,
  onSelectTab,
  loading = false,
  totalServicios,
  totalSistemas,
  totalPns,
  totalEnlaces,
  totalCatalogo,
  totalSinAsignar,
  totalSectores,
  totalDetalle
}) {
  return (
    <div className="executive-tabs-container">
      <div className="executive-tabs-bar">
        {/* Pestaña 1: Servicios y Demanda */}
        <button
          type="button"
          onClick={() => onSelectTab('servicios')}
          className={`executive-tab-btn ${activeTab === 'servicios' ? 'active' : ''} ${activeTab === 'servicios' && loading ? 'is-syncing' : ''}`}
          title="Ver indicadores comerciales, ingresos, trazabilidad y tendencias temporales"
        >
          <div className="tab-icon-box">
            {activeTab === 'servicios' && loading ? (
              <RefreshCw size={18} className="spin-icon" />
            ) : (
              <BarChart3 size={18} />
            )}
          </div>
          <div className="tab-text-box">
            <div className="tab-title">
              <span>1. Servicios & Demanda</span>
              {totalServicios !== undefined && totalServicios !== null ? (
                <span className="tab-badge-count">{Number(totalServicios).toLocaleString()} serv</span>
              ) : (
                <span className="tab-badge-count">Activo</span>
              )}
            </div>
            <div className="tab-desc">Ingresos, series 400-800, cobertura y evolución</div>
          </div>
          {activeTab === 'servicios' && loading && <div className="tab-sync-line" />}
        </button>

        {/* Pestaña 2: Relaciones Servicios - SM - PN (Sistemas ⇄ Patrones Nacionales) */}
        <button
          type="button"
          onClick={() => onSelectTab('infraestructura')}
          className={`executive-tab-btn ${activeTab === 'infraestructura' ? 'active' : ''} ${activeTab === 'infraestructura' && loading ? 'is-syncing' : ''}`}
          title="Ver relaciones maestro de vSistemaPatron, resiliencia y matriz entre direcciones"
        >
          <div className="tab-icon-box tab-icon-network">
            {activeTab === 'infraestructura' && loading ? (
              <RefreshCw size={18} className="spin-icon" />
            ) : (
              <Network size={18} />
            )}
          </div>
          <div className="tab-text-box">
            <div className="tab-title">
              <span>2. Relaciones Servicios-SM-PN</span>
              <span className="tab-badge-highlight">vSistemaPatron</span>
            </div>
            <div className="tab-desc">
              {totalSistemas !== undefined ? totalSistemas : 140} SM &bull; {totalPns !== undefined ? totalPns : 44} PN &bull; {totalEnlaces !== undefined ? totalEnlaces : 225} Enlaces
            </div>
          </div>
          {activeTab === 'infraestructura' && loading && <div className="tab-sync-line" />}
        </button>

        {/* Pestaña 3: Sectores Atendidos (vServicioSector) */}
        <button
          type="button"
          onClick={() => onSelectTab('sectores')}
          className={`executive-tab-btn ${activeTab === 'sectores' ? 'active' : ''} ${activeTab === 'sectores' && loading ? 'is-syncing' : ''}`}
          title="Ver porcentaje de servicios prestados por CIS a sectores industriales/sociales y alertas de sin asignación"
        >
          <div className="tab-icon-box" style={{ background: 'rgba(236, 72, 153, 0.15)', color: '#ec4899' }}>
            {activeTab === 'sectores' && loading ? (
              <RefreshCw size={18} className="spin-icon" />
            ) : (
              <Layers size={18} />
            )}
          </div>
          <div className="tab-text-box">
            <div className="tab-title">
              <span>3. Sectores Atendidos</span>
              {totalSectores !== undefined && totalSectores !== null ? (
                <span className="tab-badge-count">{Number(totalSectores).toLocaleString()} serv</span>
              ) : (
                <span className="tab-badge-highlight" style={{ background: 'rgba(236, 72, 153, 0.2)', color: '#ec4899', border: '1px solid rgba(236, 72, 153, 0.4)' }}>
                  vServicioSector
                </span>
              )}
            </div>
            <div className="tab-desc">Atención industrial/social & Alerta sin sector</div>
          </div>
          {activeTab === 'sectores' && loading && <div className="tab-sync-line" />}
        </button>

        {/* Pestaña 4: Gestión & Auditoría de Asignaciones */}
        <button
          type="button"
          onClick={() => onSelectTab('asignaciones')}
          className={`executive-tab-btn ${activeTab === 'asignaciones' ? 'active' : ''} ${activeTab === 'asignaciones' && loading ? 'is-syncing' : ''}`}
          title="Verificar y gestionar la asignación de servicios a Sistemas de Medición y Patrones Nacionales"
        >
          <div className="tab-icon-box" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
            {activeTab === 'asignaciones' && loading ? (
              <RefreshCw size={18} className="spin-icon" />
            ) : (
              <ShieldAlert size={18} />
            )}
          </div>
          <div className="tab-text-box">
            <div className="tab-title">
              <span>4. Gestión de Asignaciones</span>
              {totalSinAsignar !== undefined && totalSinAsignar > 0 ? (
                <span className="tab-badge-count" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)' }} title={`${totalSinAsignar} servicios sin relación`}>
                  {totalSinAsignar} alertas
                </span>
              ) : (
                <span className="tab-badge-highlight" style={{ background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.4)' }}>
                  Gobierno Catálogo
                </span>
              )}
            </div>
            <div className="tab-desc">Filtros por Dirección, Lab, Sistema, PN & Sin Asignar</div>
          </div>
          {activeTab === 'asignaciones' && loading && <div className="tab-sync-line" />}
        </button>

        {/* Pestaña 5: Auditoría y Detalle */}
        <button
          type="button"
          onClick={() => onSelectTab('auditoria')}
          className={`executive-tab-btn ${activeTab === 'auditoria' ? 'active' : ''} ${activeTab === 'auditoria' && loading ? 'is-syncing' : ''}`}
          title="Explorador tabular de transacciones entregadas con búsqueda por CIS y filtros avanzados"
        >
          <div className="tab-icon-box tab-icon-audit">
            {activeTab === 'auditoria' && loading ? (
              <RefreshCw size={18} className="spin-icon" />
            ) : (
              <FileSpreadsheet size={18} />
            )}
          </div>
          <div className="tab-text-box">
            <div className="tab-title">
              <span>5. Auditoría Transaccional</span>
              {totalDetalle !== undefined && totalDetalle !== null ? (
                <span className="tab-badge-count">{Number(totalDetalle).toLocaleString()} reg</span>
              ) : (
                <span className="tab-badge-count">Detalle 1 a 1</span>
              )}
            </div>
            <div className="tab-desc">Transacciones entregadas & Trazabilidad por CIS</div>
          </div>
          {activeTab === 'auditoria' && loading && <div className="tab-sync-line" />}
        </button>

        {/* Pestaña 6: Estrategia, Cartera FIVE, LT/Proyectos y Convenios */}
        <button
          type="button"
          onClick={() => onSelectTab('estrategia')}
          className={`executive-tab-btn ${activeTab === 'estrategia' ? 'active' : ''} ${activeTab === 'estrategia' && loading ? 'is-syncing' : ''}`}
          title="Cartera de inversión 2610K2H0001, Líneas de Trabajo, Proyectos, Convenios y Gestor de Relaciones"
        >
          <div className="tab-icon-box" style={{ background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6' }}>
            {activeTab === 'estrategia' && loading ? (
              <RefreshCw size={18} className="spin-icon" />
            ) : (
              <Compass size={18} />
            )}
          </div>
          <div className="tab-text-box">
            <div className="tab-title">
              <span>6. Estrategia & Cartera</span>
              <span className="tab-badge-highlight" style={{ background: 'rgba(139, 92, 246, 0.2)', color: '#8b5cf6', border: '1px solid rgba(139, 92, 246, 0.4)' }}>
                2026–2029
              </span>
            </div>
            <div className="tab-desc">LT, Proyectos, Cartera FIVE, Convenios & Gestor</div>
          </div>
          {activeTab === 'estrategia' && loading && <div className="tab-sync-line" />}
        </button>

        {/* Pestaña 7: Salud de Infraestructura e Impacto en Servicios */}
        <button
          type="button"
          onClick={() => onSelectTab('salud')}
          className={`executive-tab-btn ${activeTab === 'salud' ? 'active' : ''} ${activeTab === 'salud' && loading ? 'is-syncing' : ''}`}
          title="Estado operativo de PN, SM y Equipos e impacto en Servicios (CIS)"
        >
          <div className="tab-icon-box" style={{ background: 'rgba(220, 38, 38, 0.14)', color: '#dc2626' }}>
            {activeTab === 'salud' && loading ? (
              <RefreshCw size={18} className="spin-icon" />
            ) : (
              <Activity size={18} />
            )}
          </div>
          <div className="tab-text-box">
            <div className="tab-title">
              <span>7. Salud & Impacto</span>
              <span className="tab-badge-highlight" style={{ background: 'rgba(220, 38, 38, 0.14)', color: '#dc2626', border: '1px solid rgba(220, 38, 38, 0.3)' }}>
                PN / SM / Eq
              </span>
            </div>
            <div className="tab-desc">Estatus operativo, equipos y servicios afectados</div>
          </div>
          {activeTab === 'salud' && loading && <div className="tab-sync-line" />}
        </button>
      </div>
    </div>
  );
}
