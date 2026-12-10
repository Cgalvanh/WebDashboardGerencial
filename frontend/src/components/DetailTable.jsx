import React, { useState } from 'react';
import { Table, Search, ChevronLeft, ChevronRight, Download, Filter, Eye } from 'lucide-react';

export default function DetailTable({
  detalleData,
  page,
  onChangePage,
  searchTerm,
  onChangeSearch,
  categoriaFiltro,
  onChangeCategoria,
  caminoFiltro,
  onChangeCamino
}) {
  const [expandedRow, setExpandedRow] = useState(null);

  const formatMoney = (val) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const items = detalleData?.items || [];
  const totalRegistros = detalleData?.total_registros || 0;
  const totalPaginas = detalleData?.total_paginas || 1;

  // Exportar vista a CSV
  const handleExportCSV = () => {
    if (!items.length) return;
    const headers = [
      'Orden', 
      'Fecha_Entrega_Entregable', 
      'Fecha_Recepcion', 
      'CIS', 
      'Descripcion', 
      'Direccion', 
      'Tipo', 
      'Origen', 
      'Destino_Cliente', 
      'Ingreso_Comercial', 
      'Costo_Servicio_Interno', 
      'Sistemas', 
      'PN_Directos', 
      'PN_Via_Sistema'
    ];
    const rows = items.map(i => [
      i.id_orden,
      i.fecha_entregable || i.fecha,
      i.fecha_recepcion || '',
      `"${i.clave_servicio}"`,
      `"${(i.descripcion || '').replace(/"/g, '""')}"`,
      `"${i.nombre_division}"`,
      `"${i.tipo_servicio}"`,
      `"${i.origen || ''}"`,
      `"${i.secundario || ''}"`,
      i.ingreso,
      i.costo_interno,
      `"${(i.sistemas_detalle || []).join(', ')}"`,
      `"${(i.pns_directos_detalle || []).join(', ')}"`,
      `"${(i.pns_via_sis_detalle || []).join(', ')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `servicios_entregados_cenam_v2_p${page}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="glass-card" style={{ marginBottom: '40px' }}>
      <div className="chart-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div className="chart-title">
            <Table size={18} color="var(--cenam-blue)" />
            <span>Explorador de Servicios Ofrecidos y Transacciones</span>
          </div>
          <div className="chart-subtitle">
            Auditoría individual de servicios prestados, asignación de sistemas y reparto equitativo de cuotas
          </div>
        </div>

        <button
          onClick={handleExportCSV}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-tertiary)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-primary)',
            fontSize: '0.82rem',
            cursor: 'pointer',
            fontWeight: 500
          }}
        >
          <Download size={15} />
          <span>Exportar Página a CSV</span>
        </button>
      </div>

      {/* Barra de Filtros de la Tabla */}
      <div className="table-toolbar">
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', flex: 1, alignItems: 'center' }}>
          <div className="search-box" style={{ flex: '1 1 280px' }}>
            <Search size={16} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Buscar por orden, CIS (ej. 740-D017A-006-CC...), descripción..."
              value={searchTerm}
              onChange={(e) => onChangeSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Ejemplo:</span>
            <button
              type="button"
              onClick={() => onChangeSearch('740-D017A-006-CC')}
              style={{
                background: searchTerm === '740-D017A-006-CC' ? 'rgba(56, 189, 248, 0.25)' : 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
                padding: '3px 10px',
                fontSize: '0.74rem',
                color: 'var(--cenam-cyan)',
                cursor: 'pointer',
                fontFamily: 'JetBrains Mono, monospace',
                fontWeight: 600
              }}
              title="Filtrar directamente por CIS 740-D017A-006-CC"
            >
              🔍 740-D017A-006-CC
            </button>
            {searchTerm && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '0.74rem',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  textDecoration: 'underline'
                }}
              >
                Limpiar
              </button>
            )}
          </div>

          {/* Filtro por Categoría de Cobertura */}
          <select
            className="date-select"
            value={categoriaFiltro}
            onChange={(e) => onChangeCategoria(e.target.value)}
          >
            <option value="TODAS">Cobertura: Todas las categorías</option>
            <option value="AMBOS">SM + PN</option>
            <option value="SOLO_SISTEMA">Solo SM</option>
            <option value="SOLO_DIRECTO">Solo PN</option>
            <option value="SIN_RELACION">Sin Asignar</option>
          </select>
        </div>

        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Mostrando <strong>{items.length}</strong> de <strong>{new Intl.NumberFormat('es-MX').format(totalRegistros)}</strong> servicios
        </div>
      </div>

      {/* Tabla */}
      <div className="custom-table-container">
        <table className="custom-table">
          <thead>
            <tr>
              <th>Orden / Fecha Entrega</th>
              <th>Clave Servicio (CIS)</th>
              <th>Descripción y Dirección</th>
              <th>Origen / Destino</th>
              <th>Trazabilidad Metrológica</th>
              <th style={{ textAlign: 'right' }}>Monto / Ingreso</th>
              <th style={{ textAlign: 'center' }}>Detalle</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-secondary)' }}>
                  <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                    No se encontraron transacciones
                  </div>
                  <div style={{ fontSize: '0.85rem' }}>
                    No hay registros de servicios entregados que coincidan con los filtros o término de búsqueda.
                  </div>
                </td>
              </tr>
            ) : (
              items.map((item, itemIdx) => {
                const itemKey = item.id_orden ? `${item.id_orden}-${itemIdx}` : `item-${itemIdx}`;
                const isExpanded = expandedRow === item.id_orden;
                return (
                  <React.Fragment key={itemKey}>
                    <tr style={{ background: isExpanded ? 'var(--cenam-blue-light)' : undefined }}>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{item.id_orden}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }} title="Fecha oficial de entrega (Entregable)">
                        📅 {item.fecha_entregable || item.fecha}
                      </div>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '0.8rem', color: 'var(--cenam-blue)', fontWeight: 600 }}>
                        {item.clave_servicio}
                      </span>
                    </td>
                    <td style={{ maxWidth: '340px' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.descripcion}>
                        {item.descripcion}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        {item.nombre_division} &bull; {item.nombre_lab || item.laboratorio}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                        <div>
                          {item.es_interno ? (
                            <span className="badge badge-interno">Interno</span>
                          ) : (
                            <span className="badge badge-externo">Externo</span>
                          )}
                        </div>
                        {item.es_interno ? (
                          <span style={{ fontSize: '0.70rem', color: '#b45309', fontWeight: 500 }}>
                            CENAM Propio
                          </span>
                        ) : (
                          item.secundario === 'Industria' ? (
                            <span className="badge badge-industria">🏭 Industria</span>
                          ) : item.secundario === 'Secundario' ? (
                            <span className="badge badge-secundario">🏛️ Lab. Secundario</span>
                          ) : (
                            <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)' }}>Sin clasificar</span>
                          )
                        )}
                      </div>
                    </td>
                    <td>
                      <div>
                        {item.categoria_cobertura === 'AMBOS' && (
                          <span className="badge badge-ambos">SM + PN</span>
                        )}
                        {item.categoria_cobertura === 'SOLO_SISTEMA' && (
                          <span className="badge badge-sistema">Solo SM</span>
                        )}
                        {item.categoria_cobertura === 'SOLO_DIRECTO' && (
                          <span className="badge badge-directo">Solo PN</span>
                        )}
                        {item.categoria_cobertura === 'SIN_RELACION' && (
                          <span className="badge badge-huerfano">Sin Asignar</span>
                        )}
                      </div>
                      {item.sistemas_detalle?.length > 0 && (
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--cenam-cyan)',
                            marginTop: '3px',
                            fontWeight: 500,
                            maxWidth: '220px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                          title={item.sistemas_detalle.join(', ')}
                        >
                          🔗 {item.sistemas_detalle[0]}
                          {item.sistemas_detalle.length > 1 && ` (+${item.sistemas_detalle.length - 1})`}
                        </div>
                      )}
                      {item.pns_via_sis_detalle?.length > 0 && (
                        <div
                          style={{
                            fontSize: '0.70rem',
                            color: 'var(--text-muted)',
                            marginTop: '1px',
                            maxWidth: '220px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                          title={item.pns_via_sis_detalle.join(', ')}
                        >
                          ⚡ {item.pns_via_sis_detalle[0].split(':')[0]}
                        </div>
                      )}
                      {item.pns_directos_detalle?.length > 0 && (
                        <div
                          style={{
                            fontSize: '0.70rem',
                            color: '#34d399',
                            marginTop: '1px',
                            maxWidth: '220px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                          title={item.pns_directos_detalle.join(', ')}
                        >
                          🎯 {item.pns_directos_detalle[0].split(':')[0]}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>
                      {item.es_interno ? (
                        <div>
                          <span className="badge-costo-interno" style={{ marginBottom: '3px' }}>
                            Costo servicio interno
                          </span>
                          <div style={{ color: '#d97706', fontSize: '0.9rem' }}>
                            {formatMoney(item.costo_interno || item.monto_total)}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                            Ingreso comercial: $0
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div style={{ color: 'var(--cenam-emerald)', fontSize: '0.9rem' }}>
                            {formatMoney(item.ingreso)}
                          </div>
                          {item.id_mon === 2 && (
                            <div style={{ fontSize: '0.7rem', color: '#f59e0b', fontWeight: 500 }}>
                              ${item.subtotal_original?.toLocaleString()} USD (x18)
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        onClick={() => setExpandedRow(isExpanded ? null : item.id_orden)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: isExpanded ? 'var(--cenam-blue)' : 'var(--text-secondary)',
                          cursor: 'pointer',
                          padding: '4px'
                        }}
                        title="Ver reparto y vínculos"
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>

                  {/* Fila Expandida de Reparto y Clasificación */}
                  {isExpanded && (
                    <tr style={{ background: 'rgba(59, 130, 246, 0.04)' }}>
                      <td colSpan="7" style={{ padding: '16px 24px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', fontSize: '0.8rem' }}>
                          {/* Clasificación Económica y Origen */}
                          <div style={{ background: 'var(--bg-card)', padding: '12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontWeight: 600, color: item.es_interno ? '#d97706' : 'var(--cenam-blue)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span>Clasificación del Servicio:</span>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.78rem' }}>
                              <div>
                                <strong>Origen:</strong> {item.origen || (item.es_interno ? 'Interno' : 'Externo')}
                              </div>
                              <div>
                                <strong>Destino:</strong> {item.secundario || (item.es_interno ? 'Uso Interno CENAM' : 'Cliente Externo')}
                              </div>
                              <div style={{ marginTop: '4px', paddingTop: '6px', borderTop: '1px solid var(--border-color)' }}>
                                {item.es_interno ? (
                                  <div style={{ color: '#b45309' }}>
                                    <span className="badge-costo-interno">Costo servicio interno</span>
                                    <div style={{ marginTop: '4px' }}>
                                      Monto valorado: <strong>{formatMoney(item.costo_interno || item.monto_total)}</strong>
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                                      No computa como ingreso comercial facturable.
                                    </div>
                                  </div>
                                ) : (
                                  <div style={{ color: 'var(--cenam-emerald)' }}>
                                    Ingreso comercial: <strong>{formatMoney(item.ingreso)}</strong>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Sistemas asociados */}
                          <div style={{ background: 'var(--bg-card)', padding: '12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontWeight: 600, color: 'var(--cenam-cyan)', marginBottom: '6px' }}>
                              Sistemas de Medición ({item.num_sistemas}):
                            </div>
                            {item.sistemas_detalle?.length > 0 ? (
                              <ul style={{ paddingLeft: '16px' }}>
                                {item.sistemas_detalle.map((s, idx) => (
                                  <li key={idx}>{s}</li>
                                ))}
                              </ul>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>Ninguno vinculado</span>
                            )}
                            {item.num_sistemas > 0 && (
                              <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-color)', color: '#38bdf8' }}>
                                Cuota por sistema (1/{item.num_sistemas}): <strong>{formatMoney(item.cuota_por_sistema)}</strong>
                              </div>
                            )}
                          </div>

                          {/* PN Directos */}
                          <div style={{ background: 'var(--bg-card)', padding: '12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontWeight: 600, color: 'var(--cenam-emerald)', marginBottom: '6px' }}>
                              Patrones Nacionales Directos ({item.num_pn_directos}):
                            </div>
                            {item.pns_directos_detalle?.length > 0 ? (
                              <ul style={{ paddingLeft: '16px' }}>
                                {item.pns_directos_detalle.map((p, idx) => (
                                  <li key={idx}>{p}</li>
                                ))}
                              </ul>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>Ninguno directo</span>
                            )}
                            {item.num_pn_directos > 0 && (
                              <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-color)', color: '#34d399' }}>
                                Cuota por PN directo (1/{item.num_pn_directos}): <strong>{formatMoney(item.cuota_por_pn_directo)}</strong>
                              </div>
                            )}
                          </div>

                          {/* PN Vía Sistemas */}
                          <div style={{ background: 'var(--bg-card)', padding: '12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontWeight: 600, color: '#a5b4fc', marginBottom: '6px' }}>
                              Patrones Nacionales Vía Sistemas:
                            </div>
                            {item.pns_via_sis_detalle?.length > 0 ? (
                              <ul style={{ paddingLeft: '16px' }}>
                                {item.pns_via_sis_detalle.map((p, idx) => (
                                  <li key={idx}>{p}</li>
                                ))}
                              </ul>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>Ninguno vía sistema</span>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            }))}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', padding: '0 4px' }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Página <strong>{page}</strong> de <strong>{totalPaginas}</strong>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => onChangePage(Math.max(1, page - 1))}
            disabled={page <= 1}
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              cursor: page <= 1 ? 'not-allowed' : 'pointer',
              opacity: page <= 1 ? 0.5 : 1,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.82rem'
            }}
          >
            <ChevronLeft size={16} /> Anterior
          </button>

          <button
            onClick={() => onChangePage(Math.min(totalPaginas, page + 1))}
            disabled={page >= totalPaginas}
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              cursor: page >= totalPaginas ? 'not-allowed' : 'pointer',
              opacity: page >= totalPaginas ? 0.5 : 1,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.82rem'
            }}
          >
            Siguiente <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
