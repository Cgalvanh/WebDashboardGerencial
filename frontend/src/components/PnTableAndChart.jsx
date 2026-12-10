import React, { useState } from 'react';
import { Bar } from 'react-chartjs-2';
import '../utils/chartSetup';
import { Award, Search, ArrowUpDown, ShieldCheck } from 'lucide-react';

export default function PnTableAndChart({ pnsData }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('ingreso_total');
  const [sortAsc, setSortAsc] = useState(false);

  const formatMoney = (val) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const formatNumber = (val) => new Intl.NumberFormat('es-MX').format(val || 0);

  // Filtrado y ordenamiento de la tabla
  const filteredList = (pnsData || []).filter(item => {
    const s = searchTerm.toLowerCase();
    return (
      item.codigo.toLowerCase().includes(s) ||
      item.nombre.toLowerCase().includes(s) ||
      (item.custodio && item.custodio.toLowerCase().includes(s))
    );
  }).sort((a, b) => {
    let valA = a[sortField];
    let valB = b[sortField];
    if (typeof valA === 'string') {
      return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
    }
    return sortAsc ? valA - valB : valB - valA;
  });

  // Top 8 Patrones para el Gráfico Horizontal
  const top8 = (pnsData || []).slice(0, 8);
  const chartLabels = top8.map(p => p.codigo);
  
  const chartData = {
    labels: chartLabels,
    datasets: [
      {
        label: 'Servicios Directos',
        data: top8.map(p => p.servicios_directos),
        backgroundColor: 'rgba(16, 185, 129, 0.75)',
        borderColor: '#10b981',
        borderWidth: 1,
        borderRadius: 4
      },
      {
        label: 'Servicios Vía Sistema',
        data: top8.map(p => p.servicios_via_sistema),
        backgroundColor: 'rgba(6, 182, 212, 0.75)',
        borderColor: '#06b6d4',
        borderWidth: 1,
        borderRadius: 4
      }
    ]
  };

  const chartOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        labels: { font: { size: 11 } }
      },
      tooltip: {
        callbacks: {
          afterTitle: (items) => {
            const idx = items[0].dataIndex;
            const p = top8[idx];
            return p.nombre;
          },
          afterBody: (items) => {
            const idx = items[0].dataIndex;
            const p = top8[idx];
            return `Ingreso Atribuido: ${formatMoney(p.ingreso_total)}`;
          }
        }
      }
    },
    scales: {
      x: {
        stacked: true,
        grid: { color: 'rgba(100, 116, 139, 0.12)' },
        ticks: { color: 'var(--text-secondary)' }
      },
      y: {
        stacked: true,
        grid: { display: false },
        ticks: { color: 'var(--text-secondary)' }
      }
    }
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="glass-card" style={{ marginBottom: '28px' }}>
      <div className="chart-header">
        <div>
          <div className="chart-title">
            <Award size={18} color="var(--cenam-emerald)" />
            <span>Trazabilidad a Patrones Nacionales (PN) y Reparto de Ingresos</span>
          </div>
          <div className="chart-subtitle">
            Distingue el camino Directo vs Vía Sistemas &bull; El ingreso se reparte equitativamente entre los patrones vinculados (sin doble conteo)
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 420px) 1fr', gap: '24px', marginBottom: '24px' }}>
        {/* Gráfico Top 8 */}
        <div style={{ background: 'var(--bg-tertiary)', padding: '16px', borderRadius: 'var(--radius-md)' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '12px', color: 'var(--text-secondary)' }}>
            Top 8 Patrones por Demanda (Directo vs Vía Sistemas)
          </div>
          <div style={{ height: '280px' }}>
            <Bar data={chartData} options={chartOptions} />
          </div>
        </div>

        {/* Resumen Metrológico */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '16px' }}>
          <div style={{ background: 'var(--bg-tertiary)', padding: '16px', borderRadius: 'var(--radius-md)', borderLeft: '4px solid var(--cenam-emerald)' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--cenam-emerald)', marginBottom: '4px' }}>
              Camino Directo (Servicio &rarr; PN)
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Patrones a los que el servicio se calibra o compara en forma directa (ej. termometría primaria, masa, tiempo).
              Si el servicio se asocia a <i>M</i> patrones directos, cada uno recibe exactamente <strong>1/M</strong> del ingreso.
            </p>
          </div>

          <div style={{ background: 'var(--bg-tertiary)', padding: '16px', borderRadius: 'var(--radius-md)', borderLeft: '4px solid var(--cenam-cyan)' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--cenam-cyan)', marginBottom: '4px' }}>
              Camino Vía Sistemas (Servicio &rarr; Sistema &rarr; PN)
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Patrones respaldados a través de sistemas de medición calibrados. El ingreso del servicio se distribuye proporcionalmente primero entre sus sistemas y luego entre los patrones que sustentan dichos sistemas.
            </p>
          </div>
        </div>
      </div>

      {/* Tabla Interactiva de PN */}
      <div className="table-toolbar">
        <div className="search-box">
          <Search size={16} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Buscar por código (ej. CNM-PNE-01), nombre o custodio..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Mostrando <strong>{filteredList.length}</strong> Patrones Nacionales con trazabilidad en el periodo
        </div>
      </div>

      <div className="custom-table-container">
        <table className="custom-table">
          <thead>
            <tr>
              <th onClick={() => handleSort('codigo')} style={{ cursor: 'pointer' }}>
                Código PN <ArrowUpDown size={12} />
              </th>
              <th onClick={() => handleSort('nombre')} style={{ cursor: 'pointer' }}>
                Nombre del Patrón Nacional <ArrowUpDown size={12} />
              </th>
              <th>Custodio</th>
              <th onClick={() => handleSort('servicios_directos')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                Serv. Directos <ArrowUpDown size={12} />
              </th>
              <th onClick={() => handleSort('servicios_via_sistema')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                Serv. Vía Sistema <ArrowUpDown size={12} />
              </th>
              <th onClick={() => handleSort('servicios_totales_unicos')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                Total Serv. Únicos <ArrowUpDown size={12} />
              </th>
              <th onClick={() => handleSort('ingreso_directo')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                Ingreso Directo <ArrowUpDown size={12} />
              </th>
              <th onClick={() => handleSort('ingreso_via_sistema')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                Ingreso Vía Sistema <ArrowUpDown size={12} />
              </th>
              <th onClick={() => handleSort('ingreso_total')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                Ingreso Total Atribuido <ArrowUpDown size={12} />
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredList.map((pn) => (
              <tr key={pn.id}>
                <td style={{ fontWeight: 600, color: 'var(--cenam-blue)', whiteSpace: 'nowrap' }}>
                  {pn.codigo}
                </td>
                <td style={{ maxWidth: '280px' }}>{pn.nombre}</td>
                <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {pn.custodio || 'CENAM'}
                </td>
                <td style={{ textAlign: 'center' }}>
                  <span className="badge badge-directo">{pn.servicios_directos}</span>
                </td>
                <td style={{ textAlign: 'center' }}>
                  <span className="badge badge-sistema">{pn.servicios_via_sistema}</span>
                </td>
                <td style={{ textAlign: 'center', fontWeight: 700 }}>
                  {formatNumber(pn.servicios_totales_unicos)}
                </td>
                <td style={{ textAlign: 'right', color: '#34d399', fontWeight: 500 }}>
                  {formatMoney(pn.ingreso_directo)}
                </td>
                <td style={{ textAlign: 'right', color: '#38bdf8', fontWeight: 500 }}>
                  {formatMoney(pn.ingreso_via_sistema)}
                </td>
                <td style={{ textAlign: 'right', fontWeight: 700, color: '#f8fafc' }}>
                  {formatMoney(pn.ingreso_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
