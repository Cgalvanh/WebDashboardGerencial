import React, { useState } from 'react';
import { Doughnut, Bar } from 'react-chartjs-2';
import '../utils/chartSetup';
import { 
  AlertTriangle, 
  CheckCircle2, 
  PieChart, 
  BarChart2, 
  Layers, 
  Building2, 
  TrendingUp, 
  Search, 
  Filter, 
  ShieldAlert, 
  DollarSign, 
  Briefcase 
} from 'lucide-react';

export default function TabSectoresAtendidos({ data, loading }) {
  const [subTab, setSubTab] = useState('ranking'); // 'ranking' | 'alertas_cis' | 'alertas_labs'
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEjeFilter, setSelectedEjeFilter] = useState('TODOS');

  if (loading && !data) {
    return (
      <div className="glass-card" style={{ padding: '60px', textAlign: 'center' }}>
        <div className="spin-loader" style={{ margin: '0 auto 16px auto' }}></div>
        <h3 style={{ fontFamily: 'Outfit', fontWeight: 600 }}>Cargando análisis de vServicioSector...</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Calculando distribución porcentual por CIS y evaluación de cobertura de sectores...
        </p>
      </div>
    );
  }

  const resumen = data?.resumen;
  const por_eje = data?.por_eje || [];
  const por_sector = data?.por_sector || [];
  const unassigned_cis = data?.unassigned_cis || [];
  const unassigned_labs = data?.unassigned_labs || [];

  if (!resumen || resumen.total_servicios === 0) {
    return (
      <div className="glass-card" style={{ padding: '60px 30px', textAlign: 'center', margin: '20px 0' }}>
        <Building2 size={48} style={{ color: 'var(--text-muted)', margin: '0 auto 16px auto' }} />
        <h3 style={{ fontFamily: 'Outfit', fontWeight: 600, margin: '0 0 8px 0' }}>
          No se encontraron servicios prestados en el alcance seleccionado
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', maxWidth: '520px', margin: '0 auto' }}>
          No hay transacciones entregadas que coincidan con los filtros activos. Seleccione "Todas las direcciones" o amplíe el rango de fechas para explorar la distribución de sectores atendidos.
        </p>
      </div>
    );
  }

  const formatMoney = (val) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const formatNumber = (val) => {
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(val || 0);
  };

  // --- PREPARACIÓN DE GRÁFICO 1: DONUT POR EJE ---
  const ejeLabels = [
    ...(por_eje || []).map(e => e.nombre || 'Eje'),
    'Sin Asignación de Sector (ALERTA)'
  ];
  const ejeValues = [
    ...(por_eje || []).map(e => e.servicios || 0),
    resumen.servicios_sin_sector || 0
  ];
  const ejeColors = [
    ...(por_eje || []).map(e => e.color || '#3b82f6'),
    '#f43f5e' // Crimson Red for Unassigned
  ];

  const chartEjeData = {
    labels: ejeLabels,
    datasets: [
      {
        data: ejeValues,
        backgroundColor: ejeColors,
        borderColor: 'var(--bg-card)',
        borderWidth: 2,
        hoverOffset: 6
      }
    ]
  };

  const totalServiciosMuestra = resumen.total_servicios || 1;

  const chartEjeOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => {
            const idx = context.dataIndex;
            const label = ejeLabels[idx];
            const val = ejeValues[idx];
            const pct = ((val / totalServiciosMuestra) * 100).toFixed(2);
            return [` ${label}`, ` Servicios: ${formatNumber(val)} (${pct}%)`];
          }
        }
      }
    }
  };

  // --- PREPARACIÓN DE GRÁFICO 2: BAR CHART TOP SECTORES ---
  const topSectoresChart = (por_sector || []).slice(0, 10);
  const chartSectoresData = {
    labels: topSectoresChart.map(s => s.descripcion || 'Sector'),
    datasets: [
      {
        label: 'Servicios Ponderados',
        data: topSectoresChart.map(s => s.servicios || 0),
        backgroundColor: 'rgba(99, 102, 241, 0.85)',
        borderColor: '#6366f1',
        borderWidth: 1,
        borderRadius: 6
      }
    ]
  };

  const chartSectoresOptions = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => {
            const sec = topSectoresChart[context.dataIndex];
            if (!sec) return [];
            return [
              ` ${sec.descripcion} (${sec.eje}-${sec.sector})`,
              ` Servicios Ponderados: ${formatNumber(sec.servicios)} (${sec.pct_servicios_total || 0}% del total)`,
              ` % sobre muestra asignada: ${sec.pct_servicios_asignados || 0}%`,
              ` Ingresos generados: ${formatMoney(sec.ingreso)}`,
              ` CIS vinculados: ${sec.num_cis || 0}`
            ];
          }
        }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(255, 255, 255, 0.06)' },
        ticks: { color: 'var(--text-secondary)', font: { size: 11 } }
      },
      y: {
        grid: { display: false },
        ticks: { color: 'var(--text-primary)', font: { size: 11, weight: '600' } }
      }
    }
  };

  // Filtrado de Tabla de Sectores
  const sectoresFiltrados = (por_sector || []).filter(s => {
    if (!s) return false;
    const matchEje = selectedEjeFilter === 'TODOS' || s.eje === selectedEjeFilter;
    const term = (searchTerm || '').trim().toLowerCase();
    const matchSearch = !term || 
      String(s.descripcion || '').toLowerCase().includes(term) ||
      String(s.sector_full || '').toLowerCase().includes(term);
    return matchEje && matchSearch;
  });

  // Filtrado de Alertas CIS
  const cisAlertasFiltradas = (unassigned_cis || []).filter(c => {
    if (!c) return false;
    const term = (searchTerm || '').trim().toLowerCase();
    if (!term) return true;
    return String(c.cis || '').toLowerCase().includes(term) ||
           String(c.descripcion || '').toLowerCase().includes(term) ||
           String(c.division || '').toLowerCase().includes(term) ||
           String(c.laboratorio || '').toLowerCase().includes(term);
  });

  return (
    <div className="tab-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* 1. BANNER PRINCIPAL DE ALERTA DE COBERTURA EN VSERVICIOSECTOR */}
      <div style={{
        padding: '20px 24px',
        borderRadius: 'var(--radius-lg)',
        background: resumen.pct_sin_sector > 15 
          ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(245, 158, 11, 0.12) 100%)' 
          : 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(59, 130, 246, 0.12) 100%)',
        border: resumen.pct_sin_sector > 15 
          ? '1px solid rgba(239, 68, 68, 0.35)' 
          : '1px solid rgba(16, 185, 129, 0.35)',
        display: 'flex',
        alignItems: 'center',
        gap: '20px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{
          width: '54px',
          height: '54px',
          borderRadius: '16px',
          background: resumen.pct_sin_sector > 15 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(16, 185, 129, 0.2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: resumen.pct_sin_sector > 15 ? '#ef4444' : '#10b981',
          flexShrink: 0
        }}>
          {resumen.pct_sin_sector > 15 ? <AlertTriangle size={30} /> : <CheckCircle2 size={30} />}
        </div>

        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, fontFamily: 'Outfit', margin: 0 }}>
              Evaluación de Asignación de Sector en [SCSAdmin].[vServicioSector]
            </h3>
            <span style={{
              padding: '3px 10px',
              borderRadius: '20px',
              fontSize: '0.75rem',
              fontWeight: 700,
              background: resumen.pct_sin_sector > 15 ? 'rgba(239, 68, 68, 0.25)' : 'rgba(16, 185, 129, 0.25)',
              color: resumen.pct_sin_sector > 15 ? '#f87171' : '#34d399',
              border: resumen.pct_sin_sector > 15 ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(16, 185, 129, 0.4)'
            }}>
              {resumen.pct_sin_sector > 15 ? 'ALERTA DE COBERTURA' : 'COBERTURA ÓPTIMA'}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
            {resumen.pct_sin_sector > 0 ? (
              <>
                El <strong style={{ color: '#ef4444' }}>{resumen.pct_sin_sector}%</strong> de los servicios prestados 
                (<strong>{formatNumber(resumen.servicios_sin_sector)} servicios</strong> por un total de <strong>{formatMoney(resumen.ingreso_sin_sector)}</strong>) 
                <span style={{ color: 'var(--text-primary)' }}> no cuentan con una clasificación de sector en la vista vServicioSector</span>. 
                Los siguientes indicadores muestran la distribución del <strong>{resumen.pct_con_sector}%</strong> que sí dispone de asignación sectorial.
              </>
            ) : (
              <>El 100% de los servicios prestados cuentan con asignación sectorial válida en vServicioSector.</>
            )}
          </p>
        </div>
      </div>

      {/* 2. TARJETAS KPI DE METRICAS CLAVE */}
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        
        {/* Card 1: Total Muestra */}
        <div className="glass-card kpi-card">
          <div className="kpi-icon-box" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1' }}>
            <Briefcase size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Servicios Prestados Muestra</span>
            <div className="kpi-value">{formatNumber(resumen.total_servicios)}</div>
            <span className="kpi-subtext">Total transacciones entregadas</span>
          </div>
        </div>

        {/* Card 2: Servicios Con Sector */}
        <div className="glass-card kpi-card">
          <div className="kpi-icon-box" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
            <CheckCircle2 size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Con Sector Asignado</span>
            <div className="kpi-value" style={{ color: '#10b981' }}>
              {resumen.pct_con_sector}%
            </div>
            <span className="kpi-subtext">
              {formatNumber(resumen.servicios_con_sector)} serv &bull; {formatMoney(resumen.ingreso_con_sector)}
            </span>
          </div>
        </div>

        {/* Card 3: Servicios Sin Sector (ALERTA CRÍTICA) */}
        <div className="glass-card kpi-card" style={{ borderLeft: '4px solid #ef4444' }}>
          <div className="kpi-icon-box" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
            <AlertTriangle size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label" style={{ color: '#ef4444', fontWeight: 700 }}>
              Sin Asignación (ALERTA)
            </span>
            <div className="kpi-value" style={{ color: '#ef4444' }}>
              {resumen.pct_sin_sector}%
            </div>
            <span className="kpi-subtext" style={{ color: '#f87171' }}>
              {formatNumber(resumen.servicios_sin_sector)} serv sin sector
            </span>
          </div>
        </div>

        {/* Card 4: Ingresos No Clasificados */}
        <div className="glass-card kpi-card">
          <div className="kpi-icon-box" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
            <DollarSign size={22} />
          </div>
          <div className="kpi-content">
            <span className="kpi-label">Ingresos sin Clasificar</span>
            <div className="kpi-value" style={{ color: '#f59e0b' }}>
              {resumen.pct_ingreso_sin_sector}%
            </div>
            <span className="kpi-subtext">
              {formatMoney(resumen.ingreso_sin_sector)} sin sector
            </span>
          </div>
        </div>

      </div>

      {/* 3. SECCIÓN DE GRÁFICOS EJECUTIVOS */}
      <div className="charts-dual-grid">
        
        {/* Gráfico 1: Donut Ejes Estratégicos */}
        <div className="glass-card">
          <div className="chart-header">
            <div>
              <div className="chart-title">
                <PieChart size={18} color="var(--cenam-indigo)" />
                <span>Distribución por Eje Estratégico</span>
              </div>
              <div className="chart-subtitle">
                Eje I (Bienestar/Salud), Eje II (Comercio), Eje III (Industria) vs Sin Asignación
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 220px) 1fr', gap: '20px', alignItems: 'center' }}>
            <div style={{ position: 'relative', height: '220px' }}>
              <Doughnut data={chartEjeData} options={chartEjeOptions} />
              <div style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none'
              }}>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Evaluados</span>
                <span style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'Outfit' }}>
                  {formatNumber(resumen.total_servicios)}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(por_eje || []).map((e, idx) => (
                <div 
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-tertiary)',
                    borderLeft: `4px solid ${e.color}`
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{e.nombre}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                      {formatMoney(e.ingreso)} generados
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '1rem', fontWeight: 700, fontFamily: 'Outfit' }}>
                      {e.pct_servicios}%
                    </span>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {formatNumber(e.servicios)} serv.
                    </div>
                  </div>
                </div>
              ))}

              {/* Fila Especial para Sin Asignación */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(239, 68, 68, 0.08)',
                borderLeft: '4px solid #ef4444'
              }}>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#ef4444' }}>
                    Sin Asignación de Sector (ALERTA)
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#f87171' }}>
                    {formatMoney(resumen.ingreso_sin_sector)} no clasificables
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '1rem', fontWeight: 800, fontFamily: 'Outfit', color: '#ef4444' }}>
                    {resumen.pct_sin_sector}%
                  </span>
                  <div style={{ fontSize: '0.72rem', color: '#f87171' }}>
                    {formatNumber(resumen.servicios_sin_sector)} serv.
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* Gráfico 2: Horizontal Bar Chart Top Sectores */}
        <div className="glass-card">
          <div className="chart-header">
            <div>
              <div className="chart-title">
                <BarChart2 size={18} color="var(--cenam-indigo)" />
                <span>Top 10 Sectores Industriales & Sociales Atendidos</span>
              </div>
              <div className="chart-subtitle">
                Volumen ponderado de servicios prestados por sector clasificado
              </div>
            </div>
          </div>

          <div style={{ height: '230px', position: 'relative' }}>
            <Bar data={chartSectoresData} options={chartSectoresOptions} />
          </div>
        </div>

      </div>

      {/* 4. SUB-TAB BARRA NAVEGADORA LOCAL Y FILTROS */}
      <div className="glass-card" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          
          {/* Botones de Sub-Pestaña */}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => setSubTab('ranking')}
              className={`btn-filter ${subTab === 'ranking' ? 'active' : ''}`}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Layers size={15} />
              <span>Ranking Completo de Sectores ({por_sector?.length || 0})</span>
            </button>

            <button
              onClick={() => setSubTab('alertas_cis')}
              className={`btn-filter ${subTab === 'alertas_cis' ? 'active' : ''}`}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '6px',
                borderColor: subTab === 'alertas_cis' ? '#ef4444' : 'rgba(239, 68, 68, 0.3)',
                color: subTab === 'alertas_cis' ? '#ffffff' : '#f87171',
                background: subTab === 'alertas_cis' ? '#ef4444' : 'rgba(239, 68, 68, 0.1)'
              }}
            >
              <ShieldAlert size={15} />
              <span>CIS Sin Asignación (Alerta: {unassigned_cis?.length || 0})</span>
            </button>

            <button
              onClick={() => setSubTab('alertas_labs')}
              className={`btn-filter ${subTab === 'alertas_labs' ? 'active' : ''}`}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Building2 size={15} />
              <span>Alertas por Laboratorio ({unassigned_labs?.length || 0})</span>
            </button>
          </div>

          {/* Buscador Local y Filtro por Eje */}
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            {subTab === 'ranking' && (
              <select
                value={selectedEjeFilter}
                onChange={(e) => setSelectedEjeFilter(e.target.value)}
                className="select-custom"
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              >
                <option value="TODOS">Todos los Ejes Estratégicos</option>
                <option value="I">Eje I (Bienestar/Salud/Ambiente)</option>
                <option value="II">Eje II (Comercio/Consumo)</option>
                <option value="III">Eje III (Industria/Energía/Manufactura)</option>
              </select>
            )}

            <div className="search-input-box" style={{ width: '220px' }}>
              <Search size={14} className="search-icon" />
              <input
                type="text"
                placeholder="Buscar sector, CIS o lab..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ padding: '6px 10px 6px 32px', fontSize: '0.82rem' }}
              />
            </div>
          </div>

        </div>
      </div>

      {/* 5. CONTENIDO DE LA SUB-PESTAÑA SELECCIONADA */}

      {/* SUB-TAB 1: RANKING DE SECTORES */}
      {subTab === 'ranking' && (
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Eje</th>
                  <th>Sector</th>
                  <th>Descripción del Sector</th>
                  <th style={{ textAlign: 'right' }}>Servicios Ponderados</th>
                  <th style={{ textAlign: 'right' }}>% Muestra Total</th>
                  <th style={{ textAlign: 'right' }}>% Muestra Asignada</th>
                  <th style={{ textAlign: 'right' }}>Ingresos Generados (MXN)</th>
                  <th style={{ textAlign: 'center' }}>CIS Vinculados</th>
                </tr>
              </thead>
              <tbody>
                {sectoresFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-secondary)' }}>
                      No se encontraron sectores coincidentes con los filtros especificados.
                    </td>
                  </tr>
                ) : (
                  sectoresFiltrados.map((s, idx) => {
                    const colorEje = s.eje === 'I' ? '#10b981' : s.eje === 'II' ? '#f59e0b' : '#3b82f6';
                    return (
                      <tr key={idx}>
                        <td>
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            background: `${colorEje}20`,
                            color: colorEje,
                            border: `1px solid ${colorEje}40`
                          }}>
                            Eje {s.eje}
                          </span>
                        </td>
                        <td><strong style={{ fontFamily: 'Outfit' }}>{s.sector}</strong></td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{s.descripcion}</div>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, fontFamily: 'Outfit' }}>
                          {formatNumber(s.servicios)}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="badge-percent">{s.pct_servicios_total}%</span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="badge-percent" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1' }}>
                            {s.pct_servicios_asignados}%
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--cenam-emerald)' }}>
                          {formatMoney(s.ingreso)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="tab-badge-count">{s.num_cis} CIS</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: TABLERO DE ALERTAS POR CIS SIN ASIGNACIÓN */}
      {subTab === 'alertas_cis' && (
        <div className="glass-card" style={{ borderTop: '4px solid #ef4444' }}>
          <div style={{ padding: '20px 24px 12px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <ShieldAlert size={20} color="#ef4444" />
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, fontFamily: 'Outfit' }}>
                Tablero de Control: Servicios Prestados CIS Sin Asignación en vServicioSector
              </h3>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Lista ordenada por volumen de prestaciones de los CIS que no cuentan con sector registrado. 
              Utilice este listado para completar el catálogo de sectores.
            </p>
          </div>

          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Clave CIS</th>
                  <th>Descripción del Servicio</th>
                  <th>Dirección / Área</th>
                  <th>Laboratorio Responsable</th>
                  <th style={{ textAlign: 'right' }}>Servicios Prestados</th>
                  <th style={{ textAlign: 'right' }}>Ingresos No Clasificados</th>
                  <th style={{ textAlign: 'center' }}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {cisAlertasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-secondary)' }}>
                      No se encontraron registros de CIS sin asignación con los términos buscados.
                    </td>
                  </tr>
                ) : (
                  cisAlertasFiltradas.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        <span style={{ 
                          fontFamily: 'monospace', 
                          fontWeight: 700, 
                          color: '#f87171',
                          background: 'rgba(239, 68, 68, 0.1)',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          border: '1px solid rgba(239, 68, 68, 0.25)'
                        }}>
                          {item.cis || 'SIN CLAVE'}
                        </span>
                      </td>
                      <td style={{ maxWidth: '320px' }}>
                        <div style={{ fontSize: '0.82rem', lineHeight: '1.35' }}>
                          {item.descripcion}
                        </div>
                      </td>
                      <td>
                        <span className="badge-div">Dir {item.division}</span>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{item.laboratorio}</div>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, fontFamily: 'Outfit', color: '#ef4444' }}>
                        {formatNumber(item.servicios_count)}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {formatMoney(item.ingreso_total)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '12px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: 'rgba(239, 68, 68, 0.2)',
                          color: '#f87171',
                          border: '1px solid rgba(239, 68, 68, 0.4)'
                        }}>
                          ALERTA
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ALERTAS POR LABORATORIO */}
      {subTab === 'alertas_labs' && (
        <div className="glass-card">
          <div style={{ padding: '20px 24px 12px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Building2 size={20} color="var(--cenam-indigo)" />
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, fontFamily: 'Outfit' }}>
                Volumen de Servicios Sin Sector por Laboratorio Responsable
              </h3>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Identificación de las áreas y laboratorios con mayor acumulación de transacciones sin asignación sectorial.
            </p>
          </div>

          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Laboratorio</th>
                  <th>Dirección</th>
                  <th style={{ textAlign: 'right' }}>Servicios Sin Asignación</th>
                  <th style={{ textAlign: 'right' }}>Monto Afectado (MXN)</th>
                  <th style={{ textAlign: 'center' }}>Nivel de Atención</th>
                </tr>
              </thead>
              <tbody>
                {(unassigned_labs || []).map((labItem, idx) => (
                  <tr key={idx}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{labItem.laboratorio}</div>
                    </td>
                    <td>
                      <span className="badge-div">Dir {labItem.division}</span>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 800, fontFamily: 'Outfit', color: '#ef4444' }}>
                      {formatNumber(labItem.servicios_count)} serv
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatMoney(labItem.ingreso_total)}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span style={{
                        padding: '3px 10px',
                        borderRadius: '12px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        background: labItem.servicios_count > 200 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                        color: labItem.servicios_count > 200 ? '#f87171' : '#fbbf24'
                      }}>
                        {labItem.servicios_count > 200 ? 'ALTO IMPACTO' : 'REVISIÓN REQUERIDA'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
}
