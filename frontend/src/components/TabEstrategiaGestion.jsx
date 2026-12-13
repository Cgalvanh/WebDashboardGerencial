import React, { useState, useEffect, useCallback } from 'react';
import {
  Compass, FolderKanban, Cpu, FileCheck2, Upload, Download,
  Search, X, Save, Sparkles
} from 'lucide-react';

const ACCION_LABELS = {
  SIN_CLASIFICAR: { label: 'Sin clasificar', color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' },
  NUEVO_SM: { label: 'Nuevo SM', color: '#3b82f6', bg: 'rgba(59,130,246,0.15)' },
  REEMPLAZO_SM: { label: 'Reemplazo SM', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
  MEJORA_SM: { label: 'Mejora SM', color: '#10b981', bg: 'rgba(16,185,129,0.15)' },
};

export default function TabEstrategiaGestion({ apiBase }) {
  const [subTab, setSubTab] = useState('resumen'); // resumen | proyectos | cartera | convenios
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
  const [searchProy, setSearchProy] = useState('');

  // Filtros de Cartera
  const [searchCartera, setSearchCartera] = useState('');
  const [filtroAccion, setFiltroAccion] = useState('TODAS');
  const [expandedCarteraId, setExpandedCarteraId] = useState(null);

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
      const [rRes, cRes, catRes] = await Promise.all([
        fetch(`${apiBase}/estrategia/resumen`),
        fetch(`${apiBase}/estrategia/cartera`),
        fetch(`${apiBase}/estrategia/catalogos`)
      ]);
      if (rRes.ok) setResumen(await rRes.json());
      if (cRes.ok) setCarteraData(await cRes.json());
      if (catRes.ok) setCatalogos(await catRes.json());

      const [pRes, convRes] = await Promise.all([
        fetch(`${apiBase}/estrategia/proyectos`),
        fetch(`${apiBase}/estrategia/convenios`)
      ]);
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
        showToast(`Excel base sincronizado: ${data.stats?.proyectos || 0} proyectos, ${data.stats?.cartera_equipos || 0} equipos.`);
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
        showToast(`Excel sincronizado: ${data.stats?.proyectos || 0} proyectos, ${data.stats?.cartera_equipos || 0} equipos.`);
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
    return true;
  });

  const filteredCartera = (carteraData.cartera || []).filter((c) => {
    if (filtroAccion !== 'TODAS' && c.tipo_accion !== filtroAccion) return false;
    if (searchCartera) {
      const q = searchCartera.toLowerCase();
      const matchNombre = c.nombre_sistema.toLowerCase().includes(q);
      const matchSr = (c.texto_sr || '').toLowerCase().includes(q);
      const matchComp = (c.componentes || []).some(comp => comp.descripcion.toLowerCase().includes(q));
      if (!matchNombre && !matchSr && !matchComp) return false;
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
            { id: 'proyectos', label: `Proyectos ↔ SM / PN (${proyectosData.total})`, icon: FolderKanban },
            { id: 'cartera', label: `Cartera 2610K2H0001 (${carteraData.total})`, icon: Cpu },
            { id: 'convenios', label: `Convenios & Excel (${conveniosData.total})`, icon: FileCheck2 }
          ].map(t => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px',
                  padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-color)',
                  background: active ? 'var(--accent-primary)' : 'transparent',
                  color: active ? '#fff' : 'var(--text-primary)',
                  cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem'
                }}
              >
                <Icon size={16} />
                {t.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleSyncDefaultExcel}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-color)',
              background: 'transparent', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600
            }}
          >
            Sincronizar Excel base
          </button>
          <label style={{
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-color)',
            cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600
          }}>
            <Upload size={15} />
            Importar Excel
            <input type="file" accept=".xlsx" onChange={handleUploadExcel} style={{ display: 'none' }} />
          </label>
          <a
            href={`${apiBase}/estrategia/exportar-excel`}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-color)',
              textDecoration: 'none', color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: 600
            }}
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
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Cartera de Inversión (2610K2H0001)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '4px' }}>
                {kpis.total_cartera || 0} Sistemas
              </div>
              <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                Sin clasificar: {kpis.cartera_por_accion?.SIN_CLASIFICAR || 0}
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
                <span style={{ color: '#3b82f6' }}>Nuevos: {kpis.cartera_por_accion?.NUEVO_SM || 0}</span>
                <span>&bull;</span>
                <span style={{ color: '#f59e0b' }}>Reemplazo: {kpis.cartera_por_accion?.REEMPLAZO_SM || 0}</span>
                <span>&bull;</span>
                <span style={{ color: '#10b981' }}>Mejora: {kpis.cartera_por_accion?.MEJORA_SM || 0}</span>
              </div>
              <div style={{ fontSize: '0.75rem', color: kpis.nuevos_sm_sin_pn > 0 ? '#f59e0b' : 'inherit', marginTop: '4px' }}>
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
                </tr>
              </thead>
              <tbody>
                {(resumen?.lineas_trabajo || []).map(lt => (
                  <tr key={lt.id_lt} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{lt.consecutivo}</td>
                    <td style={{ padding: '8px' }}>{lt.nombre}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>{lt.num_proyectos}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>{lt.num_sm}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>{lt.num_pn_directo}</td>
                    <td style={{ padding: '8px', textAlign: 'right' }}>{lt.servicios_actuales.toLocaleString()}</td>
                    <td style={{ padding: '8px', textAlign: 'right', fontWeight: 600 }}>
                      ${lt.ingresos_actuales.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* SUBTAB 2: GESTOR DE PROYECTOS (0..N SM / PN) */}
      {subTab === 'proyectos' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 240px', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '6px 10px' }}>
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar proyecto..."
                value={searchProy}
                onChange={e => setSearchProy(e.target.value)}
                style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', color: 'var(--text-primary)' }}
              />
            </div>
            <select value={filtroLt} onChange={e => setFiltroLt(e.target.value)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
              <option value="">Todas las Líneas de Trabajo</option>
              {catalogos.lineas_trabajo.map(lt => (
                <option key={lt.id} value={lt.id}>{lt.consecutivo}. {lt.nombre.slice(0, 60)}</option>
              ))}
            </select>
            <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
              <option value="TODOS">Todos los estados</option>
              <option value="CON_SM_Y_PN">Con SM y PN</option>
              <option value="SOLO_SM">Solo SM (sin PN)</option>
              <option value="SOLO_PN">Solo PN (sin SM)</option>
              <option value="SIN_RELACION">Sin SM ni PN</option>
            </select>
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
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredProyectos.map(p => (
                  <tr key={p.id_proyecto} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{p.consecutivo}</td>
                    <td style={{ padding: '8px', maxWidth: '340px' }}>
                      {p.nombre}
                      {!p.requiere_sm_pn && <span style={{ marginLeft: '6px', fontSize: '0.72rem', opacity: 0.7 }}>(No requiere SM/PN)</span>}
                    </td>
                    <td style={{ padding: '8px', fontSize: '0.78rem' }}>
                      {p.lineas_trabajo.map(lt => `LT ${lt.consecutivo}`).join(', ')}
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
                    <td style={{ padding: '8px', textAlign: 'right' }}>
                      <button type="button" onClick={() => openProyectoEditor(p)} style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.78rem' }}>
                        Editar Relaciones
                      </button>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 240px', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '6px 10px' }}>
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar sistema en cartera 2610K2H0001..."
                value={searchCartera}
                onChange={e => setSearchCartera(e.target.value)}
                style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', color: 'var(--text-primary)' }}
              />
            </div>
            <select value={filtroAccion} onChange={e => setFiltroAccion(e.target.value)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
              <option value="TODAS">Todas las vertientes</option>
              <option value="SIN_CLASIFICAR">Sin clasificar</option>
              <option value="NUEVO_SM">Nuevo SM</option>
              <option value="REEMPLAZO_SM">Reemplazo SM</option>
              <option value="MEJORA_SM">Mejora SM</option>
            </select>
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
                              style={{ marginTop: '4px', padding: '2px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--accent-primary)', cursor: 'pointer', fontSize: '0.73rem', fontWeight: 600 }}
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
                            <div style={{ color: '#3b82f6' }}>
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
                              ? <span style={{ color: '#f59e0b' }}>Pendiente de PN</span>
                              : <span style={{ opacity: 0.5 }}>Heredado / N/A</span>}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          <button type="button" onClick={() => openCarteraEditor(eq)} style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.78rem' }}>
                            Clasificar
                          </button>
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

      {/* SUBTAB 4: CONVENIOS */}
      {subTab === 'convenios' && (
        <div className="glass-card" style={{ padding: '20px', overflowX: 'auto' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>Convenios Vigentes 2026 y En Proceso</h3>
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
              {(conveniosData.convenios || []).map(c => (
                <tr key={c.id_convenio} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{c.folio}</td>
                  <td style={{ padding: '8px' }}>{c.tipo}</td>
                  <td style={{ padding: '8px' }}>{c.institucion}</td>
                  <td style={{ padding: '8px' }}>
                    <span style={{
                      padding: '2px 8px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600,
                      background: c.estatus === 'VIGENTE' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                      color: c.estatus === 'VIGENTE' ? '#10b981' : '#f59e0b'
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
                    <button type="button" onClick={() => openConvenioEditor(c)} style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '0.78rem' }}>
                      Ligar Proyectos
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL EDITOR DE PROYECTO */}
      {editingProy && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '680px', maxHeight: '85vh', overflowY: 'auto', padding: '24px', background: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Proyecto #{editingProy.consecutivo}: Relaciones (0..N)</h3>
              <button type="button" onClick={() => setEditingProy(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <p style={{ fontSize: '0.84rem', opacity: 0.85, marginTop: 0 }}>{editingProy.nombre}</p>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', fontSize: '0.85rem' }}>
              <input type="checkbox" checked={editRequiere} onChange={e => setEditRequiere(e.target.checked)} />
              Este proyecto requiere trazabilidad a SM / PN
            </label>

            <div style={{ marginBottom: '14px' }}>
              <strong style={{ fontSize: '0.84rem' }}>Sistemas de Medición Actuales (Ctrl+Click para múltiples):</strong>
              <select
                multiple
                value={editSistemasIds.map(String)}
                onChange={e => setEditSistemasIds(Array.from(e.target.selectedOptions, o => Number(o.value)))}
                style={{ width: '100%', height: '120px', marginTop: '6px', padding: '6px', borderRadius: '8px' }}
              >
                {catalogos.sistemas_maestros.map(s => (
                  <option key={s.id} value={s.id}>{s.clave} - {s.descripcion}</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <strong style={{ fontSize: '0.84rem' }}>Sistemas de Cartera 2610K2H0001 (Ctrl+Click para múltiples):</strong>
              <select
                multiple
                value={editCarteraIds.map(String)}
                onChange={e => setEditCarteraIds(Array.from(e.target.selectedOptions, o => Number(o.value)))}
                style={{ width: '100%', height: '100px', marginTop: '6px', padding: '6px', borderRadius: '8px' }}
              >
                {catalogos.cartera.map(c => (
                  <option key={c.id} value={c.id}>{c.consecutivo}. {c.nombre} [{c.tipo_accion}]</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <strong style={{ fontSize: '0.84rem' }}>Patrones Nacionales (PN) Directos (Ctrl+Click para múltiples):</strong>
              <select
                multiple
                value={editPatronesIds.map(String)}
                onChange={e => setEditPatronesIds(Array.from(e.target.selectedOptions, o => Number(o.value)))}
                style={{ width: '100%', height: '120px', marginTop: '6px', padding: '6px', borderRadius: '8px' }}
              >
                {catalogos.patrones_maestros.map(pt => (
                  <option key={pt.id} value={pt.id}>{pt.clave} - {pt.nombre}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setEditingProy(null)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-color)', cursor: 'pointer' }}>Cancelar</button>
              <button type="button" onClick={saveProyectoRelaciones} style={{ padding: '8px 14px', borderRadius: '8px', background: 'var(--accent-primary)', color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Save size={15} /> Guardar Relaciones
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CLASIFICADOR DE CARTERA */}
      {editingCartera && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '640px', maxHeight: '85vh', overflowY: 'auto', padding: '24px', background: 'var(--bg-card)' }}>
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
                      style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid rgba(59,130,246,0.4)', background: 'rgba(59,130,246,0.1)', color: '#3b82f6', cursor: 'pointer', fontSize: '0.74rem' }}
                    >
                      + {sg.clave} {sg.descripcion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginBottom: '14px' }}>
              <strong style={{ fontSize: '0.84rem' }}>Vertiente respecto a Sistemas de Medición actuales:</strong>
              <select value={carAccion} onChange={e => setCarAccion(e.target.value)} style={{ width: '100%', marginTop: '6px', padding: '8px', borderRadius: '8px' }}>
                <option value="SIN_CLASIFICAR">Sin clasificar</option>
                <option value="NUEVO_SM">Nuevo SM (crea capacidad nueva; sin SM actual)</option>
                <option value="REEMPLAZO_SM">Reemplazo de SM existente</option>
                <option value="MEJORA_SM">Mejora / Actualización de SM existente</option>
              </select>
            </div>

            {(carAccion === 'REEMPLAZO_SM' || carAccion === 'MEJORA_SM') && (
              <div style={{ marginBottom: '14px' }}>
                <strong style={{ fontSize: '0.84rem' }}>SM actual(es) que reemplaza o mejora:</strong>
                <select
                  multiple
                  value={carSistemasIds.map(String)}
                  onChange={e => setCarSistemasIds(Array.from(e.target.selectedOptions, o => Number(o.value)))}
                  style={{ width: '100%', height: '110px', marginTop: '6px', padding: '6px', borderRadius: '8px' }}
                >
                  {catalogos.sistemas_maestros.map(s => (
                    <option key={s.id} value={s.id}>{s.clave} - {s.descripcion}</option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ marginBottom: '14px' }}>
              <strong style={{ fontSize: '0.84rem' }}>PN Proyectado (opcional en Nuevo SM):</strong>
              <select
                multiple
                value={carPatronesIds.map(String)}
                onChange={e => setCarPatronesIds(Array.from(e.target.selectedOptions, o => Number(o.value)))}
                style={{ width: '100%', height: '110px', marginTop: '6px', padding: '6px', borderRadius: '8px' }}
              >
                {catalogos.patrones_maestros.map(pt => (
                  <option key={pt.id} value={pt.id}>{pt.clave} - {pt.nombre}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setEditingCartera(null)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-color)', cursor: 'pointer' }}>Cancelar</button>
              <button type="button" onClick={saveCarteraClasificacion} style={{ padding: '8px 14px', borderRadius: '8px', background: 'var(--accent-primary)', color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Save size={15} /> Guardar Clasificación
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL EDITOR DE CONVENIO */}
      {editingConvenio && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '640px', maxHeight: '85vh', overflowY: 'auto', padding: '24px', background: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Convenio {editingConvenio.folio}</h3>
              <button type="button" onClick={() => setEditingConvenio(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <p style={{ fontSize: '0.84rem', opacity: 0.85, marginTop: 0 }}>{editingConvenio.institucion}</p>

            <div style={{ marginBottom: '14px' }}>
              <strong style={{ fontSize: '0.84rem' }}>Proyectos vinculados (Ctrl+Click para múltiples):</strong>
              <select
                multiple
                value={convProyectosIds.map(String)}
                onChange={e => setConvProyectosIds(Array.from(e.target.selectedOptions, o => Number(o.value)))}
                style={{ width: '100%', height: '180px', marginTop: '6px', padding: '6px', borderRadius: '8px' }}
              >
                {(proyectosData.proyectos || []).map(p => (
                  <option key={p.id_proyecto} value={p.id_proyecto}>{p.consecutivo}. {p.nombre}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setEditingConvenio(null)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-color)', cursor: 'pointer' }}>Cancelar</button>
              <button type="button" onClick={saveConvenioRelaciones} style={{ padding: '8px 14px', borderRadius: '8px', background: 'var(--accent-primary)', color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Save size={15} /> Guardar Vínculos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
