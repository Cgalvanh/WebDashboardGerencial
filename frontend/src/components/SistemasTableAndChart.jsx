import React, { useState } from 'react';
import { Layers, Search, ArrowUpDown } from 'lucide-react';

export default function SistemasTableAndChart({ sistemasData }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('ingreso_atribuido');
  const [sortAsc, setSortAsc] = useState(false);

  const formatMoney = (val) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const formatNumber = (val) => new Intl.NumberFormat('es-MX').format(val || 0);

  const filteredList = (sistemasData || []).filter(item => {
    const s = searchTerm.toLowerCase();
    return (
      item.nombre.toLowerCase().includes(s) ||
      (item.clave_sm && item.clave_sm.toLowerCase().includes(s)) ||
      (item.pns_codigos && item.pns_codigos.toLowerCase().includes(s))
    );
  }).sort((a, b) => {
    let valA = a[sortField];
    let valB = b[sortField];
    if (typeof valA === 'string') {
      return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
    }
    return sortAsc ? valA - valB : valB - valA;
  });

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
            <Layers size={18} color="var(--cenam-cyan)" />
            <span>Sistemas de Medida: Demanda e Ingresos Atribuidos (1/K)</span>
          </div>
          <div className="chart-subtitle">
            Si un servicio cuenta con múltiples sistemas, el ingreso se divide equitativamente entre ellos sin duplicar
          </div>
        </div>
      </div>

      <div className="table-toolbar">
        <div className="search-box">
          <Search size={16} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Buscar sistema por nombre, clave SM o patrón nacional vinculado..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Mostrando <strong>{filteredList.length}</strong> Sistemas de Medición activos
        </div>
      </div>

      <div className="custom-table-container">
        <table className="custom-table">
          <thead>
            <tr>
              <th onClick={() => handleSort('nombre')} style={{ cursor: 'pointer' }}>
                Sistema de Medida <ArrowUpDown size={12} />
              </th>
              <th>Clave SM / Dirección</th>
              <th>PN(s) Vinculados</th>
              <th onClick={() => handleSort('servicios_asociados')} style={{ cursor: 'pointer', textAlign: 'center' }}>
                Servicios Atendidos <ArrowUpDown size={12} />
              </th>
              <th onClick={() => handleSort('ingreso_atribuido')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                Ingreso Atribuido (1/K) <ArrowUpDown size={12} />
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredList.map((sis) => (
              <tr key={sis.id}>
                <td style={{ fontWeight: 600, color: 'var(--text-primary)', maxWidth: '350px' }}>
                  {sis.nombre}
                </td>
                <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  {sis.clave_sm || 'Sin clave SM'} {sis.direccion ? `(Dir. ${sis.direccion})` : ''}
                </td>
                <td style={{ fontSize: '0.8rem' }}>
                  {sis.pns_codigos ? (
                    <span className="badge badge-sistema">{sis.pns_codigos}</span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Sin PN asignado</span>
                  )}
                </td>
                <td style={{ textAlign: 'center', fontWeight: 600 }}>
                  <span className="badge badge-sistema">{formatNumber(sis.servicios_asociados)}</span>
                </td>
                <td style={{ textAlign: 'right', fontWeight: 700, color: '#38bdf8' }}>
                  {formatMoney(sis.ingreso_atribuido)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
