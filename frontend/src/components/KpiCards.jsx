import React from 'react';
import { DollarSign, Activity, GitFork, AlertOctagon, Layers, Landmark, Building2, Factory, ArrowRight } from 'lucide-react';

export default function KpiCards({ kpis }) {
  const formatMoney = (val) => {
    if (!val) return '$0.00';
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0
    }).format(val);
  };

  const formatNumber = (val) => {
    if (!val) return '0';
    return new Intl.NumberFormat('es-MX').format(val);
  };

  const pctIndustria = kpis?.pctIndustria || 0;
  const pctSecundario = kpis?.pctSecundario || 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '22px' }}>
      {/* ===================================================================
          FILA 1: VOLUMEN, INGRESOS EXTERNOS, COSTO INTERNO Y DESTINO DE CLIENTES
          =================================================================== */}
      <div className="kpi-grid" style={{ marginBottom: 0 }}>
        {/* KPI 1: Total Servicios Entregados */}
        <div className="kpi-card" style={{ borderLeft: '4px solid var(--cenam-blue)' }}>
          <div className="kpi-top">
            <span className="kpi-title">Servicios Entregados</span>
            <div className="kpi-icon-pill" style={{ background: 'var(--cenam-blue-light)', color: 'var(--cenam-blue)' }}>
              <Activity size={20} />
            </div>
          </div>
          <div>
            <div className="kpi-value">{formatNumber(kpis?.totalServicios)}</div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <span className="badge badge-externo" title="Servicios a terceros (facturables)">
                Externos: {formatNumber(kpis?.totalExternos)}
              </span>
              <span className="badge badge-interno" title="Servicios propios de CENAM">
                Internos: {formatNumber(kpis?.totalInternos)}
              </span>
            </div>
            <div className="kpi-footer">
              <span>{formatNumber(kpis?.serviciosUnicosCatalogo)} del catálogo activo</span>
              <span className="kpi-badge badge-sistema">vServicios700v2</span>
            </div>
          </div>
        </div>

        {/* KPI 2: Ingresos Comerciales (Servicios Externos) */}
        <div className="kpi-card" style={{ borderLeft: '4px solid var(--cenam-emerald)' }}>
          <div className="kpi-top">
            <span className="kpi-title">Ingresos Comerciales (Externos)</span>
            <div className="kpi-icon-pill" style={{ background: 'var(--cenam-emerald-light)', color: 'var(--cenam-emerald)' }}>
              <DollarSign size={20} />
            </div>
          </div>
          <div>
            <div className="kpi-value" style={{ color: 'var(--cenam-emerald)' }}>
              {formatMoney(kpis?.totalIngresos)}
            </div>
            <div className="kpi-footer" style={{ marginTop: '10px' }}>
              <span>{formatNumber(kpis?.totalExternos)} servicios facturables</span>
              <span className="badge badge-directo">100% Comercial</span>
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              Regla: Ingresos de clientes externos sin duplicidad
            </div>
          </div>
        </div>

        {/* KPI 3: Costo Servicio Interno */}
        <div className="kpi-card" style={{ borderLeft: '4px solid #f59e0b' }}>
          <div className="kpi-top">
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="kpi-title" style={{ color: '#d97706' }}>Costo Servicio Interno</span>
              <span className="badge-costo-interno" style={{ marginTop: '2px', width: 'fit-content' }}>
                Costo servicio interno
              </span>
            </div>
            <div className="kpi-icon-pill" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#d97706' }}>
              <Landmark size={20} />
            </div>
          </div>
          <div>
            <div className="kpi-value" style={{ color: '#d97706' }}>
              {formatMoney(kpis?.totalCostoInterno)}
            </div>
            <div className="kpi-footer" style={{ marginTop: '10px' }}>
              <span>{formatNumber(kpis?.totalInternos)} servicios internos</span>
              <span className="badge badge-interno">Uso Interno CENAM</span>
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              No computa como ingreso comercial (evaluación de costo)
            </div>
          </div>
        </div>

        {/* KPI 4: Indicador Destino Clientes: Industria vs Laboratorio Secundario */}
        <div className="kpi-card" style={{ borderLeft: '4px solid var(--cenam-cyan)' }}>
          <div className="kpi-top">
            <span className="kpi-title">Destino Clientes Externos</span>
            <div className="kpi-icon-pill" style={{ background: 'var(--cenam-cyan-light)', color: 'var(--cenam-cyan)' }}>
              <Building2 size={20} />
            </div>
          </div>
          <div>
            {/* Barra Visual Proporcional */}
            <div style={{ marginBottom: '10px' }}>
              <div style={{
                height: '10px',
                width: '100%',
                borderRadius: '5px',
                background: 'var(--border-color)',
                display: 'flex',
                overflow: 'hidden'
              }}>
                <div 
                  style={{ 
                    width: `${pctIndustria}%`, 
                    background: '#06b6d4', 
                    transition: 'width 0.4s ease' 
                  }} 
                  title={`Industria: ${pctIndustria}%`} 
                />
                <div 
                  style={{ 
                    width: `${pctSecundario}%`, 
                    background: '#8b5cf6', 
                    transition: 'width 0.4s ease' 
                  }} 
                  title={`Laboratorio Secundario: ${pctSecundario}%`} 
                />
              </div>
            </div>

            {/* Comparativa Numérica */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.78rem' }}>
              {/* Industria */}
              <div style={{ background: 'var(--bg-tertiary)', padding: '6px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#0891b2', fontWeight: 600 }}>
                  <Factory size={13} />
                  <span>Industria ({pctIndustria}%)</span>
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                  {formatNumber(kpis?.serviciosIndustria)}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {formatMoney(kpis?.ingresosIndustria)}
                </div>
              </div>

              {/* Lab Secundario */}
              <div style={{ background: 'var(--bg-tertiary)', padding: '6px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#7c3aed', fontWeight: 600 }}>
                  <Building2 size={13} />
                  <span>Secundario ({pctSecundario}%)</span>
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                  {formatNumber(kpis?.serviciosSecundario)}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {formatMoney(kpis?.ingresosSecundario)}
                </div>
              </div>
            </div>

            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '8px' }}>
              Base: {formatNumber(kpis?.totalExternos)} servicios externos entregados
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================
          FILA 2: TRAZABILIDAD METROLÓGICA Y COBERTURA DE SISTEMAS / PN
          =================================================================== */}
      <div className="kpi-grid" style={{ marginBottom: 0 }}>
        {/* KPI 5: Cobertura con Trazabilidad (Sistemas o PN) */}
        <div className="kpi-card" style={{ borderLeft: '4px solid var(--cenam-indigo)' }}>
          <div className="kpi-top">
            <span className="kpi-title">Con Trazabilidad (Sistemas / PN)</span>
            <div className="kpi-icon-pill" style={{ background: 'var(--cenam-blue-light)', color: 'var(--cenam-indigo)' }}>
              <GitFork size={20} />
            </div>
          </div>
          <div>
            <div className="kpi-value">
              {kpis?.pctConTrazabilidad || 0}%
              <span style={{ fontSize: '1rem', color: 'var(--text-secondary)', fontWeight: 400, marginLeft: '8px' }}>
                ({formatNumber(kpis?.conTrazabilidad)})
              </span>
            </div>
            <div className="kpi-footer">
              <span>Trazables a PN o Sistemas</span>
              <span className="kpi-badge badge-ambos">
                Con Respaldo
              </span>
            </div>
          </div>
        </div>

        {/* KPI 6: Servicios Sin Asignar */}
        <div className="kpi-card" style={{ borderLeft: '4px solid var(--cenam-rose)' }}>
          <div className="kpi-top">
            <span className="kpi-title">Sin Asignar</span>
            <div className="kpi-icon-pill" style={{ background: 'var(--cenam-rose-light)', color: 'var(--cenam-rose)' }}>
              <AlertOctagon size={20} />
            </div>
          </div>
          <div>
            <div className="kpi-value" style={{ color: 'var(--cenam-rose)' }}>
              {kpis?.pctSinRelacion || 0}%
              <span style={{ fontSize: '1rem', color: 'var(--text-secondary)', fontWeight: 400, marginLeft: '8px' }}>
                ({formatNumber(kpis?.sinRelacion)})
              </span>
            </div>
            <div className="kpi-footer">
              <span>Ingresos sin trazabilidad:</span>
              <span style={{ color: 'var(--cenam-rose)', fontWeight: 600 }}>
                {formatMoney(kpis?.ingresoSinRelacion)}
              </span>
            </div>
          </div>
        </div>

        {/* KPI 7: Comparativa de Caminos hacia PN */}
        <div className="kpi-card" style={{ borderLeft: '4px solid var(--cenam-cyan)' }}>
          <div className="kpi-top">
            <span className="kpi-title">Caminos hacia Patrones</span>
            <div className="kpi-icon-pill" style={{ background: 'var(--cenam-cyan-light)', color: 'var(--cenam-cyan)' }}>
              <Layers size={20} />
            </div>
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Directo a PN:</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--cenam-emerald)' }}>
                  {formatNumber(kpis?.serviciosDirectosPN)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Vía Sistemas:</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--cenam-cyan)' }}>
                  {formatNumber(kpis?.serviciosViaSistema)}
                </div>
              </div>
            </div>
            <div className="kpi-footer">
              <span>Ambos caminos simultáneos:</span>
              <span className="kpi-badge badge-ambos">
                {formatNumber(kpis?.serviciosAmbos)} duales
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
