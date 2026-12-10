import React from 'react';
import { Doughnut } from 'react-chartjs-2';
import '../utils/chartSetup';
import { PieChart, ShieldCheck } from 'lucide-react';

export default function CoverageChart({ cobertura }) {
  const formatMoney = (val) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const labels = (cobertura || []).map(c => c.nombre);
  const dataValues = (cobertura || []).map(c => c.cantidad);
  const bgColors = (cobertura || []).map(c => c.color);

  const chartData = {
    labels: labels,
    datasets: [
      {
        data: dataValues,
        backgroundColor: bgColors,
        borderColor: '#ffffff',
        borderWidth: 2,
        hoverOffset: 6
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: {
        display: false
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            const item = cobertura[context.dataIndex];
            return [
              ` ${item.nombre}`,
              ` Servicios: ${item.cantidad} (${item.porcentaje}%)`,
              ` Ingresos: ${formatMoney(item.ingreso)}`
            ];
          }
        }
      }
    }
  };

  const totalServicios = (cobertura || []).reduce((acc, curr) => acc + curr.cantidad, 0);

  return (
    <div className="glass-card">
      <div className="chart-header">
        <div>
          <div className="chart-title">
            <PieChart size={18} color="var(--cenam-indigo)" />
            <span>Distribución de Cobertura y Trazabilidad</span>
          </div>
          <div className="chart-subtitle">
            Porcentaje de servicios con Sistemas o Patrones Nacionales vs Sin Asignar
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 240px) 1fr', gap: '24px', alignItems: 'center' }}>
        {/* Gráfico Donut */}
        <div style={{ position: 'relative', height: '230px' }}>
          <Doughnut data={chartData} options={chartOptions} />
          <div style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none'
          }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Total Muestra</span>
            <span style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'Outfit' }}>
              {new Intl.NumberFormat('es-MX').format(totalServicios)}
            </span>
          </div>
        </div>

        {/* Leyenda Detallada con Porcentaje e Ingresos */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {(cobertura || []).map((item, idx) => (
            <div 
              key={idx}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-tertiary)',
                borderLeft: `4px solid ${item.color}`
              }}
            >
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{item.nombre}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {formatMoney(item.ingreso)} generados
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '1.05rem', fontWeight: 700, fontFamily: 'Outfit' }}>
                  {item.porcentaje}%
                </span>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {item.cantidad} serv.
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
