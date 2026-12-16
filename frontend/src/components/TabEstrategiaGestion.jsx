import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Compass, FolderKanban, Cpu, FileCheck2, Upload, Download,
  Search, X, Save, Sparkles, Wrench, CheckSquare, Square
} from 'lucide-react';

const ACCION_LABELS = {
  SIN_CLASIFICAR: { label: 'Sin clasificar', color: '#64748b', bg: 'rgba(148,163,184,0.16)' },
  NUEVO_SM: { label: 'Nuevo SM', color: '#2563eb', bg: 'rgba(59,130,246,0.15)' },
  REEMPLAZO_SM: { label: 'Reemplazo SM', color: '#d97706', bg: 'rgba(245,158,11,0.16)' },
  MEJORA_SM: { label: 'Mejora SM', color: '#059669', bg: 'rgba(16,185,129,0.16)' },
};

/**
 * Selector múltiple intuitivo con buscador, lista de casillas y chips removibles (sin Ctrl+Click).
 */
function SearchableMultiSelector({
  title,
  placeholder = 'Buscar...',
  items = [], // [{ id, label, sublabel }]
  selectedIds = [],
  onChange,
  maxHeight = '170px',
  emptyMessage = 'No hay elementos disponibles.'
}) {
  const [query, setQuery] = useState('');

  const selectedSet = useMemo(() => new Set(selectedIds.map(Number)), [selectedIds]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      it => it.label.toLowerCase().includes(q) || (it.sublabel && it.sublabel.toLowerCase().includes(q))
    );
  }, [items, query]);

  const selectedItems = useMemo(
    () => items.filter(it => selectedSet.has(Number(it.id))),
    [items, selectedSet]
  );

  const toggleItem = (id) => {
    const numId = Number(id);
    if (selectedSet.has(numId)) {
      onChange(selectedIds.filter(x => Number(x) !== numId));
    } else {
      onChange([...selectedIds, numId]);
    }
  };

  return (
    <div style={{ marginBottom: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <strong style={{ fontSize: '0.84rem' }}>{title}</strong>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          {selectedIds.length} seleccionado(s)
        </span>
      </div>

      {/* Chips de elementos seleccionados con botón × para quitar fácil */}
      {selectedItems.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
          {selectedItems.map(it => (
            <span
              key={it.id}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '3px 8px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600,
                background: 'var(--cenam-blue-light)', color: 'var(--cenam-blue)',
                border: '1px solid var(--cenam-blue-border)'
              }}
            >
              <span style={{ maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {it.label}
              </span>
              <button
                type="button"
                onClick={() => toggleItem(it.id)}
                title="Quitar relación"
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'inherit', padding: 0, display: 'flex', alignItems: 'center'
                }}
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Buscador interno */}
      <div className="est-search-box" style={{ marginBottom: '6px', padding: '5px 9px' }}>
        <Search size={14} />
        <input
          type="text"
          placeholder={placeholder}
          value={query}
          onChange={e => setQuery(e.target.value)}
          style={{ fontSize: '0.8rem' }}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0, display: 'flex' }}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Lista con checkboxes */}
      <div style={{
        maxHeight, overflowY: 'auto', border: '1px solid var(--border-color)',
        borderRadius: '8px', background: 'var(--bg-secondary)'
      }}>
        {filteredItems.length === 0 ? (
          <div style={{ padding: '10px 12px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {items.length === 0 ? emptyMessage : 'Sin coincidencias para la búsqueda.'}
          </div>
        ) : (
          filteredItems.map(it => {
            const checked = selectedSet.has(Number(it.id));
            return (
              <div
                key={it.id}
                onClick={() => toggleItem(it.id)}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: '8px',
                  padding: '7px 10px', cursor: 'pointer', fontSize: '0.8rem',
                  borderBottom: '1px solid var(--border-color)',
                  background: checked ? 'var(--cenam-blue-light)' : 'transparent',
                  color: 'var(--text-primary)'
                }}
              >
                <span style={{ marginTop: '2px', color: checked ? 'var(--cenam-blue)' : 'var(--text-muted)', flexShrink: 0 }}>
                  {checked ? <CheckSquare size={15} /> : <Square size={15} />}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: checked ? 600 : 400 }}>{it.label}</div>
                  {it.sublabel && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{it.sublabel}</div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function TabEstrategiaGestion({ apiBase, currentUser }) {
  const isAdmin = currentUser?.rol === 'ADMIN';
  const [subTab, setSubTab] = useState('resumen'); // resumen | proyectos | cartera | equipos | convenios
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [resumen, setResumen] = useState(null);
  const [proyectosData, setProyectosData] = useState({ total: 0, proyectos: [] });
  const [carteraData, setCarteraData] = useState({ total: 0, cartera: [] });
  const [conveniosData, setConveniosData] = useState({ total: 0, convenios: [] });
  const [catalogos, setCatalogos] = useState({ sistemas_maestros: [], patrones_maestros: [], lineas_trabajo: [], cartera: [] });

  // Filtros de Proyectos
  const [filtroLt, setFiltroLt] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [filtroProyConv, setFiltroProyConv] = useState('TODOS');
  const [searchProy, setSearchProy] = useState('');

  // Filtros de Cartera
  const [searchCartera, setSearchCartera] = useState('');
  const [filtroAccion, setFiltroAccion] = useState('TODAS');
  const [filtroCarteraEquipos, setFiltroCarteraEquipos] = useState('TODOS');
  const [expandedCarteraId, setExpandedCarteraId] = useState(null);
  const [expandedLtId, setExpandedLtId] = useState(null);

  // Filtros de Equipos / Componentes
  const [searchEquipos, setSearchEquipos] = useState('');
  const [filtroEqSistema, setFiltroEqSistema] = useState('');
  const [filtroEqAccion, setFiltroEqAccion] = useState('TODAS');

  // Filtros de Convenios
  const [searchConv, setSearchConv] = useState('');
  const [filtroConvEstatus, setFiltroConvEstatus] = useState('TODOS');
  const [filtroConvTipo, setFiltroConvTipo] = useState('TODOS');
  const [filtroConvVinc, setFiltroConvVinc] = useState('TODOS');

  // Editor de Proyecto
  const [editingProy, setEditingProy] = useState(null);
  const [editSistemasIds, setEditSistemasIds] = useState([]);
  const [editCarteraIds, setEditCarteraIds] = useState([]);
  const [editPatronesIds, setEditPatronesIds] = useState([]);
  const [editRequiere, setEditRequiere] = useState(true);
  const [editObs, setEditObs] = useState('');

  // Editor de Cartera
  const [editingCartera, setEditingCartera] = useState(null);
  const [carAccion, setCarAccion] = useState('SIN_CLASIFICAR');
  const [carSistemasIds, setCarSistemasIds] = useState([]);
  const [carPatronesIds, setCarPatronesIds] = useState([]);
  const [carObs, setCarObs] = useState('');

  // Editor de Convenio
  const [editingConvenio, setEditingConvenio] = useState(null);
  const [convProyectosIds, setConvProyectosIds] = useState([]);

  // Importación Excel
  const [importWarnings, setImportWarnings] = useState([]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rRes, cRes, catRes, pRes, convRes] = await Promise.all([
        fetch(`${apiBase}/estrategia/resumen`),
        fetch(`${apiBase}/estrategia/cartera`),
        fetch(`${apiBase}/estrategia/catalogos`),
        fetch(`${apiBase}/estrategia/proyectos`),
        fetch(`${apiBase}/estrategia/convenios`)
      ]);
      if (rRes.ok) setResumen(await rRes.json());
      if (cRes.ok) setCarteraData(await cRes.json());
      if (catRes.ok) setCatalogos(await catRes.json());
      if (pRes.ok) setProyectosData(await pRes.json());
      if (convRes.ok) setConveniosData(await convRes.json());
    } catch (e) {
      setError(`Error cargando módulo Estrategia: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Mapa bidireccional LT -> Proyectos
  const ltToProyectosMap = useMemo(() => {
    const map = {};
    (proyectosData.proyectos || []).forEach(p => {
      (p.lineas_trabajo || []).forEach(lt => {
        if (!map[lt.id_lt]) map[lt.id_lt] = [];
        map[lt.id_lt].push(p);
      });
    });
    return map;
  }, [proyectosData.proyectos]);

  // Lista plana de Equipos / Componentes con su Sistema de Cartera
  const allEquiposList = useMemo(() => {
    const out = [];
    (carteraData.cartera || []).forEach(eq => {
      (eq.componentes || []).forEach((comp, idx) => {
        out.push({
          key: `${eq.id_equipo}-${idx}`,
          id_equipo: eq.id_equipo,
          consecutivo_sistema: eq.consecutivo,
          nombre_sistema: eq.nombre_sistema,
          tipo_accion: eq.tipo_accion,
          cantidad: comp.cantidad,
          descripcion: comp.descripcion,
          carteraObj: eq
        });
      });
    });
    return out;
  }, [carteraData]);

  // Opciones formateadas para los selectores buscables
  const sistemasOptions = useMemo(() =>
    (catalogos.sistemas_maestros || []).map(s => ({
      id: s.id,
      label: `${s.clave || 'SM'} - ${s.descripcion}`,
      sublabel: s.direccion ? `Dirección ${s.direccion}` : ''
    })), [catalogos.sistemas_maestros]
  );

  const carteraOptions = useMemo(() =>
    (catalogos.cartera || []).map(c => ({
      id: c.id,
      label: `#${c.consecutivo} - ${c.nombre}`,
      sublabel: `Vertiente: ${(ACCION_LABELS[c.tipo_accion] || ACCION_LABELS.SIN_CLASIFICAR).label}`
    })), [catalogos.cartera]
  );

  const patronesOptions = useMemo(() =>
    (catalogos.patrones_maestros || []).map(pt => ({
      id: pt.id,
      label: `${pt.clave} - ${pt.nombre}`,
      sublabel: pt.direccion ? `Dirección ${pt.direccion}` : ''
    })), [catalogos.patrones_maestros]
  );

  const proyectosOptions = useMemo(() =>
    (proyectosData.proyectos || []).map(p => ({
      id: p.id_proyecto,
      label: `P${p.consecutivo} - ${p.nombre}`,
      sublabel: (p.lineas_trabajo || []).map(lt => `LT ${lt.consecutivo}: ${lt.nombre}`).join(' | ')
    })), [proyectosData.proyectos]
  );

  const openProyectoEditor = (p) => {
    setEditingProy(p);
    setEditSistemasIds(p.sistemas.filter(s => s.id_sm).map(s => s.id_sm));
    setEditCarteraIds(p.sistemas.filter(s => s.id_equipo_cartera).map(s => s.id_equipo_cartera));
    setEditPatronesIds(p.patrones.map(pt => pt.id_patron));
    setEditRequiere(p.requiere_sm_pn);
    setEditObs('');
  };

  const saveProyectoRelaciones = async () => {
    if (!editingProy) return;
    try {
      const res = await fetch(`${apiBase}/estrategia/proyecto/${editingProy.id_proyecto}/relaciones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requiere_sm_pn: editRequiere,
          sistemas_ids: editSistemasIds,
          equipos_cartera_ids: editCarteraIds,
          patrones_ids: editPatronesIds,
          observaciones: editObs
        })
      });
      if (res.ok) {
        setEditingProy(null);
        showToast('Relaciones del proyecto actualizadas en [Estrategia]');
        fetchAll();
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const openCarteraEditor = (eq) => {
    setEditingCartera(eq);
    setCarAccion(eq.tipo_accion || 'SIN_CLASIFICAR');
    setCarSistemasIds(eq.sistemas_vinculados.map(s => s.id_sm));
    setCarPatronesIds(eq.patrones_proyectados.map(p => p.id_patron));
    setCarObs(eq.observaciones || '');
  };

  const saveCarteraClasificacion = async () => {
    if (!editingCartera) return;
    try {
      const res = await fetch(`${apiBase}/estrategia/cartera/${editingCartera.id_equipo}/clasificar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo_accion: carAccion,
          sistemas_ids: carSistemasIds,
          patrones_ids: carPatronesIds,
          observaciones: carObs
        })
      });
      if (res.ok) {
        setEditingCartera(null);
        showToast('Clasificación de Cartera guardada');
        fetchAll();
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const openConvenioEditor = (c) => {
    setEditingConvenio(c);
    setConvProyectosIds((c.proyectos || []).map(p => p.id_proyecto));
  };

  const saveConvenioRelaciones = async () => {
    if (!editingConvenio) return;
    try {
      const res = await fetch(`${apiBase}/estrategia/convenio/${editingConvenio.id_convenio}/relaciones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proyectos_ids: convProyectosIds })
      });
      if (res.ok) {
        setEditingConvenio(null);
        showToast('Proyectos vinculados al convenio');
        fetchAll();
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const handleSyncDefaultExcel = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/estrategia/importar-excel`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setImportWarnings(data.stats?.warnings || []);
        showToast(`Excel base sincronizado: ${data.stats?.proyectos || 0} proyectos, ${data.stats?.cartera_equipos || 0} sistemas.`);
        fetchAll();
      } else {
        setError(data.error || 'Error sincronizando Excel base');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/estrategia/importar-excel`, { method: 'POST', body: formData });
      const data = await res.json();
      if (data.success) {
        setImportWarnings(data.stats?.warnings || []);
        showToast(`Excel sincronizado: ${data.stats?.proyectos || 0} proyectos, ${data.stats?.cartera_equipos || 0} sistemas.`);
        fetchAll();
      } else {
        setError(data.error || 'Error importando Excel');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredProyectos = (proyectosData.proyectos || []).filter((p) => {
    if (filtroLt && !p.lineas_trabajo.some(lt => String(lt.id_lt) === String(filtroLt))) return false;
    if (searchProy && !p.nombre.toLowerCase().includes(searchProy.toLowerCase()) && String(p.consecutivo) !== searchProy) return false;
    const nSm = p.sistemas.length;
    const nPn = p.patrones.length;
    if (filtroEstado === 'CON_SM_Y_PN' && !(nSm > 0 && nPn > 0)) return false;
    if (filtroEstado === 'SOLO_SM' && !(nSm > 0 && nPn === 0)) return false;
    if (filtroEstado === 'SOLO_PN' && !(nSm === 0 && nPn > 0)) return false;
    if (filtroEstado === 'SIN_RELACION' && !(nSm === 0 && nPn === 0)) return false;
    const nConv = (p.convenios || []).length;
    if (filtroProyConv === 'CON_CONVENIO' && nConv === 0) return false;
    if (filtroProyConv === 'SIN_CONVENIO' && nConv > 0) return false;
    return true;
  });

  const filteredCartera = (carteraData.cartera || []).filter((c) => {
    if (filtroAccion !== 'TODAS' && c.tipo_accion !== filtroAccion) return false;
    const nComp = (c.componentes || []).length;
    if (filtroCarteraEquipos === 'CON_EQUIPOS' && nComp === 0) return false;
    if (filtroCarteraEquipos === 'SIN_EQUIPOS' && nComp > 0) return false;
    if (searchCartera) {
      const q = searchCartera.toLowerCase();
      const matchNombre = c.nombre_sistema.toLowerCase().includes(q);
      const matchSr = (c.texto_sr || '').toLowerCase().includes(q);
      const matchComp = (c.componentes || []).some(comp => comp.descripcion.toLowerCase().includes(q));
      if (!matchNombre && !matchSr && !matchComp) return false;
    }
    return true;
  });

  const filteredEquipos = allEquiposList.filter((item) => {
    if (filtroEqSistema && String(item.id_equipo) !== String(filtroEqSistema)) return false;
    if (filtroEqAccion !== 'TODAS' && item.tipo_accion !== filtroEqAccion) return false;
    if (searchEquipos) {
      const q = searchEquipos.toLowerCase();
      if (!item.descripcion.toLowerCase().includes(q) && !item.nombre_sistema.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const filteredConvenios = (conveniosData.convenios || []).filter((c) => {
    if (filtroConvEstatus !== 'TODOS' && c.estatus !== filtroConvEstatus) return false;
    if (filtroConvTipo !== 'TODOS' && c.tipo !== filtroConvTipo) return false;
    const nProy = (c.proyectos || []).length;
    if (filtroConvVinc === 'CON_PROYECTOS' && nProy === 0) return false;
    if (filtroConvVinc === 'SIN_PROYECTOS' && nProy > 0) return false;
    if (searchConv) {
      const q = searchConv.toLowerCase();
      const matchFolio = (c.folio || '').toLowerCase().includes(q);
      const matchInst = (c.institucion || '').toLowerCase().includes(q);
      const matchProy = (c.proyectos || []).some(pr => pr.nombre.toLowerCase().includes(q));
      if (!matchFolio && !matchInst && !matchProy) return false;
    }
    return true;
  });

  const kpis = resumen?.kpis || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Barra superior del módulo */}
      <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'resumen', label: 'Visión Gerencial', icon: Compass },
            { id: 'proyectos', label: `Proyectos (${proyectosData.total})`, icon: FolderKanban },
            { id: 'cartera', label: `Cartera SM (${carteraData.total})`, icon: Cpu },
            { id: 'equipos', label: `Equipos (${allEquiposList.length})`, icon: Wrench },
            { id: 'convenios', label: `Convenios (${conveniosData.total})`, icon: FileCheck2 }
          ].map(t => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`est-tab-btn ${active ? 'active' : ''}`}
              >
                <Icon size={16} />
                {t.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {!isAdmin && (
            <span style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: '999px', background: 'var(--bg-tertiary)', color: 'var(--text-muted)', border: '1px solid var(--border-color)' }}>
              Solo lectura (edición exclusiva ADMIN)
            </span>
          )}
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={handleSyncDefaultExcel}
                className="est-btn-secondary"
                disabled={loading}
              >
                Sincronizar Excel base
              </button>
              <label className="est-btn-secondary">
                <Upload size={15} />
                Importar Excel
                <input type="file" accept=".xlsx" onChange={handleUploadExcel} style={{ display: 'none' }} />
              </label>
            </>
          )}
          <a
            href={`${apiBase}/estrategia/exportar-excel`}
            className="est-btn-secondary"
          >
            <Download size={15} />
            Exportar Excel
          </a>
        </div>
      </div>

      {toast && (
        <div style={{ padding: '12px 16px', borderRadius: '8px', background: 'rgba(16,185,129,0.15)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)', fontSize: '0.88rem' }}>
          {toast}
        </div>
      )}
      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '8px', background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)', fontSize: '0.88rem' }}>
          {error}
        </div>
      )}
      {importWarnings.length > 0 && (
        <div className="glass-card" style={{ padding: '12px 16px', borderLeft: '4px solid #f59e0b' }}>
          <strong style={{ fontSize: '0.85rem', color: '#f59e0b' }}>Advertencias de validación del Excel:</strong>
          <ul style={{ margin: '6px 0 0 18px', fontSize: '0.82rem' }}>
            {importWarnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </div>
      )}

      {/* SUBTAB 1: VISIÓN GERENCIAL */}
      {subTab === 'resumen' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Cartera 2610K2H0001</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '4px' }}>
                {kpis.total_cartera || 0} Sistemas
              </div>
              <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                {allEquiposList.length} equipos/componentes &bull; {kpis.cartera_por_accion?.SIN_CLASIFICAR || 0} sin clasificar
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Líneas de Trabajo & Proyectos</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '4px' }}>
                {kpis.total_lt || 0} LT / {kpis.total_proyectos || 0} P
              </div>
              <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                {kpis.proyectos_con_sm || 0} con SM &bull; {kpis.proyectos_con_pn_directo || 0} con PN directo
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Vertientes Cartera SM</div>
              <div style={{ fontSize: '0.92rem', fontWeight: 600, marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ color: '#2563eb' }}>Nuevos: {kpis.cartera_por_accion?.NUEVO_SM || 0}</span>
                <span>&bull;</span>
                <span style={{ color: '#d97706' }}>Reemplazo: {kpis.cartera_por_accion?.REEMPLAZO_SM || 0}</span>
                <span>&bull;</span>
                <span style={{ color: '#059669' }}>Mejora: {kpis.cartera_por_accion?.MEJORA_SM || 0}</span>
              </div>
              <div style={{ fontSize: '0.75rem', color: kpis.nuevos_sm_sin_pn > 0 ? '#d97706' : 'inherit', marginTop: '4px' }}>
                Nuevos SM sin PN asignado: {kpis.nuevos_sm_sin_pn || 0}
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Convenios 2026</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '4px' }}>
                {kpis.convenios_vigentes || 0} Vigentes
              </div>
              <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>{kpis.convenios_en_proceso || 0} en proceso</div>
            </div>
          </div>

          <div className="glass-card" style={{ padding: '20px', overflowX: 'auto' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>Líneas de Trabajo vs. Capacidad Instalada (SM/PN) e Ingresos Actuales</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>#</th>
                  <th style={{ padding: '8px' }}>Línea de Trabajo</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Proyectos</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>SM ligados</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>PN directos</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Servicios actuales</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Ingresos actuales (MXN)</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Explorar</th>
                </tr>
              </thead>
              <tbody>
                {(resumen?.lineas_trabajo || []).map(lt => {
                  const proysLt = ltToProyectosMap[lt.id_lt] || [];
                  const isExp = expandedLtId === lt.id_lt;
                  return (
                    <React.Fragment key={lt.id_lt}>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '8px', fontWeight: 600 }}>{lt.consecutivo}</td>
                        <td style={{ padding: '8px' }}>{lt.nombre}</td>
                        <td style={{ padding: '8px', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setExpandedLtId(isExp ? null : lt.id_lt)}
                            className="est-btn-secondary"
                            style={{ padding: '3px 9px', fontSize: '0.75rem' }}
                            title="Ver proyectos de esta Línea de Trabajo"
                          >
                            {isExp ? 'Ocultar' : 'Ver'} ({lt.num_proyectos})
                          </button>
                        </td>
                        <td style={{ padding: '8px', textAlign: 'center' }}>{lt.num_sm}</td>
                        <td style={{ padding: '8px', textAlign: 'center' }}>{lt.num_pn_directo}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>{lt.servicios_actuales.toLocaleString()}</td>
                        <td style={{ padding: '8px', textAlign: 'right', fontWeight: 600 }}>
                          ${lt.ingresos_actuales.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setFiltroLt(String(lt.id_lt));
                              setSubTab('proyectos');
                            }}
                            className="est-btn-secondary"
                            style={{ padding: '3px 9px', fontSize: '0.75rem' }}
                          >
                            Ir a Proyectos &rarr;
                          </button>
                        </td>
                      </tr>
                      {isExp && (
                        <tr style={{ background: 'rgba(148,163,184,0.08)', borderBottom: '1px solid var(--border-color)' }}>
                          <td colSpan={8} style={{ padding: '12px 16px' }}>
                            <strong style={{ fontSize: '0.8rem' }}>Proyectos en LT {lt.consecutivo} ({proysLt.length}):</strong>
                            {proysLt.length === 0 ? (
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>Sin proyectos asignados.</div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                                {proysLt.map(pr => (
                                  <div
                                    key={pr.id_proyecto}
                                    style={{
                                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px',
                                      padding: '6px 10px', borderRadius: '6px',
                                      background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
                                      fontSize: '0.78rem'
                                    }}
                                  >
                                    <div style={{ flex: 1 }}>
                                      <strong>P{pr.consecutivo}.</strong> {pr.nombre}
                                      <span style={{ marginLeft: '8px', color: 'var(--text-muted)', fontSize: '0.73rem' }}>
                                        ({pr.sistemas.length} SM &bull; {pr.patrones.length} PN &bull; {(pr.convenios || []).length} Conv.)
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => openProyectoEditor(pr)}
                                      className="est-btn-secondary"
                                      style={{ padding: '3px 8px', fontSize: '0.73rem' }}
                                    >
                                      Editar Relaciones
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* SUBTAB 2: GESTOR DE PROYECTOS (0..N SM / PN) */}
      {subTab === 'proyectos' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div className="est-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar proyecto por # o nombre..."
                value={searchProy}
                onChange={e => setSearchProy(e.target.value)}
              />
            </div>
            <select value={filtroLt} onChange={e => setFiltroLt(e.target.value)} className="est-select">
              <option value="">Todas las Líneas de Trabajo</option>
              {catalogos.lineas_trabajo.map(lt => (
                <option key={lt.id} value={lt.id}>{lt.consecutivo}. {lt.nombre.slice(0, 55)}</option>
              ))}
            </select>
            <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)} className="est-select">
              <option value="TODOS">Todos los estados SM/PN</option>
              <option value="CON_SM_Y_PN">Con SM y PN</option>
              <option value="SOLO_SM">Solo SM (sin PN)</option>
              <option value="SOLO_PN">Solo PN (sin SM)</option>
              <option value="SIN_RELACION">Sin SM ni PN</option>
            </select>
            <select value={filtroProyConv} onChange={e => setFiltroProyConv(e.target.value)} className="est-select">
              <option value="TODOS">Convenios: Todos</option>
              <option value="CON_CONVENIO">Con convenio ligado</option>
              <option value="SIN_CONVENIO">Sin convenio</option>
            </select>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
            Mostrando <strong>{filteredProyectos.length}</strong> de {proyectosData.total} proyectos
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>#</th>
                  <th style={{ padding: '8px' }}>Proyecto</th>
                  <th style={{ padding: '8px' }}>Línea(s) de Trabajo</th>
                  <th style={{ padding: '8px' }}>Sistemas (SM)</th>
                  <th style={{ padding: '8px' }}>Patrones (PN)</th>
                  <th style={{ padding: '8px' }}>Convenios</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredProyectos.map(p => (
                  <tr key={p.id_proyecto} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{p.consecutivo}</td>
                    <td style={{ padding: '8px', maxWidth: '320px' }}>
                      {p.nombre}
                      {!p.requiere_sm_pn && <span style={{ marginLeft: '6px', fontSize: '0.72rem', opacity: 0.7 }}>(No requiere SM/PN)</span>}
                    </td>
                    <td style={{ padding: '8px', fontSize: '0.76rem', maxWidth: '240px' }}>
                      {p.lineas_trabajo.length === 0 ? (
                        <span style={{ opacity: 0.5 }}>Sin LT</span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {p.lineas_trabajo.map(lt => (
                            <button
                              key={lt.id_lt}
                              type="button"
                              onClick={() => setFiltroLt(String(lt.id_lt))}
                              title="Filtrar proyectos de esta Línea de Trabajo"
                              style={{
                                textAlign: 'left', padding: '3px 7px', borderRadius: '6px',
                                border: '1px solid var(--cenam-blue-border)', background: 'var(--cenam-blue-light)',
                                color: 'var(--cenam-blue)', cursor: 'pointer', fontSize: '0.73rem', fontWeight: 600
                              }}
                            >
                              LT {lt.consecutivo} &middot; {lt.nombre}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '8px' }}>
                      {p.sistemas.length === 0 ? <span style={{ opacity: 0.5 }}>0 SM</span> : p.sistemas.map((s, idx) => (
                        <div key={idx} style={{ fontSize: '0.76rem' }}>&bull; {s.clave_sm || 'Cartera'}: {s.nombre_sm}</div>
                      ))}
                    </td>
                    <td style={{ padding: '8px' }}>
                      {p.patrones.length === 0 ? <span style={{ opacity: 0.5 }}>0 PN</span> : p.patrones.map((pt, idx) => (
                        <div key={idx} style={{ fontSize: '0.76rem' }}>&bull; {pt.clave || pt.nombre}</div>
                      ))}
                    </td>
                    <td style={{ padding: '8px', fontSize: '0.76rem' }}>
                      {(p.convenios || []).length === 0 ? <span style={{ opacity: 0.5 }}>0</span> : p.convenios.map((cv, idx) => (
                        <div key={idx}>&bull; {cv.folio}</div>
                      ))}
                    </td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>
                      {isAdmin && (
                        <button type="button" onClick={() => openProyectoEditor(p)} className="est-btn-secondary">
                          Editar Relaciones
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: CARTERA DE INVERSIÓN (NUEVO / REEMPLAZO / MEJORA) */}
      {subTab === 'cartera' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div className="est-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar sistema, SR o componente en cartera 2610K2H0001..."
                value={searchCartera}
                onChange={e => setSearchCartera(e.target.value)}
              />
            </div>
            <select value={filtroAccion} onChange={e => setFiltroAccion(e.target.value)} className="est-select">
              <option value="TODAS">Todas las vertientes</option>
              <option value="SIN_CLASIFICAR">Sin clasificar</option>
              <option value="NUEVO_SM">Nuevo SM</option>
              <option value="REEMPLAZO_SM">Reemplazo SM</option>
              <option value="MEJORA_SM">Mejora SM</option>
            </select>
            <select value={filtroCarteraEquipos} onChange={e => setFiltroCarteraEquipos(e.target.value)} className="est-select">
              <option value="TODOS">Desglose: Todos</option>
              <option value="CON_EQUIPOS">Con equipos desglosados</option>
              <option value="SIN_EQUIPOS">Sin equipos desglosados</option>
            </select>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
            Mostrando <strong>{filteredCartera.length}</strong> de {carteraData.total} sistemas
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>#</th>
                  <th style={{ padding: '8px' }}>Sistema Metrológico (Cartera)</th>
                  <th style={{ padding: '8px' }}>Vertiente SM</th>
                  <th style={{ padding: '8px' }}>SM Actual / Sugerencia</th>
                  <th style={{ padding: '8px' }}>PN Proyectado</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredCartera.map(eq => {
                  const badge = ACCION_LABELS[eq.tipo_accion] || ACCION_LABELS.SIN_CLASIFICAR;
                  const comps = eq.componentes || [];
                  const isExpanded = expandedCarteraId === eq.id_equipo;
                  return (
                    <React.Fragment key={eq.id_equipo}>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '8px', fontWeight: 600 }}>{eq.consecutivo}</td>
                        <td style={{ padding: '8px', maxWidth: '340px' }}>
                          <div>{eq.nombre_sistema}</div>
                          {comps.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setExpandedCarteraId(isExpanded ? null : eq.id_equipo)}
                              style={{ marginTop: '4px', padding: '2px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-tertiary)', color: 'var(--cenam-blue)', cursor: 'pointer', fontSize: '0.73rem', fontWeight: 600 }}
                            >
                              {isExpanded ? 'Ocultar' : 'Ver'} equipos ({comps.length})
                            </button>
                          )}
                        </td>
                        <td style={{ padding: '8px' }}>
                          <span style={{ padding: '3px 8px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600, color: badge.color, background: badge.bg }}>
                            {badge.label}
                          </span>
                        </td>
                        <td style={{ padding: '8px', fontSize: '0.76rem' }}>
                          {eq.sistemas_vinculados.length > 0 ? (
                            eq.sistemas_vinculados.map((s, i) => <div key={i}>&bull; {s.clave}: {s.nombre}</div>)
                          ) : eq.texto_sr ? (
                            <div style={{ opacity: 0.85 }}>
                              <strong>Excel SR:</strong> {eq.texto_sr.split('\n')[0]}
                              {eq.texto_sr.includes('\n') && <span> (+{eq.texto_sr.split('\n').length - 1} más)</span>}
                            </div>
                          ) : eq.sugerencias_sm.length > 0 ? (
                            <div style={{ color: 'var(--cenam-blue)' }}>
                              <Sparkles size={12} style={{ marginRight: '4px' }} />
                              Sugerencia: {eq.sugerencias_sm[0].descripcion}
                            </div>
                          ) : (
                            <span style={{ opacity: 0.5 }}>{eq.tipo_accion === 'NUEVO_SM' ? 'No aplica (SM nuevo)' : 'Sin vínculo'}</span>
                          )}
                        </td>
                        <td style={{ padding: '8px', fontSize: '0.76rem' }}>
                          {eq.patrones_proyectados.length > 0
                            ? eq.patrones_proyectados.map((p, i) => <div key={i}>&bull; {p.clave}</div>)
                            : eq.tipo_accion === 'NUEVO_SM'
                              ? <span style={{ color: '#d97706' }}>Pendiente de PN</span>
                              : <span style={{ opacity: 0.5 }}>Heredado / N/A</span>}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          {isAdmin && (
                            <button type="button" onClick={() => openCarteraEditor(eq)} className="est-btn-secondary">
                              Clasificar
                            </button>
                          )}
                        </td>
                      </tr>
                      {isExpanded && comps.length > 0 && (
                        <tr style={{ background: 'rgba(148,163,184,0.08)', borderBottom: '1px solid var(--border-color)' }}>
                          <td colSpan={6} style={{ padding: '10px 16px' }}>
                            <strong style={{ fontSize: '0.78rem' }}>Desglose de componentes ({comps.length}):</strong>
                            <ul style={{ margin: '6px 0 0 18px', fontSize: '0.77rem' }}>
                              {comps.map((cp, idx) => (
                                <li key={idx}><strong>{cp.cantidad}x</strong> {cp.descripcion}</li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 4: LISTA DE EQUIPOS / COMPONENTES Y SU SISTEMA DE CARTERA */}
      {subTab === 'equipos' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div className="est-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar equipo, marca, modelo o sistema de cartera..."
                value={searchEquipos}
                onChange={e => setSearchEquipos(e.target.value)}
              />
            </div>
            <select value={filtroEqSistema} onChange={e => setFiltroEqSistema(e.target.value)} className="est-select" style={{ maxWidth: '340px' }}>
              <option value="">Todos los Sistemas de Cartera ({carteraData.total})</option>
              {(carteraData.cartera || []).map(c => (
                <option key={c.id_equipo} value={c.id_equipo}>#{c.consecutivo} - {c.nombre_sistema.slice(0, 60)}</option>
              ))}
            </select>
            <select value={filtroEqAccion} onChange={e => setFiltroEqAccion(e.target.value)} className="est-select">
              <option value="TODAS">Todas las vertientes</option>
              <option value="SIN_CLASIFICAR">Sin clasificar</option>
              <option value="NUEVO_SM">Nuevo SM</option>
              <option value="REEMPLAZO_SM">Reemplazo SM</option>
              <option value="MEJORA_SM">Mejora SM</option>
            </select>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
            Mostrando <strong>{filteredEquipos.length}</strong> de {allEquiposList.length} equipos/componentes
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Cant.</th>
                  <th style={{ padding: '8px' }}>Equipo / Componente</th>
                  <th style={{ padding: '8px' }}>Sistema de Cartera (2610K2H0001)</th>
                  <th style={{ padding: '8px' }}>Vertiente</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredEquipos.map(item => {
                  const badge = ACCION_LABELS[item.tipo_accion] || ACCION_LABELS.SIN_CLASIFICAR;
                  return (
                    <tr key={item.key} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px', textAlign: 'center', fontWeight: 700 }}>{item.cantidad}</td>
                      <td style={{ padding: '8px', maxWidth: '380px' }}>{item.descripcion}</td>
                      <td style={{ padding: '8px', maxWidth: '340px', fontSize: '0.8rem' }}>
                        <strong>#{item.consecutivo_sistema}</strong> &bull; {item.nombre_sistema}
                      </td>
                      <td style={{ padding: '8px' }}>
                        <span style={{ padding: '3px 8px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600, color: badge.color, background: badge.bg }}>
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right' }}>
                        {isAdmin && (
                          <button type="button" onClick={() => openCarteraEditor(item.carteraObj)} className="est-btn-secondary">
                            Clasificar Sistema
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 5: CONVENIOS */}
      {subTab === 'convenios' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div className="est-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar convenio por folio, institución o proyecto..."
                value={searchConv}
                onChange={e => setSearchConv(e.target.value)}
              />
            </div>
            <select value={filtroConvEstatus} onChange={e => setFiltroConvEstatus(e.target.value)} className="est-select">
              <option value="TODOS">Todos los estatus</option>
              <option value="VIGENTE">Vigente</option>
              <option value="EN_PROCESO">En proceso</option>
            </select>
            <select value={filtroConvTipo} onChange={e => setFiltroConvTipo(e.target.value)} className="est-select">
              <option value="TODOS">Todos los tipos</option>
              <option value="CGC">CGC</option>
              <option value="CEC">CEC</option>
              <option value="CM">CM</option>
              <option value="EXTERNO">Externo</option>
            </select>
            <select value={filtroConvVinc} onChange={e => setFiltroConvVinc(e.target.value)} className="est-select">
              <option value="TODOS">Vinculación: Todos</option>
              <option value="CON_PROYECTOS">Con proyectos ligados</option>
              <option value="SIN_PROYECTOS">Sin proyectos ligados</option>
            </select>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
            Mostrando <strong>{filteredConvenios.length}</strong> de {conveniosData.total} convenios
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Folio</th>
                  <th style={{ padding: '8px' }}>Tipo</th>
                  <th style={{ padding: '8px' }}>Institución</th>
                  <th style={{ padding: '8px' }}>Estatus</th>
                  <th style={{ padding: '8px' }}>Inicio</th>
                  <th style={{ padding: '8px' }}>Fin</th>
                  <th style={{ padding: '8px' }}>Proyectos vinculados</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredConvenios.map(c => (
                  <tr key={c.id_convenio} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{c.folio}</td>
                    <td style={{ padding: '8px' }}>{c.tipo}</td>
                    <td style={{ padding: '8px' }}>{c.institucion}</td>
                    <td style={{ padding: '8px' }}>
                      <span style={{
                        padding: '2px 8px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600,
                        background: c.estatus === 'VIGENTE' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                        color: c.estatus === 'VIGENTE' ? '#059669' : '#d97706'
                      }}>
                        {c.estatus}
                      </span>
                    </td>
                    <td style={{ padding: '8px' }}>{c.fecha_inicio || '—'}</td>
                    <td style={{ padding: '8px' }}>{c.fecha_fin || '—'}</td>
                    <td style={{ padding: '8px', fontSize: '0.76rem' }}>
                      {(c.proyectos || []).length === 0 ? <span style={{ opacity: 0.5 }}>0 proyectos</span> : c.proyectos.map((pr, idx) => (
                        <div key={idx}>&bull; P{pr.consecutivo}: {pr.nombre.slice(0, 45)}</div>
                      ))}
                    </td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>
                      {isAdmin && (
                        <button type="button" onClick={() => openConvenioEditor(c)} className="est-btn-secondary">
                          Ligar Proyectos
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL EDITOR DE PROYECTO (SELECTOR INTUITIVO CON BÚSQUEDA Y CHIPS) */}
      {editingProy && (
        <div className="est-modal-backdrop">
          <div className="est-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Proyecto #{editingProy.consecutivo}: Relaciones (0..N)</h3>
              <button type="button" onClick={() => setEditingProy(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <p style={{ fontSize: '0.84rem', opacity: 0.85, marginTop: 0, marginBottom: '8px' }}>{editingProy.nombre}</p>
            {(editingProy.lineas_trabajo || []).length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                {editingProy.lineas_trabajo.map(lt => (
                  <span
                    key={lt.id_lt}
                    style={{
                      padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600,
                      background: 'var(--cenam-blue-light)', color: 'var(--cenam-blue)',
                      border: '1px solid var(--cenam-blue-border)'
                    }}
                  >
                    LT {lt.consecutivo} &middot; {lt.nombre}
                  </span>
                ))}
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', fontSize: '0.85rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={editRequiere} onChange={e => setEditRequiere(e.target.checked)} />
              Este proyecto requiere trazabilidad a SM / PN
            </label>

            <SearchableMultiSelector
              title="Sistemas de Medición Actuales (SCSAdmin)"
              placeholder="Buscar SM actual por clave o nombre..."
              items={sistemasOptions}
              selectedIds={editSistemasIds}
              onChange={setEditSistemasIds}
              maxHeight="130px"
              emptyMessage="Catálogo de SM actuales no cargado aún (SCSAdmin desconectado)."
            />

            <SearchableMultiSelector
              title="Sistemas de Cartera 2610K2H0001"
              placeholder="Buscar sistema en cartera..."
              items={carteraOptions}
              selectedIds={editCarteraIds}
              onChange={setEditCarteraIds}
              maxHeight="130px"
            />

            <SearchableMultiSelector
              title="Patrones Nacionales (PN) Directos"
              placeholder="Buscar patrón nacional por clave o nombre..."
              items={patronesOptions}
              selectedIds={editPatronesIds}
              onChange={setEditPatronesIds}
              maxHeight="130px"
              emptyMessage="Catálogo de PN no cargado aún (SCSAdmin desconectado)."
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
              <button type="button" onClick={() => setEditingProy(null)} className="est-btn-secondary">Cancelar</button>
              <button type="button" onClick={saveProyectoRelaciones} className="est-btn-primary">
                <Save size={15} /> Guardar Relaciones
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CLASIFICADOR DE CARTERA */}
      {editingCartera && (
        <div className="est-modal-backdrop">
          <div className="est-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Clasificar Cartera #{editingCartera.consecutivo}</h3>
              <button type="button" onClick={() => setEditingCartera(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <p style={{ fontSize: '0.84rem', opacity: 0.85, marginTop: 0 }}>{editingCartera.nombre_sistema}</p>

            {editingCartera.texto_sr && (
              <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.25)', marginBottom: '12px', fontSize: '0.78rem' }}>
                <strong>Referencia anotada en Excel (SR CENAM):</strong>
                <ul style={{ margin: '4px 0 0 18px' }}>
                  {editingCartera.texto_sr.split('\n').filter(Boolean).map((ln, idx) => <li key={idx}>{ln}</li>)}
                </ul>
              </div>
            )}

            {(editingCartera.sugerencias_sm || []).length > 0 && (
              <div style={{ marginBottom: '12px', fontSize: '0.78rem' }}>
                <strong>Sugerencias rápidas en catálogo actual:</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                  {editingCartera.sugerencias_sm.map(sg => (
                    <button
                      key={sg.id}
                      type="button"
                      onClick={() => {
                        if (carAccion === 'SIN_CLASIFICAR' || carAccion === 'NUEVO_SM') setCarAccion('MEJORA_SM');
                        setCarSistemasIds(prev => prev.includes(sg.id) ? prev : [...prev, sg.id]);
                      }}
                      className="est-btn-secondary"
                      style={{ fontSize: '0.74rem', padding: '4px 8px' }}
                    >
                      + {sg.clave} {sg.descripcion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginBottom: '14px' }}>
              <strong style={{ fontSize: '0.84rem' }}>Vertiente respecto a Sistemas de Medición actuales:</strong>
              <select value={carAccion} onChange={e => setCarAccion(e.target.value)} className="est-select" style={{ width: '100%', marginTop: '6px' }}>
                <option value="SIN_CLASIFICAR">Sin clasificar</option>
                <option value="NUEVO_SM">Nuevo SM (crea capacidad nueva; sin SM actual)</option>
                <option value="REEMPLAZO_SM">Reemplazo de SM existente</option>
                <option value="MEJORA_SM">Mejora / Actualización de SM existente</option>
              </select>
            </div>

            {(carAccion === 'REEMPLAZO_SM' || carAccion === 'MEJORA_SM') && (
              <SearchableMultiSelector
                title="SM actual(es) que reemplaza o mejora"
                placeholder="Buscar SM actual..."
                items={sistemasOptions}
                selectedIds={carSistemasIds}
                onChange={setCarSistemasIds}
                maxHeight="130px"
                emptyMessage="Catálogo de SM actuales no cargado aún (SCSAdmin desconectado)."
              />
            )}

            <SearchableMultiSelector
              title="PN Proyectado (opcional en Nuevo SM)"
              placeholder="Buscar patrón nacional..."
              items={patronesOptions}
              selectedIds={carPatronesIds}
              onChange={setCarPatronesIds}
              maxHeight="130px"
              emptyMessage="Catálogo de PN no cargado aún (SCSAdmin desconectado)."
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
              <button type="button" onClick={() => setEditingCartera(null)} className="est-btn-secondary">Cancelar</button>
              <button type="button" onClick={saveCarteraClasificacion} className="est-btn-primary">
                <Save size={15} /> Guardar Clasificación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDITOR DE CONVENIO (BÚSQUEDA DE PROYECTOS + QUITAR LIGAS FÁCIL) */}
      {editingConvenio && (
        <div className="est-modal-backdrop">
          <div className="est-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Convenio {editingConvenio.folio}</h3>
              <button type="button" onClick={() => setEditingConvenio(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <p style={{ fontSize: '0.84rem', opacity: 0.85, marginTop: 0 }}>{editingConvenio.institucion}</p>

            <SearchableMultiSelector
              title="Proyectos vinculados al convenio"
              placeholder="Buscar proyecto por número, nombre o línea de trabajo..."
              items={proyectosOptions}
              selectedIds={convProyectosIds}
              onChange={setConvProyectosIds}
              maxHeight="240px"
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
              <button type="button" onClick={() => setEditingConvenio(null)} className="est-btn-secondary">Cancelar</button>
              <button type="button" onClick={saveConvenioRelaciones} className="est-btn-primary">
                <Save size={15} /> Guardar Vínculos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
