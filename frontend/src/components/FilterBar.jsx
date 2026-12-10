import React, { useState, useMemo } from 'react';
import { Filter, Calendar, AlertTriangle, CheckSquare, Square, X, Beaker, ChevronDown, ChevronUp, Search, Globe, Building2, Landmark, Tag } from 'lucide-react';

export default function FilterBar({
  options,
  selectedDivisions,
  onToggleDivision,
  onSelectAllDivisions,
  onClearDivisions,
  onToggleDivisionGroup,
  selectedLaboratories,
  onToggleLaboratory,
  onSelectAllLaboratories,
  selectedOrigen = 'Todos',
  onSelectOrigen,
  selectedSecundario = 'Todos',
  onSelectSecundario,
  fechaInicio,
  fechaFin,
  onChangeFechaInicio,
  onChangeFechaFin,
  onApplyPreset,
  activePreset,
  tieneTraslape
}) {
  const divisiones = options?.divisiones || [];
  const gruposDivisiones = options?.grupos_divisiones || [];
  const labsPorDivision = options?.laboratorios_por_division || {};
  const anos = options?.anos || [2020, 2021, 2022, 2023, 2024, 2025, 2026];

  const [labSearch, setLabSearch] = useState('');
  const [showAllLabs, setShowAllLabs] = useState(false);

  const meses = [
    { num: '01', nombre: 'Ene' },
    { num: '02', nombre: 'Feb' },
    { num: '03', nombre: 'Mar' },
    { num: '04', nombre: 'Abr' },
    { num: '05', nombre: 'May' },
    { num: '06', nombre: 'Jun' },
    { num: '07', nombre: 'Jul' },
    { num: '08', nombre: 'Ago' },
    { num: '09', nombre: 'Sep' },
    { num: '10', nombre: 'Oct' },
    { num: '11', nombre: 'Nov' },
    { num: '12', nombre: 'Dic' }
  ];

  const parsePeriodo = (str, defaultAno, defaultMes) => {
    if (!str) return { ano: defaultAno, mes: defaultMes };
    const parts = str.split('-');
    return { ano: parts[0] || defaultAno, mes: parts[1] || defaultMes };
  };

  const currentYear = new Date().getFullYear();
  const startParsed = parsePeriodo(fechaInicio, String(currentYear), '01');
  const endParsed = parsePeriodo(fechaFin, String(currentYear), '12');

  const handleStartChange = (part, val) => {
    const newAno = part === 'ano' ? val : startParsed.ano;
    const newMes = part === 'mes' ? val : startParsed.mes;
    onChangeFechaInicio(`${newAno}-${newMes}`);
  };

  const handleEndChange = (part, val) => {
    const newAno = part === 'ano' ? val : endParsed.ano;
    const newMes = part === 'mes' ? val : endParsed.mes;
    onChangeFechaFin(`${newAno}-${newMes}`);
  };

  const isAllDivisionsSelected = selectedDivisions.length === 0 || selectedDivisions.length === divisiones.length;

  // 1. Calcular laboratorios disponibles según las divisiones seleccionadas
  const availableLaboratories = useMemo(() => {
    const labSet = new Set();
    const activeDivs = isAllDivisionsSelected ? Object.keys(labsPorDivision) : selectedDivisions;

    activeDivs.forEach(div => {
      const labs = labsPorDivision[div] || [];
      labs.forEach(l => labSet.add(l));
    });

    return Array.from(labSet).sort();
  }, [isAllDivisionsSelected, selectedDivisions, labsPorDivision]);

  // Filtrar laboratorios por término de búsqueda
  const filteredAvailableLabs = useMemo(() => {
    if (!labSearch.trim()) return availableLaboratories;
    return availableLaboratories.filter(l => l.toLowerCase().includes(labSearch.toLowerCase()));
  }, [availableLaboratories, labSearch]);

  const isAllLabsSelected = selectedLaboratories.length === 0;

  return (
    <div className="filters-card">
      {/* ===================================================================
          SECCIÓN 1: DIVISIONES AGRUPADAS POR SERIE (400's, 500's, 600's, 700's, 800's)
          =================================================================== */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
        <div className="filter-section-title" style={{ marginBottom: 0 }}>
          <Filter size={16} color="var(--cenam-blue)" />
          <span>
            Filtrar por Dirección ({isAllDivisionsSelected ? 'Todas' : `${selectedDivisions.length} seleccionadas`})
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button 
            onClick={onSelectAllDivisions}
            className={`preset-btn ${isAllDivisionsSelected ? 'active' : ''}`}
            style={{ fontSize: '0.78rem', padding: '4px 12px' }}
          >
            {isAllDivisionsSelected ? '✓ Todas las Direcciones' : 'Seleccionar Todas'}
          </button>
          {!isAllDivisionsSelected && (
            <button 
              onClick={onClearDivisions}
              className="preset-btn"
              style={{ fontSize: '0.78rem', padding: '4px 12px', color: 'var(--cenam-rose)' }}
            >
              Limpiar Selección
            </button>
          )}
        </div>
      </div>

      {/* Grupos de Series */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '22px' }}>
        {gruposDivisiones.map(grupo => {
          const allInGroupSelected = grupo.divisiones.every(d => selectedDivisions.includes(d));
          const someInGroupSelected = grupo.divisiones.some(d => selectedDivisions.includes(d));

          return (
            <div 
              key={grupo.id}
              style={{
                background: 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 16px',
                border: '1px solid var(--border-color)'
              }}
            >
              {/* Encabezado del Grupo */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <button
                  onClick={() => onToggleDivisionGroup(grupo.divisiones)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                  title="Haz clic para seleccionar o deseleccionar todo este grupo de áreas"
                >
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-sm)',
                    background: someInGroupSelected ? 'var(--cenam-blue)' : 'rgba(255, 255, 255, 0.1)',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    fontWeight: 700
                  }}>
                    {grupo.id}
                  </span>
                  <span>{grupo.titulo}</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                    ({grupo.divisiones.length} direcciones)
                  </span>
                </button>

                <button
                  onClick={() => onToggleDivisionGroup(grupo.divisiones)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: allInGroupSelected ? 'var(--cenam-cyan)' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontSize: '0.74rem',
                    fontWeight: 500
                  }}
                >
                  {allInGroupSelected ? 'Deseleccionar Grupo' : 'Seleccionar Todo el Grupo'}
                </button>
              </div>

              {/* Chips de las Divisiones del Grupo */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {grupo.divisiones.map(div => {
                  const isSelected = selectedDivisions.includes(div);
                  return (
                    <button
                      key={div}
                      className={`division-chip ${isSelected ? 'active' : ''}`}
                      onClick={() => onToggleDivision(div)}
                      style={{ fontSize: '0.8rem', padding: '5px 12px' }}
                    >
                      {isSelected ? <CheckSquare size={12} /> : <Square size={12} />}
                      <span>{div}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* ===================================================================
          SECCIÓN 2: FILTRO DINÁMICO POR LABORATORIO (SOLO DE LAS DIVISIONES SELECCIONADAS)
          =================================================================== */}
      <div style={{
        background: 'rgba(6, 182, 212, 0.04)',
        border: '1px solid rgba(6, 182, 212, 0.2)',
        borderRadius: 'var(--radius-md)',
        padding: '14px 16px',
        marginBottom: '20px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <div className="filter-section-title" style={{ marginBottom: 0, color: 'var(--cenam-cyan)' }}>
            <Beaker size={16} color="var(--cenam-cyan)" />
            <span>
              Filtrar por Laboratorio ({isAllLabsSelected ? 'Todos' : `${selectedLaboratories.length} seleccionados`})
            </span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 400, textTransform: 'none' }}>
              &bull; {availableLaboratories.length} laboratorios disponibles para {isAllDivisionsSelected ? 'todas las direcciones' : `${selectedDivisions.length} dirección(es)`}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              onClick={onSelectAllLaboratories}
              className={`preset-btn ${isAllLabsSelected ? 'active' : ''}`}
              style={{ fontSize: '0.75rem', padding: '3px 10px' }}
            >
              {isAllLabsSelected ? '✓ Todos los Laboratorios' : 'Limpiar Selección'}
            </button>
          </div>
        </div>

        {/* Buscador de laboratorios si hay muchos */}
        {availableLaboratories.length > 8 && (
          <div style={{ marginBottom: '10px' }}>
            <div className="search-box" style={{ padding: '4px 10px', minWidth: 'unset', maxWidth: '360px' }}>
              <Search size={14} color="var(--text-muted)" />
              <input
                type="text"
                placeholder="Buscar laboratorio específico..."
                value={labSearch}
                onChange={e => setLabSearch(e.target.value)}
                style={{ fontSize: '0.78rem' }}
              />
              {labSearch && (
                <button onClick={() => setLabSearch('')} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Chips de Laboratorios */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button
            className={`division-chip ${isAllLabsSelected ? 'active' : ''}`}
            onClick={onSelectAllLaboratories}
            style={{ fontSize: '0.76rem', padding: '4px 10px' }}
          >
            {isAllLabsSelected ? <CheckSquare size={11} /> : <Square size={11} />}
            <span>Todos los Laboratorios</span>
          </button>

          {(showAllLabs ? filteredAvailableLabs : filteredAvailableLabs.slice(0, 20)).map(lab => {
            const isSelected = selectedLaboratories.includes(lab);
            return (
              <button
                key={lab}
                className={`division-chip ${isSelected ? 'active' : ''}`}
                onClick={() => onToggleLaboratory(lab)}
                style={{
                  fontSize: '0.76rem',
                  padding: '4px 10px',
                  borderColor: isSelected ? 'var(--cenam-cyan)' : 'var(--border-color)',
                  background: isSelected ? 'rgba(6, 182, 212, 0.25)' : 'var(--bg-tertiary)'
                }}
              >
                {isSelected ? <CheckSquare size={11} /> : <Square size={11} />}
                <span>{lab}</span>
              </button>
            );
          })}

          {filteredAvailableLabs.length > 20 && (
            <button
              onClick={() => setShowAllLabs(!showAllLabs)}
              style={{
                background: 'transparent',
                border: '1px dashed var(--border-color)',
                color: 'var(--cenam-cyan)',
                borderRadius: 'var(--radius-full)',
                padding: '4px 12px',
                fontSize: '0.75rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              {showAllLabs ? (
                <>Ver menos <ChevronUp size={12} /></>
              ) : (
                <>Ver {filteredAvailableLabs.length - 20} laboratorios más <ChevronDown size={12} /></>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ===================================================================
          SECCIÓN 3: ORIGEN DEL SERVICIO Y DESTINO DE CLIENTES (EXTERNO VS INTERNO / INDUSTRIA VS SECUNDARIO)
          =================================================================== */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '16px',
        background: 'var(--bg-tertiary)',
        padding: '14px 18px',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-color)',
        marginBottom: '22px'
      }}>
        {/* Subsección A: Origen del Servicio */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <Globe size={15} color="var(--cenam-blue)" />
            <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              Origen del Servicio (vServicios700v2):
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { id: 'Todos', label: 'Todos los Servicios', desc: 'Externos + Internos' },
              { id: 'Solo Externos', label: 'Solo Externos', desc: 'Ingresos Comerciales' },
              { id: 'Solo Internos', label: 'Solo Internos', desc: 'Costo Servicio Interno' }
            ].map(item => {
              const isActive = selectedOrigen === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectOrigen && onSelectOrigen(item.id)}
                  className={`preset-btn ${isActive ? 'active' : ''}`}
                  style={{
                    fontSize: '0.78rem',
                    padding: '6px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '2px',
                    borderColor: isActive ? 'var(--cenam-blue)' : 'var(--border-color)',
                    background: isActive ? 'rgba(30, 64, 175, 0.15)' : 'var(--bg-card)',
                    color: isActive ? 'var(--cenam-blue)' : 'var(--text-primary)'
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{item.label}</span>
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{item.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Subsección B: Destino del Cliente (Industria vs Laboratorio Secundario) */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Building2 size={15} color="var(--cenam-cyan)" />
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Destino del Cliente (Servicios Externos):
              </span>
            </div>
            {selectedOrigen === 'Solo Internos' && (
              <span style={{ fontSize: '0.7rem', color: 'var(--cenam-rose)', fontWeight: 500 }}>
                * No aplica para servicios internos
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', opacity: selectedOrigen === 'Solo Internos' ? 0.45 : 1 }}>
            {[
              { id: 'Todos', label: 'Industria + Secundario', desc: 'Todos los clientes' },
              { id: 'Solo Industria', label: 'Solo Industria', desc: 'Sector productivo' },
              { id: 'Solo Secundario', label: 'Solo Lab. Secundario', desc: 'Laboratorios acreditados' }
            ].map(item => {
              const isActive = selectedSecundario === item.id;
              const isDisabled = selectedOrigen === 'Solo Internos';
              return (
                <button
                  key={item.id}
                  disabled={isDisabled}
                  onClick={() => !isDisabled && onSelectSecundario && onSelectSecundario(item.id)}
                  className={`preset-btn ${isActive && !isDisabled ? 'active' : ''}`}
                  style={{
                    fontSize: '0.78rem',
                    padding: '6px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '2px',
                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                    borderColor: (isActive && !isDisabled) ? 'var(--cenam-cyan)' : 'var(--border-color)',
                    background: (isActive && !isDisabled) ? 'rgba(6, 182, 212, 0.15)' : 'var(--bg-card)',
                    color: (isActive && !isDisabled) ? 'var(--cenam-cyan)' : 'var(--text-primary)'
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{item.label}</span>
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{item.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ===================================================================
          SECCIÓN 4: FILTRO POR PERIODO Y TRASLAPE DE AÑO
          =================================================================== */}
      <div className="date-filter-row">
        <div className="filter-section-title" style={{ marginBottom: 0 }}>
          <Calendar size={16} color="var(--cenam-cyan)" />
          <span>Periodo:</span>
        </div>

        {/* Desde */}
        <div className="date-input-group">
          <label>Desde:</label>
          <select 
            className="date-select"
            value={startParsed.mes}
            onChange={e => handleStartChange('mes', e.target.value)}
          >
            {meses.map(m => (
              <option key={m.num} value={m.num}>{m.nombre}</option>
            ))}
          </select>
          <select 
            className="date-select"
            value={startParsed.ano}
            onChange={e => handleStartChange('ano', e.target.value)}
          >
            {anos.map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>

        {/* Hasta */}
        <div className="date-input-group">
          <label>Hasta:</label>
          <select 
            className="date-select"
            value={endParsed.mes}
            onChange={e => handleEndChange('mes', e.target.value)}
          >
            {meses.map(m => (
              <option key={m.num} value={m.num}>{m.nombre}</option>
            ))}
          </select>
          <select 
            className="date-select"
            value={endParsed.ano}
            onChange={e => handleEndChange('ano', e.target.value)}
          >
            {anos.map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>

        {/* Alerta de Traslape de Año */}
        {tieneTraslape && (
          <div className="overlap-alert-badge" title="El rango seleccionado abarca múltiples años. Se habilitará el desglose por año en las gráficas.">
            <AlertTriangle size={15} />
            <span>Traslape de Años detectado ({startParsed.ano} &rarr; {endParsed.ano}): Gráficas anuales activadas</span>
          </div>
        )}

        {/* Presets Rápidos */}
        <div className="preset-pills">
          <button 
            className={`preset-btn ${activePreset === String(currentYear) || activePreset === 'actual' ? 'active' : ''}`}
            onClick={() => onApplyPreset(String(currentYear))}
            title={`Filtrar únicamente el año en curso (${currentYear})`}
          >
            Año en curso ({currentYear})
          </button>
          <button 
            className={`preset-btn ${activePreset === '2025' ? 'active' : ''}`}
            onClick={() => onApplyPreset('2025')}
          >
            Año 2025
          </button>
          <button 
            className={`preset-btn ${activePreset === '2024' ? 'active' : ''}`}
            onClick={() => onApplyPreset('2024')}
          >
            Año 2024
          </button>
          <button 
            className={`preset-btn ${activePreset === 'traslape' ? 'active' : ''}`}
            onClick={() => onApplyPreset('traslape')}
            title="Prueba de traslape interanual: Jul 2024 a Jun 2025"
          >
            2024-2025 (Traslape)
          </button>
          <button 
            className={`preset-btn ${activePreset === 'todo' ? 'active' : ''}`}
            onClick={() => onApplyPreset('todo')}
          >
            Histórico (2020-2026)
          </button>
        </div>
      </div>
    </div>
  );
}
