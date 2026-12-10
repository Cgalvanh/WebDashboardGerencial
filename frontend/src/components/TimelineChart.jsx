import React, { useState } from 'react';
import { Bar } from 'react-chartjs-2';
import '../utils/chartSetup';
import { TrendingUp, DollarSign, Layers, CheckSquare, Square } from 'lucide-react';

export default function TimelineChart({ temporalData }) {
  const [viewMode, setViewMode] = useState('interanual'); // 'interanual', 'paneles', 'continua'
  const [metricType, setMetricType] = useState('ingresos'); // 'ingresos', 'servicios'
  const [includeCostoInterno, setIncludeCostoInterno] = useState(true);
  const [selectedYearTab, setSelectedYearTab] = useState(null);

  const formatMoney = (val) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const formatNumber = (val) => new Intl.NumberFormat('es-MX').format(val || 0);

  const tieneTraslape = temporalData?.tiene_traslape_ano || false;
  const anos = temporalData?.anos_presentes || [];
  const seriesPorAno = temporalData?.series_por_ano || {};
  const resumenMensual = temporalData?.resumen_mensual || [];

  const mesesLabels = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  // Paleta de colores por año para distinción nítida en traslape
  const coloresAno = {
    '2024': { border: '#3b82f6', bg: 'rgba(59, 130, 246, 0.55)', line: '#60a5fa' },
    '2025': { border: '#10b981', bg: 'rgba(16, 185, 129, 0.55)', line: '#34d399' },
    '2026': { border: '#a855f7', bg: 'rgba(168, 85, 247, 0.55)', line: '#c084fc' }
  };

  const colorCostoInterno = {
    border: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.55)',
    borderHover: '#d97706'
  };

  // 1. Datos para Vista Comparativa Interanual
  const interanualDatasets = [];
  anos.forEach(a => {
    const dataAno = seriesPorAno[String(a)] || [];
    const color = coloresAno[String(a)] || { border: '#06b6d4', bg: 'rgba(6, 182, 212, 0.55)', line: '#38bdf8' };
    const valuesPrincipal = dataAno.map(m => metricType === 'ingresos' ? m.total_ingresos : m.total_servicios);

    interanualDatasets.push({
      label: `Año ${a} (${metricType === 'ingresos' ? 'Ingresos Comerciales' : 'Servicios Comerciales'})`,
      data: valuesPrincipal,
      backgroundColor: color.bg,
      borderColor: color.border,
      borderWidth: 2,
      borderRadius: 4
    });

    if (includeCostoInterno) {
      const valuesInterno = dataAno.map(m => metricType === 'ingresos' ? (m.total_costo_interno || 0) : (m.servicios_internos || 0));
      interanualDatasets.push({
        label: `Año ${a} (Costo Serv. Internos)`,
        data: valuesInterno,
        backgroundColor: 'rgba(245, 158, 11, 0.45)',
        borderColor: '#f59e0b',
        borderWidth: 2,
        borderRadius: 4
      });
    }
  });

  const interanualChartData = {
    labels: mesesLabels,
    datasets: interanualDatasets
  };

  // 2. Datos para Vista Continua Cronológica
  const continuaDatasets = [
    {
      type: 'bar',
      label: metricType === 'ingresos' ? 'Ingresos Comerciales ($ MXN)' : 'Servicios Comerciales',
      data: resumenMensual.map(r => metricType === 'ingresos' ? r.total_ingresos : (r.total_servicios - (r.servicios_internos || 0))),
      backgroundColor: 'rgba(59, 130, 246, 0.55)',
      borderColor: 'var(--cenam-blue)',
      borderWidth: 2,
      borderRadius: 4,
      yAxisID: 'y'
    }
  ];

  if (includeCostoInterno) {
    continuaDatasets.push({
      type: 'bar',
      label: metricType === 'ingresos' ? 'Costo Servicios Internos ($ MXN)' : 'Servicios Internos CENAM',
      data: resumenMensual.map(r => metricType === 'ingresos' ? (r.total_costo_interno || 0) : (r.servicios_internos || 0)),
      backgroundColor: colorCostoInterno.bg,
      borderColor: colorCostoInterno.border,
      borderWidth: 2,
      borderRadius: 4,
      yAxisID: 'y'
    });
  }

  const continuaChartData = {
    labels: resumenMensual.map(r => r.label),
    datasets: continuaDatasets
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        labels: {
          usePointStyle: true,
          pointStyle: 'rectRounded',
          font: { size: 12 }
        }
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            const label = context.dataset.label || '';
            const val = context.raw || 0;
            const isMoney = label.includes('Ingreso') || label.includes('Costo') || label.includes('$');
            return isMoney 
              ? ` ${label}: ${formatMoney(val)}` 
              : ` ${label}: ${formatNumber(val)}`;
          }
        }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(100, 116, 139, 0.12)' },
        ticks: { color: 'var(--text-secondary)' }
      },
      y: {
        grid: { color: 'rgba(100, 116, 139, 0.12)' },
        ticks: {
          color: 'var(--text-secondary)',
          callback: (val) => metricType === 'ingresos' ? formatMoney(val) : formatNumber(val)
        }
      }
    }
  };

  // Año activo para vista de paneles
  const activeYear = selectedYearTab || (anos.length > 0 ? String(anos[0]) : '2024');
  const singleYearData = seriesPorAno[activeYear] || [];
  const singleYearDatasets = [
    {
      label: `${metricType === 'ingresos' ? 'Ingresos Comerciales' : 'Servicios'} - Año ${activeYear}`,
      data: singleYearData.map(m => metricType === 'ingresos' ? m.total_ingresos : m.total_servicios),
      backgroundColor: coloresAno[activeYear]?.bg || 'rgba(30, 64, 175, 0.55)',
      borderColor: coloresAno[activeYear]?.border || 'var(--cenam-blue)',
      borderWidth: 2,
      borderRadius: 4
    }
  ];

  if (includeCostoInterno) {
    singleYearDatasets.push({
      label: `Costo Serv. Internos - Año ${activeYear}`,
      data: singleYearData.map(m => metricType === 'ingresos' ? (m.total_costo_interno || 0) : (m.servicios_internos || 0)),
      backgroundColor: colorCostoInterno.bg,
      borderColor: colorCostoInterno.border,
      borderWidth: 2,
      borderRadius: 4
    });
  }

  const singleYearChartData = {
    labels: mesesLabels,
    datasets: singleYearDatasets
  };

  // Totales acumulados para métricas rápidas
  const totalIngresosPeriodo = resumenMensual.reduce((acc, curr) => acc + (curr.total_ingresos || 0), 0);
  const totalCostoInternoPeriodo = resumenMensual.reduce((acc, curr) => acc + (curr.total_costo_interno || 0), 0);

  return (
    <div className="glass-card" style={{ marginBottom: '24px' }}>
      <div className="chart-header" style={{ flexWrap: 'wrap', gap: '14px', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 320px' }}>
          <div className="chart-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <TrendingUp size={18} color="var(--cenam-blue)" />
            <span>Evolución Temporal de Servicios e Ingresos Mensuales</span>
          </div>
          <div className="chart-subtitle">
            {tieneTraslape 
              ? '⚠️ Traslape de año detectado: Gráficas separadas por año (estadísticas calculadas según fecha oficial Entregable)'
              : 'Estadísticas mensuales calculadas con base en la fecha de entrega del servicio (Entregable)'}
          </div>
        </div>

        {/* Controles de Vista, Métrica e Inclusión de Costos Internos */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          {/* Botón de Alternancia: Incluir Costos de Servicios Internos */}
          <button
            onClick={() => setIncludeCostoInterno(!includeCostoInterno)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              fontSize: '0.78rem',
              borderRadius: 'var(--radius-sm)',
              border: includeCostoInterno ? '1px solid #f59e0b' : '1px solid var(--border-color)',
              background: includeCostoInterno ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-tertiary)',
              color: includeCostoInterno ? '#d97706' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: 600,
              transition: 'all 0.2s ease'
            }}
            title="Alternar serie con el costo de servicios internos CENAM"
          >
            {includeCostoInterno ? <CheckSquare size={15} color="#f59e0b" /> : <Square size={15} />}
            <span>Serie: Costos Servicios Internos</span>
          </button>

          {/* Selector de Métrica */}
          <div style={{ display: 'flex', background: 'var(--bg-tertiary)', padding: '3px', borderRadius: 'var(--radius-sm)' }}>
            <button
              onClick={() => setMetricType('ingresos')}
              style={{
                padding: '4px 10px',
                fontSize: '0.78rem',
                border: 'none',
                background: metricType === 'ingresos' ? 'var(--cenam-emerald)' : 'transparent',
                color: metricType === 'ingresos' ? '#ffffff' : 'var(--text-secondary)',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              $ Ingresos
            </button>
            <button
              onClick={() => setMetricType('servicios')}
              style={{
                padding: '4px 10px',
                fontSize: '0.78rem',
                border: 'none',
                background: metricType === 'servicios' ? 'var(--cenam-blue)' : 'transparent',
                color: metricType === 'servicios' ? '#ffffff' : 'var(--text-secondary)',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              # Servicios
            </button>
          </div>

          {/* Selector de Modo de Gráfica (Especial para traslape) */}
          {tieneTraslape && (
            <div style={{ display: 'flex', background: 'var(--bg-tertiary)', padding: '3px', borderRadius: 'var(--radius-sm)' }}>
              <button
                onClick={() => setViewMode('interanual')}
                className={`year-tab-btn ${viewMode === 'interanual' ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                title="Separar por año comparando mes a mes"
              >
                Comparativa Anual
              </button>
              <button
                onClick={() => setViewMode('paneles')}
                className={`year-tab-btn ${viewMode === 'paneles' ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                title="Pestañas individuales por cada año"
              >
                Pestaña por Año
              </button>
              <button
                onClick={() => setViewMode('continua')}
                className={`year-tab-btn ${viewMode === 'continua' ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                title="Línea temporal continua"
              >
                Continua
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mini-resumen de Totales del Período */}
      {includeCostoInterno && (
        <div style={{
          display: 'flex',
          gap: '16px',
          alignItems: 'center',
          flexWrap: 'wrap',
          padding: '8px 14px',
          margin: '10px 0 14px 0',
          background: 'rgba(245, 158, 11, 0.08)',
          border: '1px solid rgba(245, 158, 11, 0.25)',
          borderRadius: 'var(--radius-sm)',
          fontSize: '0.80rem'
        }}>
          <div>
            <span style={{ color: 'var(--text-secondary)' }}>Ingresos Comerciales: </span>
            <strong style={{ color: 'var(--cenam-emerald)' }}>{formatMoney(totalIngresosPeriodo)}</strong>
          </div>
          <div style={{ width: '1px', height: '14px', background: 'rgba(245, 158, 11, 0.3)' }} />
          <div>
            <span style={{ color: 'var(--text-secondary)' }}>Costo Servicios Internos CENAM: </span>
            <strong style={{ color: '#d97706' }}>{formatMoney(totalCostoInternoPeriodo)}</strong>
          </div>
          <div style={{ width: '1px', height: '14px', background: 'rgba(245, 158, 11, 0.3)' }} />
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
            Los servicios internos tienen valor asignado pero no computan como ingreso comercial.
          </div>
        </div>
      )}

      {/* Sub-selector de Pestaña de Año (si modo = paneles) */}
      {tieneTraslape && viewMode === 'paneles' && (
        <div className="year-tabs-bar" style={{ marginTop: '8px' }}>
          {anos.map(a => (
            <button
              key={a}
              onClick={() => setSelectedYearTab(String(a))}
              className={`year-tab-btn ${activeYear === String(a) ? 'active' : ''}`}
            >
              Año {a}
            </button>
          ))}
        </div>
      )}

      {/* Contenedor del Gráfico */}
      <div className="chart-container-box" style={{ height: '340px' }}>
        {viewMode === 'interanual' || !tieneTraslape ? (
          <Bar data={interanualChartData} options={chartOptions} />
        ) : viewMode === 'paneles' ? (
          <Bar data={singleYearChartData} options={chartOptions} />
        ) : (
          <Bar data={continuaChartData} options={chartOptions} />
        )}
      </div>
    </div>
  );
}
