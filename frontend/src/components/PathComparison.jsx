import React from 'react';
import { GitPullRequest, ArrowRight, CheckCircle2, Shield, Info, Layers } from 'lucide-react';

export default function PathComparison({ kpis }) {
  const formatNumber = (val) => new Intl.NumberFormat('es-MX').format(val || 0);

  return (
    <div className="glass-card">
      <div className="chart-header">
        <div>
          <div className="chart-title">
            <GitPullRequest size={18} color="var(--cenam-cyan)" />
            <span>Comparativa de Caminos de Trazabilidad Metrológica</span>
          </div>
          <div className="chart-subtitle">
            Distinción entre Trazabilidad Directa vs Trazabilidad a través de Sistemas de Medida
          </div>
        </div>
      </div>

      <div className="path-flow-grid">
        {/* Camino 1: Directo a Patrón Nacional */}
        <div className="path-flow-card" style={{ borderTop: '3px solid var(--cenam-emerald)' }}>
          <div className="path-flow-title" style={{ color: 'var(--cenam-emerald)' }}>
            <CheckCircle2 size={18} />
            <span>Camino 1: Trazabilidad Directa</span>
          </div>

          <div className="path-diagram-steps">
            <div className="step-node" style={{ borderColor: 'rgba(16, 185, 129, 0.4)' }}>Servicio</div>
            <ArrowRight size={14} className="step-arrow" />
            <div className="step-node" style={{ borderColor: 'var(--cenam-emerald)', color: 'var(--cenam-emerald)' }}>Patrón Nacional (PN)</div>
          </div>

          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
            Servicios vinculados directamente al Patrón Nacional custodio sin intermediación de sistema de medición.
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: '10px', borderTop: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Servicios Atendidos:</span>
            <span style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--cenam-emerald)' }}>
              {formatNumber(kpis?.serviciosDirectosPN)}
            </span>
          </div>
        </div>

        {/* Camino 2: Vía Sistemas de Medida */}
        <div className="path-flow-card" style={{ borderTop: '3px solid var(--cenam-cyan)' }}>
          <div className="path-flow-title" style={{ color: 'var(--cenam-cyan)' }}>
            <Layers size={18} />
            <span>Camino 2: Trazabilidad Vía Sistemas</span>
          </div>

          <div className="path-diagram-steps">
            <div className="step-node" style={{ borderColor: 'rgba(6, 182, 212, 0.4)' }}>Servicio</div>
            <ArrowRight size={14} className="step-arrow" />
            <div className="step-node" style={{ borderColor: 'rgba(6, 182, 212, 0.7)' }}>Sistema Medida</div>
            <ArrowRight size={14} className="step-arrow" />
            <div className="step-node" style={{ borderColor: 'var(--cenam-cyan)', color: 'var(--cenam-cyan)' }}>Patrón Nacional</div>
          </div>

          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
            Servicios calibrados en un Sistema de Medición acreditado que a su vez se calibra contra el Patrón Nacional.
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: '10px', borderTop: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Servicios Atendidos:</span>
            <span style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--cenam-cyan)' }}>
              {formatNumber(kpis?.serviciosViaSistema)}
            </span>
          </div>
        </div>

        {/* Regla de Reparto Equitativo */}
        <div className="path-flow-card" style={{ borderTop: '3px solid var(--cenam-indigo)', background: 'var(--cenam-blue-light)' }}>
          <div className="path-flow-title" style={{ color: 'var(--cenam-indigo)' }}>
            <Info size={18} />
            <span>Regla de Reparto Proporcional (1/N)</span>
          </div>

          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.45', marginBottom: '10px' }}>
            Cuando un servicio cuenta con <strong>2 o más sistemas</strong> o <strong>múltiples PN directos</strong>:
          </p>

          <ul style={{ fontSize: '0.78rem', color: 'var(--text-muted)', paddingLeft: '18px', lineHeight: '1.4' }}>
            <li><strong>Conteo:</strong> Se cuenta en cada sistema o patrón asociado para reflejar la relación técnica.</li>
            <li><strong>Ingresos:</strong> Se reparte equitativamente (1/2, 1/3, 1/N) para garantizar que el ingreso del servicio <strong>nunca se duplique</strong>.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
