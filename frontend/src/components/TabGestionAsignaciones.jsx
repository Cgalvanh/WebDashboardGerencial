import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Search, Filter, CheckCircle2, AlertTriangle, AlertCircle, XCircle, 
  Layers, Database, Sparkles, ChevronLeft, ChevronRight, Download, 
  ExternalLink, Edit3, ShieldAlert, Cpu, Award, RefreshCw, X, Check,
  PlusCircle, RotateCcw
} from 'lucide-react';

export default function TabGestionAsignaciones({ apiBase, selectedGlobalDivisions, selectedGlobalLaboratories }) {
  // Catálogos y Opciones
  const [opciones, setOpciones] = useState(null);
  const [loadingOpciones, setLoadingOpciones] = useState(true);

  // Filtros Locales de la Sección
  const [divisionFiltro, setDivisionFiltro] = useState(
    selectedGlobalDivisions && selectedGlobalDivisions.length === 1 ? selectedGlobalDivisions[0] : 'TODAS'
  );
  const [labFiltro, setLabFiltro] = useState(
    selectedGlobalLaboratories && selectedGlobalLaboratories.length === 1 ? selectedGlobalLaboratories[0] : 'TODOS'
  );
  const [sistemaFiltro, setSistemaFiltro] = useState('TODOS');
  const [patronFiltro, setPatronFiltro] = useState('TODOS');
  const [estadoFiltro, setEstadoFiltro] = useState('TODOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState('demanda');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Datos del Catálogo y KPIs
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Modal / Drawer de Detalle y Asignación
  const [selectedServicio, setSelectedServicio] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mostrarTodosSistemas, setMostrarTodosSistemas] = useState(false);
  const [mostrarTodosPN, setMostrarTodosPN] = useState(false);

  // Helper para verificar coincidencia por código de Dirección, Nombre o Serie (ej. 740, Dimensional, 700's, etc.)
  const matchesDireccion = (itemDir, targetDir) => {
    if (!itemDir || !targetDir || targetDir === 'TODAS' || targetDir === 'TODOS') return true;
    const d = String(itemDir).trim().toLowerCase();
    let t = String(targetDir).trim().toLowerCase();
    
    // Si targetDir es un nombre de dirección (ej. "Dimensional") o código, buscar mapeo en opciones
    if (opciones?.divisiones) {
      const match = opciones.divisiones.find(
        x => String(x.id).toLowerCase() === t || 
             String(x.codigo).toLowerCase() === t || 
             String(x.nombre).toLowerCase() === t
      );
      if (match) {
        t = String(match.codigo || match.id).toLowerCase();
      }
    }

    if (d === t) return true;
    // Si targetDir o itemDir es cabecera de serie (ej. 700, 400, 500, 600, 800)
    if (d.length >= 3 && t.length >= 3 && d[0] === t[0]) {
      if (t.endsWith('00') || t.startsWith(d[0] + '00')) return true;
    }
    return false;
  };

  // Sistemas filtrados por dirección del servicio o todos según toggle
  const sistemasDisponibles = useMemo(() => {
    const list = opciones?.sistemas_maestros || [];
    if (mostrarTodosSistemas || !selectedServicio?.division) {
      return list;
    }
    return list.filter(s => matchesDireccion(s.direccion, selectedServicio.division));
  }, [opciones?.sistemas_maestros, mostrarTodosSistemas, selectedServicio, opciones?.divisiones]);

  // Patrones filtrados por dirección del servicio o todos según toggle
  const patronesDisponibles = useMemo(() => {
    const list = opciones?.patrones_maestros || [];
    if (mostrarTodosPN || !selectedServicio?.division) {
      return list;
    }
    return list.filter(p => matchesDireccion(p.direccion, selectedServicio.division));
  }, [opciones?.patrones_maestros, mostrarTodosPN, selectedServicio, opciones?.divisiones]);

  // Sincronizar automáticamente con las selecciones de dirección/laboratorio activas en el dashboard
  useEffect(() => {
    if (selectedGlobalDivisions && selectedGlobalDivisions.length > 0) {
      const sel = selectedGlobalDivisions[0];
      const match = (opciones?.divisiones || []).find(
        x => String(x.nombre).toLowerCase() === String(sel).toLowerCase() || 
             String(x.id).toLowerCase() === String(sel).toLowerCase() ||
             String(x.codigo).toLowerCase() === String(sel).toLowerCase()
      );
      setDivisionFiltro(match ? match.id : sel);
    } else {
      setDivisionFiltro('TODAS');
    }
  }, [selectedGlobalDivisions, opciones?.divisiones]);

  useEffect(() => {
    if (selectedGlobalLaboratories && selectedGlobalLaboratories.length > 0) {
      setLabFiltro(selectedGlobalLaboratories[0]);
    } else {
      setLabFiltro('TODOS');
    }
  }, [selectedGlobalLaboratories]);

  // Debounce para la búsqueda
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Cargar Catálogos Maestros de Opciones
  useEffect(() => {
    const fetchOpciones = async () => {
      setLoadingOpciones(true);
      try {
        const res = await fetch(`${apiBase}/catalogo-asignaciones/opciones`);
        if (res.ok) {
          const optData = await res.json();
          setOpciones(optData);
        }
      } catch (err) {
        console.error('Error cargando opciones de catálogo:', err);
      } finally {
        setLoadingOpciones(false);
      }
    };
    fetchOpciones();
  }, [apiBase]);

  // Cargar Datos del Catálogo
  const fetchCatalogoData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (divisionFiltro && divisionFiltro !== 'TODAS') {
        params.append('division', divisionFiltro);
      }
      if (labFiltro && labFiltro !== 'TODOS') {
        params.append('laboratorio', labFiltro);
      }
      if (sistemaFiltro && sistemaFiltro !== 'TODOS') {
        params.append('sistema', sistemaFiltro);
      }
      if (patronFiltro && patronFiltro !== 'TODOS') {
        params.append('patron', patronFiltro);
      }
      if (estadoFiltro && estadoFiltro !== 'TODOS') {
        params.append('estado', estadoFiltro);
      }
      if (debouncedSearch) {
        params.append('search', debouncedSearch);
      }
      params.append('page', page);
      params.append('page_size', pageSize);
      params.append('sort_by', sortBy);
      params.append('sort_dir', sortDir);

      const res = await fetch(`${apiBase}/catalogo-asignaciones?${params.toString()}`);
      if (res.ok) {
        const resData = await res.json();
        setData(resData);
      } else {
        setError('Error al consultar el catálogo de asignaciones.');
      }
    } catch (err) {
      console.error('Error cargando catálogo:', err);
      setError('No se pudo conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  }, [apiBase, divisionFiltro, labFiltro, sistemaFiltro, patronFiltro, estadoFiltro, debouncedSearch, page, pageSize, sortBy, sortDir]);

  useEffect(() => {
    fetchCatalogoData();
  }, [fetchCatalogoData]);

  // 1. Laboratorios filtrados por Dirección seleccionada
  const availableLabs = useMemo(() => {
    if (!opciones?.laboratorios_por_division) return [];
    if (divisionFiltro === 'TODAS') {
      const all = new Set();
      Object.values(opciones.laboratorios_por_division).forEach(arr => arr.forEach(l => all.add(l)));
      return Array.from(all).sort();
    }
    return opciones.laboratorios_por_division[divisionFiltro] || [];
  }, [opciones, divisionFiltro]);

  // 2. Sistemas filtrados jerárquicamente por Dirección seleccionada
  const availableSistemas = useMemo(() => {
    const list = opciones?.sistemas_maestros || [];
    if (!divisionFiltro || divisionFiltro === 'TODAS') {
      return list;
    }
    return list.filter(s => matchesDireccion(s.direccion, divisionFiltro));
  }, [opciones?.sistemas_maestros, divisionFiltro, opciones?.divisiones]);

  // 3. Patrones filtrados jerárquicamente por Dirección y Sistema de Medición
  const availablePatrones = useMemo(() => {
    let list = opciones?.patrones_maestros || [];

    // Nivel 1 de jerarquía: Filtrar por Dirección si hay una seleccionada
    if (divisionFiltro && divisionFiltro !== 'TODAS') {
      list = list.filter(p => matchesDireccion(p.direccion, divisionFiltro));
    }

    // Nivel 2 de jerarquía: Si se seleccionó un Sistema de Medición específico,
    // mostrar únicamente los Patrones Nacionales vinculados a ese Sistema
    if (sistemaFiltro && sistemaFiltro !== 'TODOS') {
      const selectedSisObj = (opciones?.sistemas_maestros || []).find(s => String(s.id) === String(sistemaFiltro));
      if (selectedSisObj && Array.isArray(selectedSisObj.pns)) {
        const pnsDelSistema = new Set(selectedSisObj.pns.map(k => String(k).trim().toLowerCase()));
        list = list.filter(p => pnsDelSistema.has(String(p.clave).trim().toLowerCase()));
      } else {
        list = [];
      }
    }

    return list;
  }, [opciones?.patrones_maestros, opciones?.sistemas_maestros, divisionFiltro, sistemaFiltro, opciones?.divisiones]);

  // Manejo jerárquico al cambiar Dirección: auto-resetea filtros inferiores que ya no pertenezcan a la nueva dirección
  const handleDivisionChange = (newDiv) => {
    setDivisionFiltro(newDiv);
    setPage(1);

    // Resetear Laboratorio si ya no pertenece a la nueva dirección
    if (newDiv !== 'TODAS' && opciones?.laboratorios_por_division) {
      const validLabs = opciones.laboratorios_por_division[newDiv] || [];
      if (labFiltro !== 'TODOS' && !validLabs.includes(labFiltro)) {
        setLabFiltro('TODOS');
      }
    }

    // Resetear Sistema si ya no pertenece a la nueva dirección
    if (newDiv !== 'TODAS' && opciones?.sistemas_maestros) {
      const validSistemas = opciones.sistemas_maestros.filter(s => matchesDireccion(s.direccion, newDiv));
      const isCurrentSisValid = validSistemas.some(s => String(s.id) === String(sistemaFiltro));
      if (sistemaFiltro !== 'TODOS' && !isCurrentSisValid) {
        setSistemaFiltro('TODOS');
      }
    }

    // Resetear Patrón si ya no pertenece a la nueva dirección
    if (newDiv !== 'TODAS' && opciones?.patrones_maestros) {
      const validPatrones = opciones.patrones_maestros.filter(p => matchesDireccion(p.direccion, newDiv));
      const isCurrentPatronValid = validPatrones.some(p => String(p.clave) === String(patronFiltro));
      if (patronFiltro !== 'TODOS' && !isCurrentPatronValid) {
        setPatronFiltro('TODOS');
      }
    }
  };

  // Manejo jerárquico al cambiar Sistema de Medición: si el patrón actual no pertenece a este sistema, resetear a TODOS
  const handleSistemaChange = (newSisId) => {
    setSistemaFiltro(newSisId);
    setPage(1);

    if (newSisId !== 'TODOS' && patronFiltro !== 'TODOS') {
      const sisObj = (opciones?.sistemas_maestros || []).find(s => String(s.id) === String(newSisId));
      if (sisObj && Array.isArray(sisObj.pns)) {
        const pnsKeys = sisObj.pns.map(k => String(k).trim().toLowerCase());
        if (!pnsKeys.includes(String(patronFiltro).trim().toLowerCase())) {
          setPatronFiltro('TODOS');
        }
      }
    }
  };

  // Abrir Modal de Asignación
  const handleOpenAssignModal = (servicio) => {
    setSelectedServicio(servicio);
    setMostrarTodosSistemas(false);
    setMostrarTodosPN(false);
    setIsModalOpen(true);
  };

  // Exportar vista actual a CSV
  const handleExportCSV = () => {
    if (!data?.servicios || data.servicios.length === 0) return;
    
    const headers = ['CIS', 'Descripción', 'Tipo', 'Dirección', 'Laboratorio', 'Estado Asignación', 'Sistemas', 'Patrones', 'Demanda Histórica', 'Ingresos MXN'];
    const rows = data.servicios.map(s => [
      `"${s.cis}"`,
      `"${(s.descripcion || '').replace(/"/g, '""')}"`,
      `"${s.tipo_servicio}"`,
      `"${s.division}"`,
      `"${s.laboratorio}"`,
      `"${s.estado_calidad}"`,
      `"${s.sistemas.map(x => x.clave || x.descripcion).join('; ')}"`,
      `"${[...s.patrones_directos.map(x => x.codigo), ...s.patrones_via_sistema.map(x => x.codigo)].join('; ')}"`,
      s.total_entregados_historico || 0,
      s.ingresos_historico || 0
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `auditoria_asignaciones_cenam_${divisionFiltro}_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const kpis = data?.kpis || {};

  return (
    <div className="tab-gestion-asignaciones">
      {/* Header Institucional de la Sección */}
      <div className="gestion-header-card">
        <div className="gestion-header-title-box">
          <div className="gestion-badge-header">
            <ShieldAlert size={14} />
            <span>MÓDULO DE GOBIERNO & AUDITORÍA DE SERVICIOS</span>
          </div>
          <h2>Verificación y Gestión de Asignaciones Técnicas</h2>
          <p>
            Herramienta ejecutiva para Directores de Área / Dirección y Responsables Técnicos. Verifique la vinculación de sus servicios a 
            <strong> Sistemas de Medición</strong> y <strong>Patrones Nacionales</strong>, diagnostique servicios sin asignar y prepare asignaciones controladas.
          </p>
        </div>

        <div className="gestion-header-actions">
          <button 
            className="btn-export-csv"
            onClick={handleExportCSV}
            title="Exportar registros filtrados a formato CSV / Excel"
            disabled={!data?.servicios?.length}
          >
            <Download size={16} />
            <span>Exportar Auditoría CSV</span>
          </button>
          <button 
            className="btn-refresh-catalog"
            onClick={fetchCatalogoData}
            title="Actualizar catálogo en caliente"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            <span>Recargar</span>
          </button>
        </div>
      </div>

      {/* 1. Tarjetas de Diagnóstico Rápido e Interactivas (KPIs de Calidad de Catálogo) */}
      <div className="kpis-diagnostico-grid">
        {/* Tarjeta 1: Total Catálogo */}
        <div 
          className={`kpi-diag-card clickable ${estadoFiltro === 'TODOS' ? 'active-kpi-filter' : ''}`}
          onClick={() => { setEstadoFiltro('TODOS'); setPage(1); }}
          title="Clic para ver todos los servicios del catálogo"
        >
          <div className="kpi-diag-icon" style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1' }}>
            <Database size={20} />
          </div>
          <div className="kpi-diag-content">
            <div className="kpi-diag-label">1. Total Catálogo Filtrado</div>
            <div className="kpi-diag-val">{Number(kpis.total_servicios || 0).toLocaleString()}</div>
            <div className="kpi-diag-sub">
              {kpis.servicios_con_demanda || 0} con demanda histórica
            </div>
            <div className="kpi-card-action-btn">
              <span>{estadoFiltro === 'TODOS' ? '✓ Viendo Todos' : 'Ver Todo el Catálogo'}</span>
            </div>
          </div>
        </div>

        {/* Tarjeta 2: SM + PN */}
        <div 
          className={`kpi-diag-card clickable ${estadoFiltro === 'COMPLETO' ? 'active-kpi-filter' : ''}`}
          onClick={() => { setEstadoFiltro(estadoFiltro === 'COMPLETO' ? 'TODOS' : 'COMPLETO'); setPage(1); }}
          title="Clic para filtrar servicios con Sistema de Medición y Patrón Nacional (SM + PN)"
        >
          <div className="kpi-diag-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
            <CheckCircle2 size={20} />
          </div>
          <div className="kpi-diag-content">
            <div className="kpi-diag-label">2. SM + PN</div>
            <div className="kpi-diag-val" style={{ color: '#10b981' }}>
              {Number(kpis.sm_pn || kpis.completos || 0).toLocaleString()}
              <span className="kpi-diag-pct">({kpis.pct_sm_pn || kpis.pct_completos || 0}%)</span>
            </div>
            <div className="kpi-diag-sub">Sistema de Medición + Patrón Nacional</div>
            <div className="kpi-card-action-btn btn-action-green">
              <span>{estadoFiltro === 'COMPLETO' ? '✓ Filtro Activo' : 'Filtrar SM + PN 🟢'}</span>
            </div>
          </div>
        </div>

        {/* Tarjeta 3: SM o PN */}
        <div 
          className={`kpi-diag-card clickable ${(estadoFiltro === 'SOLO_SISTEMA' || estadoFiltro === 'SOLO_PATRON') ? 'active-kpi-filter' : ''}`}
          onClick={() => { setEstadoFiltro(estadoFiltro === 'SOLO_SISTEMA' ? 'TODOS' : 'SOLO_SISTEMA'); setPage(1); }}
          title="Clic para filtrar servicios con asignación a Sistema o a Patrón Nacional (SM o PN)"
        >
          <div className="kpi-diag-icon" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b' }}>
            <AlertTriangle size={20} />
          </div>
          <div className="kpi-diag-content">
            <div className="kpi-diag-label">3. SM o PN</div>
            <div className="kpi-diag-val" style={{ color: '#f59e0b' }}>
              {Number((kpis.solo_sm || kpis.solo_sistema || 0) + (kpis.solo_pn || kpis.solo_patron || 0)).toLocaleString()}
            </div>
            <div className="kpi-diag-sub">
              {kpis.solo_sm || kpis.solo_sistema || 0} solo SM &bull; {kpis.solo_pn || kpis.solo_patron || 0} solo PN
            </div>
            <div className="kpi-card-action-btn btn-action-amber">
              <span>{estadoFiltro === 'SOLO_SISTEMA' ? '✓ Filtro Activo' : 'Filtrar SM o PN 🟡'}</span>
            </div>
          </div>
        </div>

        {/* Tarjeta 4: Sin Asignar (ACCIÓN DIRECTA MUY VISIBLE) */}
        <div 
          className={`kpi-diag-card clickable alert-card ${estadoFiltro === 'HUERFANO' ? 'active-kpi-filter alert-active' : ''}`}
          onClick={() => { setEstadoFiltro(estadoFiltro === 'HUERFANO' ? 'TODOS' : 'HUERFANO'); setPage(1); }}
          title="Clic para auditar los servicios sin asignar"
        >
          <div className="kpi-diag-icon" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
            <XCircle size={20} />
          </div>
          <div className="kpi-diag-content">
            <div className="kpi-diag-label">4. Sin Asignar</div>
            <div className="kpi-diag-val" style={{ color: '#ef4444' }}>
              {Number(kpis.sin_asignar || kpis.huerfanos || 0).toLocaleString()}
              <span className="kpi-diag-pct">({kpis.pct_sin_asignar || kpis.pct_huerfanos || 0}%)</span>
            </div>
            <div className="kpi-diag-sub">Requieren asignación técnica</div>
            <div className="kpi-card-action-btn btn-action-red">
              <span>{estadoFiltro === 'HUERFANO' ? '✓ Viendo Sin Asignar' : `⚡ Auditar Sin Asignar 🔴`}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Barra de Filtros Inteligente */}
      <div className="gestion-filters-panel">
        <div className="filters-row-primary">
          {/* Buscador Universal */}
          <div className="search-universal-box">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder="Buscar por CIS, nombre de servicio, clave de sistema, descripción o PN..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-universal-input"
            />
            {searchTerm && (
              <button className="clear-search-btn" onClick={() => setSearchTerm('')}>
                <X size={14} />
              </button>
            )}
          </div>

          {/* Selector de Dirección */}
          <div className="filter-select-group">
            <label>Dirección:</label>
            <select
              value={divisionFiltro}
              onChange={(e) => handleDivisionChange(e.target.value)}
              className="gestion-select"
            >
              <option value="TODAS">Todas las Direcciones</option>
              {opciones?.divisiones?.map(d => (
                <option key={d.id} value={d.id}>
                  {d.codigo} - {d.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Selector de Laboratorio */}
          <div className="filter-select-group">
            <label>Laboratorio:</label>
            <select
              value={labFiltro}
              onChange={(e) => { setLabFiltro(e.target.value); setPage(1); }}
              className="gestion-select"
            >
              <option value="TODOS">
                {divisionFiltro !== 'TODAS'
                  ? `Todos los Laboratorios de esta Dirección (${availableLabs.length})`
                  : `Todos los Laboratorios (${availableLabs.length})`}
              </option>
              {availableLabs.map(l => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Fila Secundaria de Filtros Técnicos */}
        <div className="filters-row-secondary">
          {/* Selector de Sistema de Medición */}
          <div className="filter-select-group flex-2">
            <label>Sistema de Referencia:</label>
            <select
              value={sistemaFiltro}
              onChange={(e) => handleSistemaChange(e.target.value)}
              className="gestion-select"
            >
              <option value="TODOS">
                {divisionFiltro !== 'TODAS' 
                  ? `Todos los Sistemas de esta Dirección (${availableSistemas.length})` 
                  : `Todos los Sistemas (${availableSistemas.length})`}
              </option>
              {availableSistemas.map(s => (
                <option key={s.id} value={s.id}>
                  {s.clave ? `[${s.clave}] ` : ''}{s.descripcion}
                </option>
              ))}
            </select>
          </div>

          {/* Selector de Patrón Nacional */}
          <div className="filter-select-group flex-2">
            <label>Patrón Nacional (PN):</label>
            <select
              value={patronFiltro}
              onChange={(e) => { setPatronFiltro(e.target.value); setPage(1); }}
              className="gestion-select"
            >
              <option value="TODOS">
                {sistemaFiltro !== 'TODOS'
                  ? `Todos los Patrones del Sistema (${availablePatrones.length})`
                  : divisionFiltro !== 'TODAS'
                    ? `Todos los Patrones de esta Dirección (${availablePatrones.length})`
                    : `Todos los Patrones Nacionales (${availablePatrones.length})`}
              </option>
              {availablePatrones.map(p => (
                <option key={p.id} value={p.clave}>
                  {p.clave} - {p.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Ordenamiento */}
          <div className="filter-select-group">
            <label>Ordenar por:</label>
            <select
              value={sortBy}
              onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
              className="gestion-select"
            >
              <option value="demanda">Mayor Demanda (Entregas)</option>
              <option value="ingreso">Mayor Ingreso ($ MXN)</option>
              <option value="cis">CIS (A-Z)</option>
              <option value="division">Dirección / Laboratorio</option>
              <option value="estado">Estado de Asignación</option>
            </select>
          </div>
        </div>

        {/* Píldoras de Estado de Asignación y Botón Limpiar */}
        <div className="estado-pills-bar">
          <div className="pills-left-group">
            <span className="pills-label">Filtrar por Estado:</span>
            {[
              { id: 'TODOS', label: 'Todos', count: kpis.total_servicios },
              { id: 'HUERFANO', label: '🔴 Sin Asignar', count: kpis.sin_asignar ?? kpis.huerfanos },
              { id: 'SOLO_SISTEMA', label: '🟢 Solo SM', count: kpis.solo_sm ?? kpis.solo_sistema },
              { id: 'SOLO_PATRON', label: '🟢 Solo PN', count: kpis.solo_pn ?? kpis.solo_patron },
              { id: 'COMPLETO', label: '🟢 SM + PN', count: kpis.sm_pn ?? kpis.completos }
            ].map(p => (
              <button
                key={p.id}
                className={`estado-pill-btn ${estadoFiltro === p.id ? 'active' : ''}`}
                onClick={() => { setEstadoFiltro(p.id); setPage(1); }}
              >
                <span>{p.label}</span>
                {p.count !== undefined && <span className="pill-count">{p.count}</span>}
              </button>
            ))}
          </div>

          {/* Botón Limpiar Filtros si hay alguno activo */}
          {(divisionFiltro !== 'TODAS' || labFiltro !== 'TODOS' || sistemaFiltro !== 'TODOS' || patronFiltro !== 'TODOS' || estadoFiltro !== 'TODOS' || searchTerm) && (
            <button
              className="btn-clear-all-filters"
              onClick={() => {
                setDivisionFiltro('TODAS');
                setLabFiltro('TODOS');
                setSistemaFiltro('TODOS');
                setPatronFiltro('TODOS');
                setEstadoFiltro('TODOS');
                setSearchTerm('');
                setPage(1);
              }}
              title="Restablecer todos los filtros a sus valores por defecto"
            >
              <RotateCcw size={14} />
              <span>Limpiar Filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Tabla de Auditoría y Verificación de Asignaciones */}
      <div className="gestion-table-container">
        {loading ? (
          <div className="table-loading-box">
            <RefreshCw size={24} className="animate-spin" />
            <span>Consultando catálogo de servicios en vivo...</span>
          </div>
        ) : error ? (
          <div className="table-error-box">{error}</div>
        ) : !data?.servicios?.length ? (
          <div className="table-empty-box">
            <AlertCircle size={32} />
            <p>No se encontraron servicios que coincidan con los filtros aplicados.</p>
            <button
              className="btn-clear-all-filters"
              style={{ marginTop: '12px' }}
              onClick={() => {
                setDivisionFiltro('TODAS');
                setLabFiltro('TODOS');
                setSistemaFiltro('TODOS');
                setPatronFiltro('TODOS');
                setEstadoFiltro('TODOS');
                setSearchTerm('');
                setPage(1);
              }}
            >
              <RotateCcw size={14} />
              <span>Restablecer Filtros</span>
            </button>
          </div>
        ) : (
          <>
            <table className="gestion-data-table">
              <thead>
                <tr>
                  <th style={{ width: '180px' }}>CIS & Código</th>
                  <th>Descripción del Servicio Metrológico</th>
                  <th style={{ width: '140px' }}>Área / Lab</th>
                  <th>Sistema(s) de Referencia</th>
                  <th>Patrón(es) Nacional(es)</th>
                  <th style={{ width: '110px', textAlign: 'center' }}>Demanda</th>
                  <th style={{ width: '130px', textAlign: 'center' }}>Estado</th>
                  <th style={{ width: '130px', textAlign: 'center' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {data.servicios.map((s, idx) => (
                  <tr key={`${s.id_cserv || s.cis}-${idx}`} className={`row-status-${s.estado_calidad.toLowerCase()}`}>
                    {/* CIS & Tipo */}
                    <td>
                      <div className="cell-cis-box">
                        <span className="cis-code font-mono">{s.cis}</span>
                        <span className="cis-badge-type">{s.tipo_servicio}</span>
                      </div>
                    </td>

                    {/* Descripción */}
                    <td>
                      <div className="cell-desc-box">
                        <div className="desc-text" title={s.descripcion}>{s.descripcion}</div>
                        {s.ingresos_historico > 0 && (
                          <div className="desc-sub-ingreso">
                            Ingresos acumulados: ${Number(s.ingresos_historico).toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Área / Lab */}
                    <td>
                      <div className="cell-area-box">
                        <span className="div-name" title={s.nombre_division}>Dir. {s.division}</span>
                        <span className="lab-badge">{s.laboratorio}</span>
                      </div>
                    </td>

                    {/* Sistemas Asignados */}
                    <td>
                      <div className="cell-sistemas-box">
                        {s.sistemas && s.sistemas.length > 0 ? (
                          s.sistemas.map((sis, i) => (
                            <div key={i} className="badge-sistema-item" title={sis.descripcion}>
                              <Cpu size={12} />
                              <span>{sis.clave ? `[${sis.clave}] ` : ''}{sis.descripcion}</span>
                            </div>
                          ))
                        ) : (
                          <span className="badge-sin-sistema">⚠️ Sin Sistema Asignado</span>
                        )}
                      </div>
                    </td>

                    {/* Patrones Asignados */}
                    <td>
                      <div className="cell-patrones-box">
                        {s.patrones_directos?.length > 0 || s.patrones_via_sistema?.length > 0 ? (
                          <>
                            {s.patrones_directos.map((pn, i) => (
                              <div key={`d-${i}`} className="badge-pn-item pn-directo" title={`Directo: ${pn.nombre} (${pn.custodio})`}>
                                <Award size={12} />
                                <span>{pn.codigo} (Directo)</span>
                              </div>
                            ))}
                            {s.patrones_via_sistema.map((pn, i) => (
                              <div key={`v-${i}`} className="badge-pn-item pn-via-sistema" title={`Vía Sistema: ${pn.via_sistema}`}>
                                <Layers size={12} />
                                <span>{pn.codigo} (Vía Sist.)</span>
                              </div>
                            ))}
                          </>
                        ) : (
                          <span className="badge-sin-pn">❌ Sin PN Enlazado</span>
                        )}
                      </div>
                    </td>

                    {/* Demanda Histórica */}
                    <td style={{ textAlign: 'center' }}>
                      <div className="cell-demanda-box">
                        <span className="demanda-count font-mono">{s.total_entregados_historico || 0}</span>
                        <span className="demanda-sub">entregas</span>
                      </div>
                    </td>

                    {/* Estado de Calidad */}
                    <td style={{ textAlign: 'center' }}>
                      {s.estado_calidad === 'COMPLETO' && (
                        <span className="badge-status badge-status-completo" title="Tiene Sistema de Medición y Patrón Nacional (SM + PN)">
                          <CheckCircle2 size={13} />
                          <span>SM + PN</span>
                        </span>
                      )}
                      {s.estado_calidad === 'SOLO_SISTEMA' && (
                        <span className="badge-status badge-status-solo-sistema" title="Tiene Sistema de Medición acreditado (Trazabilidad Válida)">
                          <CheckCircle2 size={13} />
                          <span>Solo SM</span>
                        </span>
                      )}
                      {s.estado_calidad === 'SOLO_PATRON' && (
                        <span className="badge-status badge-status-solo-patron" title="Tiene Patrón Nacional Directo (Trazabilidad Válida)">
                          <CheckCircle2 size={13} />
                          <span>Solo PN</span>
                        </span>
                      )}
                      {s.estado_calidad === 'HUERFANO' && (
                        <span className="badge-status badge-status-huerfano" title="Sin Sistema de Medición ni Patrón Nacional asignados">
                          <XCircle size={13} />
                          <span>Sin Asignar</span>
                        </span>
                      )}
                    </td>

                    {/* Acción de Asignación / Auditoría diferenciada (Deshabilitado en modo consulta) */}
                    <td style={{ textAlign: 'center' }}>
                      {s.estado_calidad === 'HUERFANO' ? (
                        <button
                          className="btn-action-assign"
                          disabled={true}
                          style={{ opacity: 0.5, cursor: 'not-allowed', filter: 'grayscale(0.7)' }}
                          title="Actualización deshabilitada (en espera de Procedimientos Almacenados por DBA)"
                        >
                          <PlusCircle size={14} />
                          <span>+ Asignar</span>
                        </button>
                      ) : (s.estado_calidad === 'SOLO_SISTEMA' || s.estado_calidad === 'SOLO_PATRON') ? (
                        <button
                          className="btn-action-complete"
                          disabled={true}
                          style={{ opacity: 0.5, cursor: 'not-allowed', filter: 'grayscale(0.7)' }}
                          title="Actualización deshabilitada (en espera de Procedimientos Almacenados por DBA)"
                        >
                          <Sparkles size={14} />
                          <span>Completar</span>
                        </button>
                      ) : (
                        <button
                          className="btn-action-audit"
                          disabled={true}
                          style={{ opacity: 0.5, cursor: 'not-allowed', filter: 'grayscale(0.7)' }}
                          title="Actualización deshabilitada (en espera de Procedimientos Almacenados por DBA)"
                        >
                          <Edit3 size={14} />
                          <span>Editar</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Paginación */}
            <div className="table-pagination-bar">
              <div className="pagination-info">
                Mostrando {((page - 1) * pageSize) + 1} a {Math.min(page * pageSize, data.total_filas)} de <strong>{data.total_filas}</strong> servicios
              </div>

              <div className="pagination-controls">
                <button
                  className="page-btn"
                  onClick={() => setPage(prev => Math.max(1, prev - 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft size={16} />
                  <span>Anterior</span>
                </button>

                <span className="page-current">
                  Página {page} de {data.total_paginas || 1}
                </span>

                <button
                  className="page-btn"
                  onClick={() => setPage(prev => Math.min(data.total_paginas || 1, prev + 1))}
                  disabled={page >= (data.total_paginas || 1)}
                >
                  <span>Siguiente</span>
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="page-size-selector">
                <span>Filas por página:</span>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                  className="select-page-size"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 4. Modal / Drawer de Previsualización y Asignación (Fase A) */}
      {isModalOpen && selectedServicio && (
        <div className="modal-assign-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-assign-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-assign-header">
              <div className="modal-header-info">
                <span className="modal-badge-cis font-mono">{selectedServicio.cis}</span>
                <h3>Ficha de Asignación y Auditoría de Servicio</h3>
              </div>
              <button className="btn-close-modal" onClick={() => setIsModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-assign-body">
              {/* Resumen del Servicio */}
              <div className="modal-service-summary">
                <div className="summary-row">
                  <strong>Descripción:</strong>
                  <span>{selectedServicio.descripcion}</span>
                </div>
                <div className="summary-grid">
                  <div><strong>Dirección:</strong> {selectedServicio.nombre_division} ({selectedServicio.division})</div>
                  <div><strong>Laboratorio:</strong> {selectedServicio.nombre_lab} ({selectedServicio.laboratorio})</div>
                  <div><strong>Tipo de Servicio:</strong> {selectedServicio.tipo_servicio}</div>
                  <div><strong>Demanda Histórica:</strong> {selectedServicio.total_entregados_historico || 0} servicios entregados</div>
                </div>
              </div>

              {/* Banner Informativo */}
              <div className="modal-phase-banner">
                <ShieldAlert size={18} />
                <div>
                  <strong>Modo de Consulta y Verificación Técnica</strong>
                  <p>
                    Esta vista muestra las asignaciones técnicas oficiales del catálogo institucional. Las operaciones de guardado y simulación de prueba han sido deshabilitadas temporalmente mientras el DBA de la institución da de alta los Procedimientos Almacenados correspondientes.
                  </p>
                </div>
              </div>

              {/* Sección de Asignación de Sistema de Referencia */}
              <div className="assign-form-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                  <label className="section-label" style={{ marginBottom: 0 }}>
                    <Cpu size={16} />
                    <span>1. Sistema de Medición / Referencia:</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.80rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
                    <input 
                      type="checkbox" 
                      checked={mostrarTodosSistemas} 
                      onChange={e => setMostrarTodosSistemas(e.target.checked)} 
                    />
                    <span>Mostrar todos los sistemas</span>
                  </label>
                </div>

                <div className="current-assignment-box">
                  <strong>Asignación Actual:</strong>{' '}
                  {selectedServicio.sistemas?.length > 0 ? (
                    <span className="text-emerald-500 font-semibold">
                      {selectedServicio.sistemas.map(x => `[${x.clave || 'S/C'}] ${x.descripcion}`).join(', ')}
                    </span>
                  ) : (
                    <span className="text-rose-500 font-semibold">Sin Sistema Asignado</span>
                  )}
                </div>

                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  {mostrarTodosSistemas 
                    ? `Mostrando catálogo completo (${sistemasDisponibles.length} sistemas)`
                    : `Mostrando inicialmente ${sistemasDisponibles.length} sistemas asociados a la Dirección que presta el servicio (Dir. ${selectedServicio.division})`
                  }
                </div>

                <select 
                  className="assign-select-input" 
                  defaultValue={selectedServicio.sistemas?.[0]?.id || ''}
                  disabled={true}
                  style={{ opacity: 0.85 }}
                >
                  <option value="">-- Seleccionar Sistema de Referencia de SCSAdmin.tdSistemasReferencia --</option>
                  {sistemasDisponibles.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.clave ? `[${s.clave}] ` : ''}{s.descripcion} {s.direccion ? `(Dir ${s.direccion})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sección de Asignación de Patrón Nacional Directo */}
              <div className="assign-form-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                  <label className="section-label" style={{ marginBottom: 0 }}>
                    <Award size={16} />
                    <span>2. Patrón Nacional Directo (Opcional si ya está enlazado vía Sistema):</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.80rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
                    <input 
                      type="checkbox" 
                      checked={mostrarTodosPN} 
                      onChange={e => setMostrarTodosPN(e.target.checked)} 
                    />
                    <span>Mostrar todos los patrones</span>
                  </label>
                </div>

                <div className="current-assignment-box">
                  <strong>Patrones Actuales:</strong>{' '}
                  {selectedServicio.patrones_directos?.length > 0 || selectedServicio.patrones_via_sistema?.length > 0 ? (
                    <span className="text-emerald-500 font-semibold">
                      {[...selectedServicio.patrones_directos.map(x => `${x.codigo} (Directo)`), ...selectedServicio.patrones_via_sistema.map(x => `${x.codigo} (Vía Sistema)`)].join(', ')}
                    </span>
                  ) : (
                    <span className="text-rose-500 font-semibold">Sin Patrón Nacional Enlazado</span>
                  )}
                </div>

                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  {mostrarTodosPN 
                    ? `Mostrando catálogo completo (${patronesDisponibles.length} patrones)`
                    : `Mostrando inicialmente ${patronesDisponibles.length} patrones asociados a la Dirección (Dir. ${selectedServicio.division})`
                  }
                </div>

                <select 
                  className="assign-select-input" 
                  defaultValue={selectedServicio.patrones_directos?.[0]?.codigo || ''}
                  disabled={true}
                  style={{ opacity: 0.85 }}
                >
                  <option value="">-- Seleccionar Patrón Nacional Directo de SCSAdmin.tcPatrones --</option>
                  {patronesDisponibles.map(p => (
                    <option key={p.id} value={p.clave}>
                      {p.clave} - {p.nombre} {p.direccion ? `(Dir ${p.direccion})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Motivo del Cambio */}
              <div className="assign-form-section">
                <label className="section-label">
                  <span>3. Justificación / Motivo del Cambio (para Bitácora de Auditoría):</span>
                </label>
                <input
                  type="text"
                  placeholder="Ej. Corrección de clave de sistema por actualización técnica..."
                  className="assign-text-input"
                  defaultValue="Verificación ordinaria de catálogo"
                  readOnly={true}
                  style={{ opacity: 0.85 }}
                />
              </div>
            </div>

            <div className="modal-assign-footer">
              <button className="btn-modal-cancel" onClick={() => setIsModalOpen(false)}>
                Cerrar
              </button>
              <button 
                className="btn-modal-save"
                disabled={true}
                style={{ opacity: 0.5, cursor: 'not-allowed' }}
                title="Actualización deshabilitada en modo consulta"
              >
                <ShieldAlert size={16} />
                <span>Actualización Deshabilitada (Esperando PA Institucional)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
