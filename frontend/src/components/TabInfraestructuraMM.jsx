import React, { useState, useMemo } from 'react';
import { 
  Network, 
  Cpu, 
  Award, 
  GitFork, 
  Share2, 
  ShieldCheck, 
  Search, 
  Filter, 
  ArrowRight, 
  Layers, 
  Grid, 
  Table as TableIcon,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  DollarSign,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Inbox
} from 'lucide-react';

export default function TabInfraestructuraMM({ data, loading = false, selectedDivisions = [], selectedLaboratories = [] }) {
  // Modo de visualización: 'sistemas' | 'patrones' | 'matriz' | 'tabla'
  const [viewMode, setViewMode] = useState('sistemas');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDireccion, setSelectedDireccion] = useState('TODAS');
  const [filterMultiPatron, setFilterMultiPatron] = useState('TODOS'); // 'TODOS' | 'SOLO_MULTI' | 'SOLO_INTER'
  const [pageTable, setPageTable] = useState(1);
  const pageSize = 15;

  const kpis = data?.kpis || {};
  const sistemas = data?.sistemas || [];
  const patrones = data?.patrones || [];
  const matriz = data?.matriz || { filas: [], columnas_dir_patron: [] };
  const relaciones = data?.relaciones || [];

  // Lista de direcciones únicas disponibles
  const direccionesDisponibles = useMemo(() => {
    const dirs = new Set();
    sistemas.forEach(s => { if (s && s.direccion) dirs.add(String(s.direccion)); });
    patrones.forEach(p => { if (p && p.direccion) dirs.add(String(p.direccion)); });
    return Array.from(dirs).sort();
  }, [sistemas, patrones]);

  // Filtrado seguro de Sistemas
  const filteredSistemas = useMemo(() => {
    const term = (searchTerm || '').trim().toLowerCase();
    return sistemas.filter(s => {
      if (!s) return false;
      const matchDir = selectedDireccion === 'TODAS' || String(s.direccion) === selectedDireccion;
      const sNom = String(s.nombre || '').toLowerCase();
      const sClv = String(s.clave || '').toLowerCase();
      const pns = Array.isArray(s.pns) ? s.pns : [];
      
      const matchSearch = !term || 
        sNom.includes(term) || 
        sClv.includes(term) ||
        pns.some(p => String(p?.clave || '').toLowerCase().includes(term) || String(p?.nombre || '').toLowerCase().includes(term));
      
      let matchTipo = true;
      if (filterMultiPatron === 'SOLO_MULTI') matchTipo = Boolean(s.es_multipatron);
      if (filterMultiPatron === 'SOLO_INTER') matchTipo = pns.some(p => Boolean(p?.es_inter_direccion));

      return matchDir && matchSearch && matchTipo;
    });
  }, [sistemas, selectedDireccion, searchTerm, filterMultiPatron]);

  // Filtrado seguro de Patrones Nacionales
  const filteredPatrones = useMemo(() => {
    const term = (searchTerm || '').trim().toLowerCase();
    return patrones.filter(p => {
      if (!p) return false;
      const matchDir = selectedDireccion === 'TODAS' || String(p.direccion) === selectedDireccion;
      const pClv = String(p.clave || '').toLowerCase();
      const pNom = String(p.nombre || '').toLowerCase();
      const sis = Array.isArray(p.sistemas) ? p.sistemas : [];
      
      const matchSearch = !term || 
        pClv.includes(term) || 
        pNom.includes(term) ||
        sis.some(s => String(s?.nombre || '').toLowerCase().includes(term));
      
      let matchTipo = true;
      if (filterMultiPatron === 'SOLO_MULTI') matchTipo = Boolean(p.es_troncal);
      if (filterMultiPatron === 'SOLO_INTER') matchTipo = sis.some(s => Boolean(s?.es_inter_direccion));

      return matchDir && matchSearch && matchTipo;
    });
  }, [patrones, selectedDireccion, searchTerm, filterMultiPatron]);

  // Filtrado seguro de la Tabla de Relaciones
  const filteredRelaciones = useMemo(() => {
    const term = (searchTerm || '').trim().toLowerCase();
    return relaciones.filter(r => {
      if (!r) return false;
      const matchDir = selectedDireccion === 'TODAS' || 
        String(r.dir_sistema) === selectedDireccion || 
        String(r.dir_patron) === selectedDireccion;
      
      const rSis = String(r.nombre_sistema || '').toLowerCase();
      const rPatClv = String(r.clave_patron || '').toLowerCase();
      const rPatNom = String(r.nombre_patron || '').toLowerCase();

      const matchSearch = !term || 
        rSis.includes(term) || 
        rPatClv.includes(term) || 
        rPatNom.includes(term);

      let matchTipo = true;
      if (filterMultiPatron === 'SOLO_INTER') matchTipo = Boolean(r.es_inter_direccion);

      return matchDir && matchSearch && matchTipo;
    });
  }, [relaciones, selectedDireccion, searchTerm, filterMultiPatron]);

  const totalPagesRelaciones = Math.max(1, Math.ceil(filteredRelaciones.length / pageSize));
  const pagedRelaciones = useMemo(() => {
    const start = (pageTable - 1) * pageSize;
    return filteredRelaciones.slice(start, start + pageSize);
  }, [filteredRelaciones, pageTable]);

  return (
    <div className={`tab-infraestructura-container ${loading ? 'section-is-syncing' : ''}`}>
      {/* Banner Informativo si hay filtros aplicados desde la barra superior */}
      {(selectedDivisions.length > 0 || selectedLaboratories.length > 0) && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: '12px 18px',
          background: 'rgba(30, 64, 175, 0.08)',
          border: '1px solid rgba(30, 64, 175, 0.25)',
          borderRadius: 'var(--radius-md)',
          marginBottom: '20px',
          fontSize: '0.88rem',
          color: 'var(--cenam-blue)'
        }}>
          <Filter size={18} style={{ flexShrink: 0 }} />
          <div>
            <strong>Filtros activos de la barra superior aplicados a la Red M-M:</strong>{' '}
            {selectedDivisions.length > 0 && <span>Área / Dirección: <strong>{selectedDivisions.join(', ')}</strong>. </span>}
            {selectedLaboratories.length > 0 && <span>Laboratorios: <strong>{selectedLaboratories.join(', ')}</strong>. </span>}
            <span style={{ opacity: 0.85 }}>Mostrando únicamente infraestructura y patrones vinculados al alcance seleccionado.</span>
          </div>
        </div>
      )}

      {/* 1. SECCIÓN DE KPIS GERENCIALES DE INFRAESTRUCTURA METROLÓGICA */}
      <div className="infra-kpi-grid">
        {/* KPI 1: Sistemas de Medición */}
        <div className="infra-kpi-card">
          <div className="infra-kpi-header">
            <span className="infra-kpi-title">Sistemas de Referencia</span>
            <div className="infra-kpi-icon-box" style={{ background: '#eff6ff', color: '#1e40af' }}>
              <Cpu size={20} />
            </div>
          </div>
          <div className="infra-kpi-val">{kpis.total_sistemas !== undefined ? kpis.total_sistemas : (loading ? '...' : 0)}</div>
          <div className="infra-kpi-footer">
            <span className="badge-pill-blue">Infraestructura instalada</span>
            <span className="infra-kpi-sub">En catálogo maestro</span>
          </div>
        </div>

        {/* KPI 2: Patrones Nacionales */}
        <div className="infra-kpi-card">
          <div className="infra-kpi-header">
            <span className="infra-kpi-title">Patrones Nacionales (PN)</span>
            <div className="infra-kpi-icon-box" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
              <Award size={20} />
            </div>
          </div>
          <div className="infra-kpi-val">{kpis.total_pns !== undefined ? kpis.total_pns : (loading ? '...' : 0)}</div>
          <div className="infra-kpi-footer">
            <span className="badge-pill-purple">Cúspide de trazabilidad</span>
            <span className="infra-kpi-sub">Custodia CENAM</span>
          </div>
        </div>

        {/* KPI 3: Enlaces M-M */}
        <div className="infra-kpi-card">
          <div className="infra-kpi-header">
            <span className="infra-kpi-title">Enlaces Técnicos M-M</span>
            <div className="infra-kpi-icon-box" style={{ background: '#ecfdf5', color: '#16a34a' }}>
              <Network size={20} />
            </div>
          </div>
          <div className="infra-kpi-val">{kpis.total_enlaces_mm !== undefined ? kpis.total_enlaces_mm : (loading ? '...' : 0)}</div>
          <div className="infra-kpi-footer">
            <span className="badge-pill-green">Relación Muchos a Muchos</span>
            <span className="infra-kpi-sub">vSistemaPatron</span>
          </div>
        </div>

        {/* KPI 4: Resiliencia Multi-Patrón */}
        <div className="infra-kpi-card">
          <div className="infra-kpi-header">
            <span className="infra-kpi-title">Sistemas Multi-Patrón</span>
            <div className="infra-kpi-icon-box" style={{ background: '#fffbeb', color: '#d97706' }}>
              <GitFork size={20} />
            </div>
          </div>
          <div className="infra-kpi-val">
            {kpis.sistemas_multipatron !== undefined ? kpis.sistemas_multipatron : 0}
            <span className="infra-kpi-pct">({kpis.pct_multipatron !== undefined ? kpis.pct_multipatron : 0}%)</span>
          </div>
          <div className="infra-kpi-footer">
            <span className="badge-pill-amber">&ge; 2 PNs de soporte</span>
            <span className="infra-kpi-sub">Alta robustez metrológica</span>
          </div>
        </div>

        {/* KPI 5: Interconexión Inter-Dirección */}
        <div className="infra-kpi-card">
          <div className="infra-kpi-header">
            <span className="infra-kpi-title">Enlaces Inter-Dirección</span>
            <div className="infra-kpi-icon-box" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <Share2 size={20} />
            </div>
          </div>
          <div className="infra-kpi-val">
            {kpis.enlaces_inter_direccion !== undefined ? kpis.enlaces_inter_direccion : 0}
            <span className="infra-kpi-pct">({kpis.pct_inter_direccion !== undefined ? kpis.pct_inter_direccion : 0}%)</span>
          </div>
          <div className="infra-kpi-footer">
            <span className="badge-pill-cyan">Transferencia transversal</span>
            <span className="infra-kpi-sub">Entre direcciones CENAM</span>
          </div>
        </div>

        {/* KPI 6: Densidad de Red */}
        <div className="infra-kpi-card">
          <div className="infra-kpi-header">
            <span className="infra-kpi-title">Densidad Metrológica</span>
            <div className="infra-kpi-icon-box" style={{ background: '#f1f5f9', color: '#475569' }}>
              <Layers size={20} />
            </div>
          </div>
          <div className="infra-kpi-val-double">
            <div>
              <span className="sub-num">{kpis.promedio_pns_por_sistema !== undefined ? kpis.promedio_pns_por_sistema : 0}</span>
              <span className="sub-lbl">PNs / Sistema</span>
            </div>
            <div className="sub-divider" />
            <div>
              <span className="sub-num">{kpis.promedio_sistemas_por_pn !== undefined ? kpis.promedio_sistemas_por_pn : 0}</span>
              <span className="sub-lbl">Sistemas / PN</span>
            </div>
          </div>
          <div className="infra-kpi-footer">
            <span className="infra-kpi-sub">Promedio de redundancia de red</span>
          </div>
        </div>
      </div>

      {/* 2. BARRA DE CONTROL Y SUB-PESTAÑAS DE EXPLORACIÓN */}
      <div className="infra-control-bar">
        {/* Modos de Exploración */}
        <div className="infra-view-selector">
          <button
            type="button"
            onClick={() => setViewMode('sistemas')}
            className={`btn-subview ${viewMode === 'sistemas' ? 'active' : ''}`}
          >
            <Cpu size={15} />
            <span>Por Sistema de Medición ({filteredSistemas.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('patrones')}
            className={`btn-subview ${viewMode === 'patrones' ? 'active' : ''}`}
          >
            <Award size={15} />
            <span>Por Patrón Nacional ({filteredPatrones.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('matriz')}
            className={`btn-subview ${viewMode === 'matriz' ? 'active' : ''}`}
          >
            <Grid size={15} />
            <span>Matriz de Direcciones (Heatmap)</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('tabla')}
            className={`btn-subview ${viewMode === 'tabla' ? 'active' : ''}`}
          >
            <TableIcon size={15} />
            <span>Catálogo M-M Completo ({filteredRelaciones.length})</span>
          </button>
        </div>

        {/* Filtros dinámicos de búsqueda */}
        <div className="infra-filter-row">
          <div className="infra-search-box">
            <Search size={15} className="search-icon" />
            <input
              type="text"
              placeholder="Buscar sistema, clave, PN..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setPageTable(1); }}
            />
          </div>

          <div className="infra-select-box">
            <Filter size={14} />
            <select
              value={selectedDireccion}
              onChange={(e) => { setSelectedDireccion(e.target.value); setPageTable(1); }}
            >
              <option value="TODAS">Todas las Direcciones</option>
              {direccionesDisponibles.map(d => (
                <option key={d} value={d}>Dirección {d}</option>
              ))}
            </select>
          </div>

          <div className="infra-select-box">
            <select
              value={filterMultiPatron}
              onChange={(e) => { setFilterMultiPatron(e.target.value); setPageTable(1); }}
            >
              <option value="TODOS">Todos los tipos de enlace</option>
              <option value="SOLO_MULTI">Solo Multi-Patrón / Troncales (&gt;1)</option>
              <option value="SOLO_INTER">Solo Inter-Dirección (Transversales)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. CONTENIDO SEGÚN MODO DE VISUALIZACIÓN */}

      {/* MODO A: POR SISTEMA DE MEDICIÓN ➔ PATRONES NACIONALES */}
      {viewMode === 'sistemas' && (
        <div className="infra-cards-list">
          <div className="infra-list-summary">
            Mostrando <strong>{filteredSistemas.length}</strong> Sistemas de Referencia con sus Patrones Nacionales asociados:
          </div>

          {filteredSistemas.length === 0 ? (
            <div className="glass-card" style={{ padding: '40px 20px', textAlign: 'center', margin: '20px 0' }}>
              <Inbox size={42} style={{ color: 'var(--text-muted)', margin: '0 auto 12px auto' }} />
              <h4 style={{ margin: '0 0 6px 0', fontFamily: 'Outfit' }}>No se encontraron Sistemas de Medición</h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
                No hay sistemas registrados que coincidan con la dirección o búsqueda seleccionada.
              </p>
            </div>
          ) : (
            <div className="infra-cards-grid">
              {filteredSistemas.map((sist, idx) => (
                <div key={idx} className="infra-system-card">
                  <div className="system-card-header">
                    <div>
                      <div className="system-card-dir-tag">
                        Dirección {sist.direccion} {sist.nombre_direccion ? `• ${sist.nombre_direccion}` : ''}
                      </div>
                      <h3 className="system-card-title">{sist.nombre}</h3>
                    </div>

                    <div className="system-badges-col">
                      {sist.es_multipatron ? (
                        <span className="badge-pill-amber" title="Este sistema está respaldado por múltiples Patrones Nacionales">
                          <GitFork size={12} /> {sist.num_pns || 0} PNs (Multi-Patrón)
                        </span>
                      ) : (
                        <span className="badge-pill-blue">
                          1 PN Asignado
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Métricas de servicios del período si existen */}
                  <div className="system-impact-banner">
                    <div className="impact-item">
                      <span className="impact-label">Demanda en Servicios:</span>
                      <span className="impact-val">{(sist.total_servicios || 0).toLocaleString()} servicios</span>
                    </div>
                    <div className="impact-item">
                      <span className="impact-label">Ingresos Respaldados:</span>
                      <span className="impact-val impact-val-money">
                        ${(sist.total_ingresos || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN
                      </span>
                    </div>
                  </div>

                  {/* Lista de Patrones Nacionales asignados a este sistema */}
                  <div className="system-pns-section">
                    <div className="system-pns-header">
                      <span>Patrones Nacionales de Soporte ({(sist.pns || []).length}):</span>
                    </div>
                    <div className="system-pns-list">
                      {(sist.pns || []).map((p, pIdx) => (
                        <div key={pIdx} className="pn-chip-row">
                          <div className="pn-chip-left">
                            <span className="pn-code-badge">{p.clave}</span>
                            <span className="pn-name-text">{p.nombre}</span>
                          </div>
                          <div className="pn-chip-right">
                            <span className="pn-dir-badge">Dir {p.direccion}</span>
                            {p.es_inter_direccion && (
                              <span className="badge-inter-tag" title="El patrón pertenece a otra dirección metrológica">
                                Inter-Área
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODO B: POR PATRÓN NACIONAL ➔ SISTEMAS DE REFERENCIA */}
      {viewMode === 'patrones' && (
        <div className="infra-cards-list">
          <div className="infra-list-summary">
            Mostrando <strong>{filteredPatrones.length}</strong> Patrones Nacionales y los Sistemas de Referencia que respaldan:
          </div>

          {filteredPatrones.length === 0 ? (
            <div className="glass-card" style={{ padding: '40px 20px', textAlign: 'center', margin: '20px 0' }}>
              <Inbox size={42} style={{ color: 'var(--text-muted)', margin: '0 auto 12px auto' }} />
              <h4 style={{ margin: '0 0 6px 0', fontFamily: 'Outfit' }}>No se encontraron Patrones Nacionales</h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
                No hay patrones nacionales registrados que coincidan con la dirección o búsqueda seleccionada.
              </p>
            </div>
          ) : (
            <div className="infra-cards-grid">
              {filteredPatrones.map((pat, idx) => (
                <div key={idx} className="infra-pn-card">
                  <div className="pn-card-top">
                    <div className="pn-card-code-banner">
                      <Award size={20} />
                      <span>{pat.clave}</span>
                    </div>
                    <div className="pn-card-tags">
                      <span className="badge-pill-purple">Dirección {pat.direccion}</span>
                      {pat.es_troncal && (
                        <span className="badge-pill-rose" title="Patrón troncal crítico: soporta más de 10 sistemas">
                          Troncal Crítico ({pat.num_sistemas || 0} sist)
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="pn-card-title">{pat.nombre}</h3>

                  {/* Impacto económico y de servicios */}
                  <div className="system-impact-banner">
                    <div className="impact-item">
                      <span className="impact-label">Sistemas que respalda:</span>
                      <span className="impact-val">{pat.num_sistemas || 0} sistemas</span>
                    </div>
                    <div className="impact-item">
                      <span className="impact-label">Servicios Derivados:</span>
                      <span className="impact-val">{(pat.total_servicios || 0).toLocaleString()} serv</span>
                    </div>
                    <div className="impact-item">
                      <span className="impact-label">Ingresos Vinculados:</span>
                      <span className="impact-val impact-val-money">
                        ${(pat.total_ingresos || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  {/* Sistemas de Referencia vinculados */}
                  <div className="pn-systems-section">
                    <div className="pn-systems-header">
                      <span>Sistemas de Referencia Conectados ({(pat.sistemas || []).length}):</span>
                    </div>
                    <div className="pn-systems-list">
                      {(pat.sistemas || []).map((sis, sIdx) => (
                        <div key={sIdx} className="system-chip-item">
                          <ArrowRight size={13} className="chip-arrow" />
                          <span className="chip-system-name">{sis.nombre}</span>
                          <span className="chip-system-dir">Dir {sis.direccion}</span>
                          {sis.es_inter_direccion && (
                            <span className="badge-inter-mini">Inter-Área</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODO C: MATRIZ CRUZADA DIRECCIÓN SISTEMA VS DIRECCIÓN PATRÓN (HEATMAP) */}
      {viewMode === 'matriz' && (
        <div className="infra-matrix-view">
          <div className="infra-matrix-legend">
            <div className="legend-item">
              <span className="legend-chip legend-local" />
              <span>Conexión Intradireccional (Misma Dirección)</span>
            </div>
            <div className="legend-item">
              <span className="legend-chip legend-inter" />
              <span>Conexión Transversal / Inter-Dirección (Soporte cruzado)</span>
            </div>
          </div>

          <div className="table-responsive-wrapper">
            <table className="matrix-table">
              <thead>
                <tr>
                  <th className="th-corner">Dir. Sistema \ Dir. Patrón</th>
                  {(matriz.columnas_dir_patron || []).map((col, cIdx) => (
                    <th key={cIdx} className="th-col-header">
                      Dirección {col}
                    </th>
                  ))}
                  <th className="th-total-col">Total Sistemas</th>
                </tr>
              </thead>
              <tbody>
                {(matriz.filas || []).map((row, rIdx) => (
                  <tr key={rIdx}>
                    <td className="td-row-header">
                      <strong>Dirección {row.dir_sistema}</strong>
                      {row.nombre_direccion && <span className="dir-sub-name">{row.nombre_direccion}</span>}
                    </td>
                    {(row.valores || []).map((val, cIdx) => {
                      const colDir = matriz.columnas_dir_patron[cIdx];
                      const isSameDir = String(row.dir_sistema) === String(colDir);
                      const isHighlighted = val > 0;

                      let cellClass = '';
                      if (isHighlighted) {
                        cellClass = isSameDir ? 'matrix-cell-local' : 'matrix-cell-inter';
                      }

                      return (
                        <td key={cIdx} className={`matrix-cell ${cellClass}`}>
                          {val > 0 ? (
                            <span className="cell-badge">
                              {val}
                              {isSameDir && <span className="cell-mini-tag">Local</span>}
                              {!isSameDir && <span className="cell-mini-tag inter">Transv.</span>}
                            </span>
                          ) : (
                            <span className="cell-dash">-</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="td-row-total">
                      <strong>{row.total_fila}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODO D: CATÁLOGO Y TABLA M-M COMPLETA */}
      {viewMode === 'tabla' && (
        <div className="infra-table-view">
          <div className="infra-table-header-info">
            <span>Mostrando {filteredRelaciones.length} relaciones oficiales de <strong>[vSistemaPatron]</strong>:</span>
          </div>

          <div className="table-responsive-wrapper">
            <table className="detail-table-base">
              <thead>
                <tr>
                  <th>Dir. Sistema</th>
                  <th>Sistema de Referencia</th>
                  <th>Dir. Patrón</th>
                  <th>Clave Patrón</th>
                  <th>Nombre del Patrón Nacional</th>
                  <th>Tipo de Enlace</th>
                </tr>
              </thead>
              <tbody>
                {pagedRelaciones.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                      No se encontraron relaciones para los filtros activos.
                    </td>
                  </tr>
                ) : (
                  pagedRelaciones.map((r, idx) => (
                    <tr key={idx}>
                      <td>
                        <span className="badge-dir">Dir {r.dir_sistema}</span>
                      </td>
                      <td>
                        <div className="cell-primary-text">{r.nombre_sistema}</div>
                        {r.clave_sistema && (
                          <div className="cell-sub-text">Clave: {r.clave_sistema}</div>
                        )}
                      </td>
                      <td>
                        <span className="badge-dir">Dir {r.dir_patron}</span>
                      </td>
                      <td>
                        <span className="pn-code-badge">{r.clave_patron}</span>
                      </td>
                      <td>
                        <div className="cell-primary-text">{r.nombre_patron}</div>
                      </td>
                      <td>
                        {r.es_inter_direccion ? (
                          <span className="badge-pill-cyan">
                            <Share2 size={12} /> Inter-Dirección
                          </span>
                        ) : (
                          <span className="badge-pill-green">
                            <CheckCircle2 size={12} /> Local ({r.dir_sistema})
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Paginación */}
          <div className="table-pagination-bar">
            <span>Página {pageTable} de {totalPagesRelaciones}</span>
            <div className="pagination-buttons">
              <button
                type="button"
                disabled={pageTable <= 1}
                onClick={() => setPageTable(p => Math.max(1, p - 1))}
                className="btn-outline-secondary"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={pageTable >= totalPagesRelaciones}
                onClick={() => setPageTable(p => Math.min(totalPagesRelaciones, p + 1))}
                className="btn-outline-secondary"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
