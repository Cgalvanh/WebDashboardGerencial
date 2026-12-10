import React, { useState, useEffect, useCallback } from 'react';
import {
  Search, Filter, ChevronLeft, ChevronRight, CheckCircle2,
  AlertTriangle, XCircle, Layers, Building2, Cpu, FlaskConical,
  Edit3, Eye, ChevronDown, ChevronUp, Shield, Percent, Hash,
  DollarSign, Info, SlidersHorizontal
} from 'lucide-react';

const API_BASE = window.location.port === '5173'
  ? `http://${window.location.hostname}:5000/api`
  : '/api';

export default function TabVerificacionCIS({ filtrosOptions }) {
  // ---------- STATE ----------
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedDivision, setSelectedDivision] = useState('');
  const [selectedLab, setSelectedLab] = useState('');
  const [selectedSistema, setSelectedSistema] = useState('');
  const [selectedPN, setSelectedPN] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('TODOS');
  const [expandedCIS, setExpandedCIS] = useState(new Set());
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // ---------- FETCH ----------
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('page', page);
      params.append('page_size', pageSize);
      if (debouncedSearch) params.append('search', debouncedSearch);
      if (selectedDivision) params.append('divisiones', selectedDivision);
      if (selectedLab) params.append('laboratorios', selectedLab);
      if (selectedSistema) params.append('sistema', selectedSistema);
      if (selectedPN) params.append('patron_nacional', selectedPN);
      if (estadoFilter !== 'TODOS') params.append('estado', estadoFilter);

      const res = await fetch(`${API_BASE}/verificacion-cis-sectores?${params.toString()}`);
      if (res.ok) {
        setData(await res.json());
      }
    } catch (err) {
      console.error('Error cargando verificación CIS-Sectores:', err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, selectedDivision, selectedLab, selectedSistema, selectedPN, estadoFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  // ---------- HELPERS ----------
  const formatMoney = (val) => new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: 'MXN', maximumFractionDigits: 0
  }).format(val || 0);

  const formatNum = (val) => new Intl.NumberFormat('es-MX').format(val || 0);

  const toggleExpand = (cis) => {
    setExpandedCIS(prev => {
      const next = new Set(prev);
      next.has(cis) ? next.delete(cis) : next.add(cis);
      return next;
    });
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setSelectedDivision('');
    setSelectedLab('');
    setSelectedSistema('');
    setSelectedPN('');
    setEstadoFilter('TODOS');
    setPage(1);
  };

  const hasActiveFilters = selectedDivision || selectedLab || selectedSistema || selectedPN || estadoFilter !== 'TODOS' || debouncedSearch;

  // Get labs for selected division
  const labsForDivision = React.useMemo(() => {
    if (!filtrosOptions?.laboratorios_por_division || !selectedDivision) return [];
    return filtrosOptions.laboratorios_por_division[selectedDivision] || [];
  }, [filtrosOptions, selectedDivision]);

  // ---------- STATUS BADGE ----------
  const StatusBadge = ({ item }) => {
    if (!item.tiene_sector) {
      return (
        <span className="verif-badge verif-badge-danger">
          <XCircle size={13} />
          SIN ASIGNACIÓN
        </span>
      );
    }
    if (!item.porcentaje_valido) {
      return (
        <span className="verif-badge verif-badge-warning">
          <AlertTriangle size={13} />
          {item.suma_porcentaje}% ≠ 100%
        </span>
      );
    }
    return (
      <span className="verif-badge verif-badge-success">
        <CheckCircle2 size={13} />
        VÁLIDO
      </span>
    );
  };

  // ---------- SECTOR PILL ----------
  const SectorPill = ({ sector }) => {
    const ejeColors = { 'I': '#10b981', 'II': '#f59e0b', 'III': '#3b82f6' };
    const color = ejeColors[sector.eje] || '#6366f1';
    return (
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '6px 12px', borderRadius: '6px',
        background: `${color}10`, borderLeft: `3px solid ${color}`,
        fontSize: '0.82rem', gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
          <span style={{
            padding: '2px 6px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 700,
            background: `${color}20`, color: color, whiteSpace: 'nowrap'
          }}>
            {sector.eje}-{sector.sector}
          </span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {sector.descripcion}
          </span>
        </div>
        <div style={{
          fontWeight: 800, fontFamily: 'Outfit', color: color, whiteSpace: 'nowrap',
          minWidth: '50px', textAlign: 'right'
        }}>
          {sector.porcentaje}%
        </div>
      </div>
    );
  };

  if (!data && loading) {
    return (
      <div className="glass-card" style={{ padding: '60px', textAlign: 'center' }}>
        <div className="spin-loader" style={{ margin: '0 auto 16px auto' }}></div>
        <h3 style={{ fontFamily: 'Outfit', fontWeight: 600 }}>Cargando vista de verificación CIS → Sectores...</h3>
      </div>
    );
  }

  const items = data?.items || [];
  const totalCis = data?.total_cis || 0;
  const cisCon = data?.cis_con_sector || 0;
  const cisSin = data?.cis_sin_sector || 0;
  const totalPages = data?.total_paginas || 1;
  const currentPage = data?.page || 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>

      {/* ═══════ HEADER ═══════ */}
      <div className="glass-card" style={{ padding: '20px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <div style={{
                width: '40px', height: '40px', borderRadius: '12px',
                background: 'rgba(99, 102, 241, 0.15)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6366f1'
              }}>
                <Shield size={22} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, fontFamily: 'Outfit' }}>
                  Verificación y Gestión de Asignación CIS → Sectores
                </h2>
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Consulte, verifique y prepare la corrección de asignaciones sectoriales por CIS individual
                </p>
              </div>
            </div>
          </div>

          {/* Mini KPIs */}
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ textAlign: 'center', padding: '6px 16px', borderRadius: '8px', background: 'var(--bg-tertiary)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>CIS Filtrados</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, fontFamily: 'Outfit' }}>{formatNum(totalCis)}</div>
            </div>
            <div style={{ textAlign: 'center', padding: '6px 16px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.08)' }}>
              <div style={{ fontSize: '0.7rem', color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Con Sector</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, fontFamily: 'Outfit', color: '#10b981' }}>{formatNum(cisCon)}</div>
            </div>
            <div style={{ textAlign: 'center', padding: '6px 16px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.08)' }}>
              <div style={{ fontSize: '0.7rem', color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Sin Asignar</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, fontFamily: 'Outfit', color: '#ef4444' }}>{formatNum(cisSin)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════ SEARCH & FILTERS BAR ═══════ */}
      <div className="glass-card" style={{ padding: '14px 20px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>

          {/* Search Box */}
          <div style={{
            position: 'relative', flex: '1 1 280px', minWidth: '220px'
          }}>
            <Search size={15} style={{
              position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)',
              color: 'var(--text-muted)'
            }} />
            <input
              type="text"
              placeholder="Buscar por CIS, descripción, sistema, PN, laboratorio..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%', padding: '9px 12px 9px 36px', fontSize: '0.88rem',
                borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)', color: 'var(--text-primary)',
                outline: 'none', transition: 'border-color 0.2s'
              }}
            />
          </div>

          {/* Estado Filter */}
          <select
            value={estadoFilter}
            onChange={(e) => { setEstadoFilter(e.target.value); setPage(1); }}
            style={{
              padding: '9px 14px', fontSize: '0.85rem', borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
              color: estadoFilter === 'SIN_ASIGNAR' ? '#ef4444' : estadoFilter === 'PORCENTAJE_INVALIDO' ? '#f59e0b' : 'var(--text-primary)',
              fontWeight: estadoFilter !== 'TODOS' ? 700 : 400, cursor: 'pointer'
            }}
          >
            <option value="TODOS">📋 Todos los estados</option>
            <option value="ASIGNADO">✅ Con sector asignado</option>
            <option value="SIN_ASIGNAR">🔴 Sin asignación (prioridad)</option>
            <option value="PORCENTAJE_INVALIDO">⚠️ Porcentaje ≠ 100%</option>
          </select>

          {/* Toggle Advanced Filters */}
          <button
            onClick={() => setShowFiltersPanel(p => !p)}
            className="btn-filter"
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '9px 14px',
              background: showFiltersPanel ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-tertiary)',
              color: showFiltersPanel ? '#6366f1' : 'var(--text-secondary)',
              border: `1px solid ${showFiltersPanel ? '#6366f1' : 'var(--border-color)'}`,
              borderRadius: 'var(--radius-md)', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer'
            }}
          >
            <SlidersHorizontal size={15} />
            Filtros Avanzados
            {hasActiveFilters && (
              <span style={{
                width: '8px', height: '8px', borderRadius: '50%', background: '#6366f1'
              }}></span>
            )}
          </button>

          {hasActiveFilters && (
            <button
              onClick={handleClearFilters}
              style={{
                padding: '8px 14px', fontSize: '0.82rem', borderRadius: 'var(--radius-md)',
                border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)',
                color: '#ef4444', cursor: 'pointer', fontWeight: 600
              }}
            >
              Limpiar filtros
            </button>
          )}
        </div>

        {/* Advanced Filters Panel */}
        {showFiltersPanel && (
          <div style={{
            marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-color)',
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px'
          }}>
            {/* Division */}
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px', display: 'block' }}>
                <Building2 size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Dirección / Área
              </label>
              <select
                value={selectedDivision}
                onChange={(e) => { setSelectedDivision(e.target.value); setSelectedLab(''); setPage(1); }}
                style={{
                  width: '100%', padding: '8px 10px', fontSize: '0.84rem',
                  borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)', color: 'var(--text-primary)'
                }}
              >
                <option value="">Todas las direcciones</option>
                {(filtrosOptions?.divisiones || []).map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            {/* Laboratorio */}
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px', display: 'block' }}>
                <FlaskConical size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Laboratorio
              </label>
              <select
                value={selectedLab}
                onChange={(e) => { setSelectedLab(e.target.value); setPage(1); }}
                style={{
                  width: '100%', padding: '8px 10px', fontSize: '0.84rem',
                  borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)', color: 'var(--text-primary)'
                }}
              >
                <option value="">Todos los laboratorios</option>
                {(selectedDivision && labsForDivision.length > 0
                  ? labsForDivision
                  : Object.values(filtrosOptions?.laboratorios_por_division || {}).flat()
                ).filter((v, i, a) => a.indexOf(v) === i).sort().map(l => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>

            {/* Sistema de Referencia */}
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px', display: 'block' }}>
                <Cpu size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Sistema de Referencia
              </label>
              <input
                type="text"
                placeholder="Ej: Longitud, Masa..."
                value={selectedSistema}
                onChange={(e) => { setSelectedSistema(e.target.value); setPage(1); }}
                style={{
                  width: '100%', padding: '8px 10px', fontSize: '0.84rem',
                  borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)', color: 'var(--text-primary)'
                }}
              />
            </div>

            {/* Patrón Nacional */}
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px', display: 'block' }}>
                <Shield size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Patrón Nacional
              </label>
              <input
                type="text"
                placeholder="Ej: CNM-PNM-01..."
                value={selectedPN}
                onChange={(e) => { setSelectedPN(e.target.value); setPage(1); }}
                style={{
                  width: '100%', padding: '8px 10px', fontSize: '0.84rem',
                  borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)', color: 'var(--text-primary)'
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ═══════ RESULTS TABLE ═══════ */}
      <div className="glass-card" style={{ overflow: 'hidden' }}>
        {loading && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, height: '3px',
            background: 'linear-gradient(90deg, transparent, #6366f1, transparent)',
            animation: 'shimmer 1.5s infinite', zIndex: 10
          }}></div>
        )}

        <div className="table-responsive">
          <table className="custom-table" style={{ fontSize: '0.84rem' }}>
            <thead>
              <tr>
                <th style={{ width: '36px' }}></th>
                <th style={{ width: '180px' }}>Clave CIS</th>
                <th>Descripción del Servicio</th>
                <th style={{ width: '120px' }}>Dirección</th>
                <th style={{ width: '140px' }}>Laboratorio</th>
                <th style={{ textAlign: 'center', width: '60px' }}>
                  <span title="Servicios Prestados"><Hash size={13} /></span>
                </th>
                <th style={{ textAlign: 'right', width: '110px' }}>
                  <span title="Ingreso Total"><DollarSign size={13} /> Ingresos</span>
                </th>
                <th style={{ textAlign: 'center', width: '150px' }}>Estado Sector</th>
                <th style={{ textAlign: 'center', width: '60px' }}>
                  <span title="Acciones futuras de edición"><Edit3 size={13} /></span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-secondary)' }}>
                    <Search size={32} style={{ marginBottom: '10px', opacity: 0.3 }} />
                    <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                      No se encontraron CIS con los criterios especificados
                    </div>
                    <div style={{ fontSize: '0.82rem', marginTop: '4px' }}>
                      Ajuste los filtros o amplíe los términos de búsqueda
                    </div>
                  </td>
                </tr>
              ) : items.map((item, idx) => {
                const isExpanded = expandedCIS.has(item.cis);
                const hasSistemas = item.sistemas && item.sistemas.length > 0;
                const hasPNs = (item.pns_directos?.length > 0) || (item.pns_via_sistema?.length > 0);
                const rowBg = !item.tiene_sector
                  ? 'rgba(239, 68, 68, 0.03)'
                  : (!item.porcentaje_valido ? 'rgba(245, 158, 11, 0.03)' : 'transparent');

                return (
                  <React.Fragment key={item.cis || idx}>
                    {/* Main Row */}
                    <tr style={{ background: rowBg, cursor: 'pointer' }} onClick={() => toggleExpand(item.cis)}>
                      <td style={{ textAlign: 'center', padding: '8px 4px' }}>
                        {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </td>
                      <td>
                        <span style={{
                          fontFamily: 'JetBrains Mono, monospace', fontWeight: 600, fontSize: '0.8rem',
                          color: item.tiene_sector ? 'var(--text-primary)' : '#ef4444'
                        }}>
                          {item.cis || 'SIN CLAVE'}
                        </span>
                      </td>
                      <td>
                        <div style={{
                          maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap', fontSize: '0.82rem'
                        }}>
                          {item.descripcion}
                        </div>
                      </td>
                      <td>
                        <span style={{
                          padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem',
                          background: 'var(--bg-tertiary)', fontWeight: 600
                        }}>
                          {item.division} · {item.nombre_division?.split(' ').slice(0, 2).join(' ')}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.8rem' }}>{item.nombre_lab}</td>
                      <td style={{ textAlign: 'center', fontWeight: 700, fontFamily: 'Outfit' }}>
                        {formatNum(item.total_servicios)}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600, fontSize: '0.82rem', color: 'var(--cenam-emerald)' }}>
                        {formatMoney(item.ingreso_total)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <StatusBadge item={item} />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleExpand(item.cis); }}
                          title="Inspeccionar asignación sectorial"
                          style={{
                            width: '30px', height: '30px', borderRadius: '8px',
                            border: '1px solid var(--border-color)', background: 'var(--bg-tertiary)',
                            color: 'var(--text-secondary)', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                          }}
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>

                    {/* Expanded Detail Row */}
                    {isExpanded && (
                      <tr style={{ background: 'var(--bg-tertiary)' }}>
                        <td colSpan="9" style={{ padding: '0' }}>
                          <div style={{
                            padding: '16px 24px',
                            borderTop: '1px solid var(--border-color)',
                            borderBottom: '2px solid var(--border-color)',
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr 1fr',
                            gap: '20px'
                          }}>

                            {/* Col 1: Sistemas y PNs */}
                            <div>
                              <h4 style={{
                                margin: '0 0 10px 0', fontSize: '0.82rem', fontWeight: 700,
                                color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px',
                                display: 'flex', alignItems: 'center', gap: '6px'
                              }}>
                                <Cpu size={14} color="var(--cenam-blue)" />
                                Sistemas de Referencia ({item.sistemas?.length || 0})
                              </h4>
                              {hasSistemas ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  {item.sistemas.map((s, si) => (
                                    <div key={si} style={{
                                      padding: '4px 8px', borderRadius: '4px',
                                      background: 'rgba(30, 64, 175, 0.06)',
                                      fontSize: '0.8rem', fontWeight: 500
                                    }}>
                                      {s.nombre}
                                      {s.clave && <span style={{ color: 'var(--text-muted)', marginLeft: '6px', fontSize: '0.72rem' }}>({s.clave})</span>}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>Sin sistemas vinculados</div>
                              )}

                              <h4 style={{
                                margin: '14px 0 8px 0', fontSize: '0.82rem', fontWeight: 700,
                                color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px',
                                display: 'flex', alignItems: 'center', gap: '6px'
                              }}>
                                <Shield size={14} color="var(--cenam-emerald)" />
                                Patrones Nacionales ({(item.pns_directos?.length || 0) + (item.pns_via_sistema?.length || 0)})
                              </h4>
                              {hasPNs ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  {(item.pns_directos || []).map((p, pi) => (
                                    <div key={`d-${pi}`} style={{
                                      padding: '4px 8px', borderRadius: '4px',
                                      background: 'rgba(22, 163, 74, 0.06)',
                                      fontSize: '0.8rem', fontWeight: 500
                                    }}>
                                      {p.codigo}
                                      <span style={{ color: 'var(--text-muted)', marginLeft: '6px', fontSize: '0.72rem' }}>Directo</span>
                                    </div>
                                  ))}
                                  {(item.pns_via_sistema || []).map((p, pi) => (
                                    <div key={`v-${pi}`} style={{
                                      padding: '4px 8px', borderRadius: '4px',
                                      background: 'rgba(2, 132, 199, 0.06)',
                                      fontSize: '0.8rem', fontWeight: 500
                                    }}>
                                      {p.codigo}
                                      <span style={{ color: 'var(--text-muted)', marginLeft: '6px', fontSize: '0.72rem' }}>Vía {p.via}</span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>Sin patrones vinculados</div>
                              )}
                            </div>

                            {/* Col 2: Sectores Asignados */}
                            <div>
                              <h4 style={{
                                margin: '0 0 10px 0', fontSize: '0.82rem', fontWeight: 700,
                                color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px',
                                display: 'flex', alignItems: 'center', gap: '6px'
                              }}>
                                <Layers size={14} color="#ec4899" />
                                Asignación Sectorial ({item.sectores?.length || 0})
                              </h4>
                              {item.tiene_sector ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                  {item.sectores.map((s, si) => (
                                    <SectorPill key={si} sector={s} />
                                  ))}

                                  {/* Suma de porcentajes */}
                                  <div style={{
                                    marginTop: '8px', padding: '8px 12px', borderRadius: '6px',
                                    background: item.porcentaje_valido ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.1)',
                                    border: `1px solid ${item.porcentaje_valido ? 'rgba(16, 185, 129, 0.25)' : 'rgba(245, 158, 11, 0.3)'}`,
                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                  }}>
                                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                                      <Percent size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                                      Suma Total
                                    </span>
                                    <span style={{
                                      fontSize: '1rem', fontWeight: 800, fontFamily: 'Outfit',
                                      color: item.porcentaje_valido ? '#10b981' : '#f59e0b'
                                    }}>
                                      {item.suma_porcentaje}%
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <div style={{
                                  padding: '20px', borderRadius: '8px',
                                  background: 'rgba(239, 68, 68, 0.06)',
                                  border: '1px dashed rgba(239, 68, 68, 0.3)',
                                  textAlign: 'center'
                                }}>
                                  <AlertTriangle size={28} color="#ef4444" style={{ marginBottom: '8px' }} />
                                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#ef4444' }}>
                                    Sin Asignación Sectorial
                                  </div>
                                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                                    Este CIS requiere asignación de sectores para clasificar sus {formatNum(item.total_servicios)} servicios prestados.
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Col 3: Acciones Futuras */}
                            <div>
                              <h4 style={{
                                margin: '0 0 10px 0', fontSize: '0.82rem', fontWeight: 700,
                                color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px',
                                display: 'flex', alignItems: 'center', gap: '6px'
                              }}>
                                <Edit3 size={14} color="var(--cenam-amber)" />
                                Acciones
                              </h4>

                              <div style={{
                                padding: '14px', borderRadius: '8px',
                                background: 'rgba(99, 102, 241, 0.05)',
                                border: '1px solid rgba(99, 102, 241, 0.15)',
                                display: 'flex', flexDirection: 'column', gap: '8px'
                              }}>
                                <button disabled style={{
                                  padding: '10px 16px', borderRadius: '8px',
                                  background: !item.tiene_sector ? 'rgba(16, 185, 129, 0.12)' : 'rgba(99, 102, 241, 0.12)',
                                  border: `1px solid ${!item.tiene_sector ? 'rgba(16, 185, 129, 0.3)' : 'rgba(99, 102, 241, 0.3)'}`,
                                  color: !item.tiene_sector ? '#10b981' : '#6366f1',
                                  fontSize: '0.84rem', fontWeight: 600, cursor: 'not-allowed',
                                  opacity: 0.7, textAlign: 'left',
                                  display: 'flex', alignItems: 'center', gap: '8px'
                                }}>
                                  <Edit3 size={15} />
                                  {!item.tiene_sector ? 'Asignar Sectores →' : 'Editar Asignación →'}
                                </button>

                                <div style={{
                                  padding: '10px', borderRadius: '6px',
                                  background: 'rgba(245, 158, 11, 0.06)',
                                  border: '1px solid rgba(245, 158, 11, 0.15)'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                    <Info size={13} color="#f59e0b" />
                                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#f59e0b' }}>Próximamente</span>
                                  </div>
                                  <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                                    La edición directa de asignaciones se realizará mediante procedimiento almacenado
                                    (<code style={{ fontSize: '0.7rem' }}>sp_AsignarSectorCIS</code>) para garantizar integridad referencial
                                    y auditoría de cambios en la base de datos.
                                  </p>
                                </div>

                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                                  <strong>Categoría de cobertura:</strong> {item.categoria_cobertura}
                                </div>
                              </div>
                            </div>

                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* ═══════ PAGINATION ═══════ */}
        {totalPages > 1 && (
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '14px 20px', borderTop: '1px solid var(--border-color)'
          }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Mostrando {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, totalCis)} de {formatNum(totalCis)} CIS
            </span>

            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <button
                disabled={currentPage <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                style={{
                  padding: '6px 10px', borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                  opacity: currentPage <= 1 ? 0.4 : 1, display: 'flex', alignItems: 'center'
                }}
              >
                <ChevronLeft size={16} />
              </button>

              {/* Page numbers */}
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) pageNum = i + 1;
                else if (currentPage <= 3) pageNum = i + 1;
                else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                else pageNum = currentPage - 2 + i;
                return (
                  <button
                    key={pageNum}
                    onClick={() => setPage(pageNum)}
                    style={{
                      padding: '6px 12px', borderRadius: 'var(--radius-md)',
                      border: pageNum === currentPage ? '1px solid #6366f1' : '1px solid var(--border-color)',
                      background: pageNum === currentPage ? '#6366f1' : 'var(--bg-secondary)',
                      color: pageNum === currentPage ? '#ffffff' : 'var(--text-primary)',
                      fontSize: '0.82rem', fontWeight: pageNum === currentPage ? 700 : 400,
                      cursor: 'pointer', minWidth: '36px'
                    }}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                disabled={currentPage >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                style={{
                  padding: '6px 10px', borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                  opacity: currentPage >= totalPages ? 0.4 : 1, display: 'flex', alignItems: 'center'
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ═══════ FOOTER NOTA STORED PROCEDURES ═══════ */}
      <div className="glass-card" style={{
        padding: '14px 20px',
        background: 'rgba(99, 102, 241, 0.04)',
        border: '1px solid rgba(99, 102, 241, 0.12)'
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <Info size={18} color="#6366f1" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <strong style={{ color: 'var(--text-primary)' }}>Modelo de Edición Segura (Próxima Fase):</strong> La edición
            de asignaciones sectoriales se implementará mediante procedimientos almacenados en SQL Server para asegurar:
            <span style={{ fontWeight: 600 }}> (1)</span> Integridad referencial contra el catálogo de Ejes y Sectores,
            <span style={{ fontWeight: 600 }}> (2)</span> Validación de que la suma de porcentajes = 100%,
            <span style={{ fontWeight: 600 }}> (3)</span> Auditoría de cambios con usuario, fecha y valores anteriores,
            <span style={{ fontWeight: 600 }}> (4)</span> Control de concurrencia para ediciones simultáneas.
            <br />
            Procedimientos planificados: <code style={{ fontSize: '0.78rem', background: 'var(--bg-tertiary)', padding: '1px 5px', borderRadius: '3px' }}>sp_AsignarSectorCIS</code>,
            <code style={{ fontSize: '0.78rem', background: 'var(--bg-tertiary)', padding: '1px 5px', borderRadius: '3px' }}>sp_ActualizarSectorCIS</code>,
            <code style={{ fontSize: '0.78rem', background: 'var(--bg-tertiary)', padding: '1px 5px', borderRadius: '3px' }}>sp_EliminarSectorCIS</code>.
          </div>
        </div>
      </div>
    </div>
  );
}
