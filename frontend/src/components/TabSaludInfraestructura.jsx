import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity, Wrench, Layers, AlertTriangle, Search, Plus, X, Save, Settings, History, Users
} from 'lucide-react';

export default function TabSaludInfraestructura({ apiBase, currentUser }) {
  const isAdmin = currentUser?.rol === 'ADMIN';
  const canEditGeneral = currentUser?.rol === 'ADMIN' || currentUser?.rol === 'AREA';
  const [subTab, setSubTab] = useState('resumen'); // resumen | equipos | composicion | servicios | bitacora | usuarios
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Datos principales
  const [resumen, setResumen] = useState(null);
  const [estatusList, setEstatusList] = useState([]);
  const [sistemasEstado, setSistemasEstado] = useState([]);
  const [patronesEstado, setPatronesEstado] = useState([]);
  const [serviciosAfectados, setServiciosAfectados] = useState([]);

  // Inventario paginado de equipos y accesorios/refacciones
  const [equiposPageData, setEquiposPageData] = useState({ total: 0, page: 1, page_size: 20, equipos: [] });
  const [eqTipoFiltro, setEqTipoFiltro] = useState('EQUIPO'); // 'EQUIPO' | 'ACCESORIO_REFACCION'
  const [eqSearch, setEqSearch] = useState('');
  const [eqEstatusFiltro, setEqEstatusFiltro] = useState('');
  const [eqPage, setEqPage] = useState(1);
  const [modalEqTipoFiltro, setModalEqTipoFiltro] = useState('TODOS'); // 'TODOS' | 'EQUIPO' | 'ACCESORIO_REFACCION'

  // Composición SM / PN
  const [compTipo, setCompTipo] = useState('SM'); // SM | PN
  const [compSearch, setCompSearch] = useState('');
  const [compAreaFiltro, setCompAreaFiltro] = useState('');
  const [compEstatusFiltro, setCompEstatusFiltro] = useState('');
  const [compUsoAdvertencias, setCompUsoAdvertencias] = useState([]);

  // Bitácora y Usuarios
  const [bitacoraData, setBitacoraData] = useState({ total: 0, page: 1, registros: [] });
  const [bitModulo, setBitModulo] = useState('');
  const [bitUser, setBitUser] = useState('');
  const [bitPage, setBitPage] = useState(1);

  const [usersList, setUsersList] = useState([]);
  const [editingUser, setEditingUser] = useState(null);
  const [resetPwdModal, setResetPwdModal] = useState(null);

  // Servicios afectados
  const [servSearch, setServSearch] = useState('');

  // Modal Equipo (Crear / Editar)
  const [editingEquipo, setEditingEquipo] = useState(null); // null | { isNew, ... }

  // Modal Composición & Estatus SM / PN (con buscador eficiente asíncrono de equipos y Asistente CIS)
  const [editingComp, setEditingComp] = useState(null); // { tipo: 'SM'|'PN', id, titulo, id_estatus, observaciones, cis_vinculados, equipos: [...] }
  const [compModalMode, setCompModalMode] = useState('equipos'); // 'equipos' | 'cis'
  const [modalEqQuery, setModalEqQuery] = useState('');
  const [modalEqResults, setModalEqResults] = useState([]);
  const [modalEqLoading, setModalEqLoading] = useState(false);

  // Asistente CIS -> Equipos (desde Equipos costeo_servicio.xlsx)
  const [cisSearchQuery, setCisSearchQuery] = useState('');
  const [cisSearchResults, setCisSearchResults] = useState([]);
  const [selectedCisList, setSelectedCisList] = useState([]);
  const [cisSugerencias, setCisSugerencias] = useState({ equipos: [], inconsistencias: [] });
  const [cisLoading, setCisLoading] = useState(false);

  // Modal Condición de Servicio (CIS)
  const [editingCondicion, setEditingCondicion] = useState(null);

  // Modal Catálogo de Estatus
  const [editingEstatus, setEditingEstatus] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchCore = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [resRes, estRes, smRes, pnRes, srvRes] = await Promise.all([
        fetch(`${apiBase}/salud/resumen-gerencial`),
        fetch(`${apiBase}/salud/estatus`),
        fetch(`${apiBase}/salud/sistemas-estado`),
        fetch(`${apiBase}/salud/patrones-estado`),
        fetch(`${apiBase}/salud/servicios-afectados`)
      ]);
      if (resRes.ok) setResumen(await resRes.json());
      if (estRes.ok) {
        const d = await estRes.json();
        setEstatusList(d.estatus || []);
      }
      if (smRes.ok) {
        const d = await smRes.json();
        setSistemasEstado(d.sistemas || []);
      }
      if (pnRes.ok) {
        const d = await pnRes.json();
        setPatronesEstado(d.patrones || []);
      }
      if (srvRes.ok) {
        const d = await srvRes.json();
        setServiciosAfectados(d.servicios || []);
      }
    } catch (e) {
      setError(`Error cargando Salud e Infraestructura: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  const fetchEquipos = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: eqPage, page_size: 20, tipo_elemento: eqTipoFiltro });
      if (eqSearch.trim()) params.set('search', eqSearch.trim());
      if (eqEstatusFiltro) params.set('estatus_id', eqEstatusFiltro);
      const res = await fetch(`${apiBase}/salud/equipos?${params.toString()}`);
      if (res.ok) setEquiposPageData(await res.json());
    } catch (e) {
      setError(e.message);
    }
  }, [apiBase, eqPage, eqSearch, eqEstatusFiltro, eqTipoFiltro]);

  useEffect(() => {
    fetchCore();
  }, [fetchCore]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchEquipos();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchEquipos]);

  // Búsqueda asíncrona con debounce para asignar equipos en el modal SM/PN (soporta miles de equipos)
  useEffect(() => {
    if (!editingComp) return;
    const timer = setTimeout(async () => {
      setModalEqLoading(true);
      try {
        const params = new URLSearchParams({ page: 1, page_size: 20 });
        if (modalEqQuery.trim()) params.set('search', modalEqQuery.trim());
        if (modalEqTipoFiltro !== 'TODOS') params.set('tipo_elemento', modalEqTipoFiltro);
        const res = await fetch(`${apiBase}/salud/equipos?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setModalEqResults(data.equipos || []);
        }
      } catch {
      } finally {
        setModalEqLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [apiBase, editingComp, modalEqQuery, modalEqTipoFiltro]);

  // Búsqueda asíncrona de CIS con equipos en costeo
  useEffect(() => {
    if (!editingComp || compModalMode !== 'cis') return;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ page: 1, page_size: 20 });
        if (cisSearchQuery.trim()) params.set('search', cisSearchQuery.trim());
        const res = await fetch(`${apiBase}/salud/costeo-servicio/cis?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setCisSearchResults(data.servicios || []);
        }
      } catch {}
    }, 250);
    return () => clearTimeout(timer);
  }, [apiBase, editingComp, compModalMode, cisSearchQuery]);

  const consultarEquiposDesdeCis = async (cisArr) => {
    if (!editingComp || !cisArr.length) {
      setCisSugerencias({ equipos: [], inconsistencias: [] });
      return;
    }
    setCisLoading(true);
    try {
      const res = await fetch(`${apiBase}/salud/costeo-servicio/sugerir-equipos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cis_list: cisArr,
          target_tipo: editingComp.tipo,
          target_id: editingComp.id
        })
      });
      if (res.ok) {
        setCisSugerencias(await res.json());
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setCisLoading(false);
    }
  };

  useEffect(() => {
    if (!editingComp) {
      setCompUsoAdvertencias([]);
      return;
    }
    const eqIds = (editingComp.equipos || []).map(e => e.id_equipo);
    if (eqIds.length === 0) {
      setCompUsoAdvertencias([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiBase}/salud/equipos/uso-areas`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            equipos_ids: eqIds,
            target_division: editingComp.direccion || '',
            target_tipo: editingComp.tipo,
            target_id: editingComp.id
          })
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setCompUsoAdvertencias(data.advertencias || []);
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [apiBase, editingComp]);

  const fetchBitacora = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: bitPage, page_size: 25 });
      if (bitModulo) params.set('modulo', bitModulo);
      if (bitUser.trim()) params.set('username', bitUser.trim());
      const res = await fetch(`${apiBase}/salud/bitacora?${params.toString()}`);
      if (res.ok) setBitacoraData(await res.json());
    } catch {}
  }, [apiBase, bitPage, bitModulo, bitUser]);

  const fetchUsers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await fetch(`${apiBase}/auth/users`);
      if (res.ok) {
        const data = await res.json();
        setUsersList(data.users || []);
      }
    } catch {}
  }, [apiBase, isAdmin]);

  useEffect(() => {
    if (subTab === 'bitacora') fetchBitacora();
    if (subTab === 'usuarios') fetchUsers();
  }, [subTab, fetchBitacora, fetchUsers]);

  const defaultEstatusId = estatusList[0]?.id_estatus || 1;

  const saveEquipo = async () => {
    if (!editingEquipo) return;
    try {
      const isNew = editingEquipo.isNew;
      const url = isNew ? `${apiBase}/salud/equipos` : `${apiBase}/salud/equipos/${editingEquipo.id_equipo}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingEquipo)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (isNew && editingComp && data.id_equipo) {
          setEditingComp(prev => prev ? {
            ...prev,
            equipos: [
              ...prev.equipos,
              {
                id_equipo: data.id_equipo,
                no_inventario: data.no_inventario || editingEquipo.no_inventario || '',
                tipo_elemento: data.tipo_elemento || editingEquipo.tipo_elemento || 'EQUIPO',
                descripcion: editingEquipo.descripcion,
                marca: editingEquipo.marca || '',
                modelo: editingEquipo.modelo || '',
                es_critico: true
              }
            ]
          } : prev);
        }
        setEditingEquipo(null);
        const isAcc = editingEquipo.tipo_elemento === 'ACCESORIO_REFACCION';
        showToast(isNew ? (isAcc ? 'Accesorio/Refacción registrado' : 'Equipo registrado') : (isAcc ? 'Accesorio/Refacción actualizado' : 'Equipo actualizado'));
        fetchEquipos();
        fetchCore();
      } else {
        setError(data.error || 'Error guardando equipo');
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const saveComposicion = async () => {
    if (!editingComp) return;
    try {
      const url = editingComp.tipo === 'SM'
        ? `${apiBase}/salud/sistemas/${editingComp.id}/estado`
        : `${apiBase}/salud/patrones/${editingComp.id}/estado`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_estatus: editingComp.id_estatus,
          observaciones: editingComp.observaciones,
          equipos: editingComp.equipos.map(e => ({ id_equipo: e.id_equipo, es_critico: e.es_critico }))
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingComp(null);
        showToast('Estatus y composición guardados');
        fetchCore();
        fetchEquipos();
      } else {
        setError(data.error || 'Error guardando composición');
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const saveCondicion = async () => {
    if (!editingCondicion) return;
    try {
      const res = await fetch(`${apiBase}/salud/servicios-condicion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingCondicion)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingCondicion(null);
        showToast('Condición de servicio guardada');
        fetchCore();
      } else {
        setError(data.error || 'Error guardando condición');
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const saveEstatusCatalogo = async () => {
    if (!editingEstatus) return;
    try {
      const isNew = editingEstatus.isNew;
      const url = isNew ? `${apiBase}/salud/estatus` : `${apiBase}/salud/estatus/${editingEstatus.id_estatus}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingEstatus)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingEstatus(null);
        showToast('Catálogo de estatus actualizado');
        fetchCore();
        fetchEquipos();
      } else {
        setError(data.error || 'Error guardando estatus');
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const handleSyncEquiposExcel = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/salud/equipos/importar-excel`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Equipos sincronizados: ${data.stats?.insertados || 0} nuevos, ${data.stats?.actualizados || 0} actualizados.`);
        fetchEquipos();
        fetchCore();
      } else {
        setError(data.error || 'Error sincronizando Equipos costeo.xlsx');
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const renderEstatusBadge = (est) => {
    if (!est) return null;
    const color = est.color_hex || '#64748b';
    return (
      <span style={{
        padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600,
        color, background: `${color}22`, border: `1px solid ${color}44`
      }}>
        {est.nombre}
      </span>
    );
  };

  const totales = resumen?.totales || {};
  const compRaw = compTipo === 'SM' ? sistemasEstado : patronesEstado;
  const compAreasDisponibles = Array.from(
    new Map(
      compRaw
        .filter(x => x.direccion)
        .map(x => [String(x.direccion), x.nombre_direccion ? `${x.direccion} - ${x.nombre_direccion}` : String(x.direccion)])
    ).entries()
  ).sort((a, b) => a[0].localeCompare(b[0]));

  const compList = compRaw.filter(item => {
    if (compAreaFiltro && String(item.direccion || '') !== String(compAreaFiltro)) return false;
    if (compEstatusFiltro && String(item.effective_estatus?.id_estatus || '') !== String(compEstatusFiltro)) return false;
    if (!compSearch.trim()) return true;
    const q = compSearch.toLowerCase();
    const txt = `${item.clave || ''} ${item.descripcion || item.nombre || ''}`.toLowerCase();
    return txt.includes(q);
  });

  const filteredServicios = serviciosAfectados.filter(s => {
    if (!servSearch.trim()) return true;
    const q = servSearch.toLowerCase();
    return s.cis.toLowerCase().includes(q) || s.origen_nombre.toLowerCase().includes(q) || s.nombre_lab.toLowerCase().includes(q);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Barra superior */}
      <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'resumen', label: 'Resumen Gerencial', icon: Activity },
            { id: 'equipos', label: 'Equipos y Accesorios', icon: Wrench },
            { id: 'composicion', label: 'Composición SM & PN', icon: Layers },
            { id: 'servicios', label: `Servicios Afectados (${serviciosAfectados.length})`, icon: AlertTriangle },
            { id: 'bitacora', label: 'Bitácora', icon: History },
            ...(isAdmin ? [{ id: 'usuarios', label: 'Usuarios', icon: Users }] : [])
          ].map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`est-tab-btn ${subTab === t.id ? 'active' : ''}`}
              >
                <Icon size={16} />
                {t.label}
              </button>
            );
          })}
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setEditingEstatus({ isNew: true, codigo: '', nombre: '', color_hex: '#0284c7', es_problema: false, orden: estatusList.length + 1, estatus_password: '' })}
            className="est-btn-secondary"
          >
            <Settings size={15} />
            Catálogo de Estatus
          </button>
        )}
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

      {/* SUBTAB 1: RESUMEN GERENCIAL */}
      {subTab === 'resumen' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Patrones Nacionales (PN)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '4px' }}>
                {totales.pn?.total || 0} PN
              </div>
              <div style={{ fontSize: '0.76rem', color: (totales.pn?.con_problema || 0) > 0 ? '#dc2626' : '#16a34a', fontWeight: 600 }}>
                {totales.pn?.con_problema || 0} con problema
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Sistemas de Medición (SM)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '4px' }}>
                {totales.sm?.total || 0} SM
              </div>
              <div style={{ fontSize: '0.76rem', color: (totales.sm?.con_problema || 0) > 0 ? '#dc2626' : '#16a34a', fontWeight: 600 }}>
                {totales.sm?.con_problema || 0} con problema
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Equipos Registrados</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '4px' }}>
                {totales.equipos?.total || 0} Equipos
              </div>
              <div style={{ fontSize: '0.76rem', color: (totales.equipos?.con_problema || 0) > 0 ? '#d97706' : '#16a34a', fontWeight: 600 }}>
                {totales.equipos?.con_problema || 0} con problema
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.78rem', opacity: 0.75 }}>Servicios Afectados (CIS)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '4px' }}>
                {totales.servicios_afectados?.total || 0} CIS
              </div>
              <div style={{ fontSize: '0.75rem', opacity: 0.75 }}>
                {totales.servicios_afectados?.suspendidos || 0} suspendidos &bull; {totales.servicios_afectados?.con_condicion || 0} con condición
              </div>
            </div>
          </div>

          <div className="glass-card" style={{ padding: '20px', overflowX: 'auto' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>Resumen por Área / Dirección</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Área / División</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>PN con problema</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>SM con problema</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Servicios (CIS) afectados</th>
                </tr>
              </thead>
              <tbody>
                {(resumen?.por_area || []).length === 0 ? (
                  <tr><td colSpan={4} style={{ padding: '12px', opacity: 0.6 }}>Sin áreas con problemas reportados.</td></tr>
                ) : (resumen?.por_area || []).map((a, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px' }}><strong>{a.division}</strong> &bull; {a.nombre_division}</td>
                    <td style={{ padding: '8px', textAlign: 'center', fontWeight: 600 }}>{a.pn_problema}</td>
                    <td style={{ padding: '8px', textAlign: 'center', fontWeight: 600 }}>{a.sm_problema}</td>
                    <td style={{ padding: '8px', textAlign: 'center', fontWeight: 600 }}>{a.servicios_afectados}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="glass-card" style={{ padding: '20px', overflowX: 'auto' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>Resumen por Laboratorio</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Área</th>
                  <th style={{ padding: '8px' }}>Laboratorio</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>PN problema</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>SM problema</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>CIS afectados</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Suspendidos</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Con condición</th>
                </tr>
              </thead>
              <tbody>
                {(resumen?.por_laboratorio || []).length === 0 ? (
                  <tr><td colSpan={7} style={{ padding: '12px', opacity: 0.6 }}>Sin laboratorios con servicios afectados.</td></tr>
                ) : (resumen?.por_laboratorio || []).map((lb, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px' }}>{lb.division}</td>
                    <td style={{ padding: '8px' }}><strong>{lb.laboratorio}</strong> &bull; {lb.nombre_lab}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>{lb.pn_problema}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>{lb.sm_problema}</td>
                    <td style={{ padding: '8px', textAlign: 'center', fontWeight: 600 }}>{lb.servicios_afectados}</td>
                    <td style={{ padding: '8px', textAlign: 'center', color: '#dc2626' }}>{lb.suspendidos}</td>
                    <td style={{ padding: '8px', textAlign: 'center', color: '#d97706' }}>{lb.con_condicion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="glass-card" style={{ padding: '20px' }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '0.95rem' }}>Catálogo de Estatus Configurados</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              {estatusList.map(est => (
                <button
                  key={est.id_estatus}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => isAdmin && setEditingEstatus({ isNew: false, ...est, estatus_password: '' })}
                  className="est-btn-secondary"
                  style={{ gap: '8px' }}
                >
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: est.color_hex }} />
                  <span>{est.nombre} ({est.codigo})</span>
                  {est.es_problema && <span style={{ fontSize: '0.7rem', color: '#d97706' }}>[Problema]</span>}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* SUBTAB 2: INVENTARIO PAGINADO DE EQUIPOS */}
      {subTab === 'equipos' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          {/* Pestañas internas para no saturar la barra superior */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px', paddingBottom: '12px', borderBottom: '1px solid var(--border-color)' }}>
            <button
              type="button"
              onClick={() => { setEqPage(1); setEqTipoFiltro('EQUIPO'); }}
              className={`est-tab-btn ${eqTipoFiltro === 'EQUIPO' ? 'active' : ''}`}
            >
              <Wrench size={15} />
              Equipos Inventariados
            </button>
            <button
              type="button"
              onClick={() => { setEqPage(1); setEqTipoFiltro('ACCESORIO_REFACCION'); }}
              className={`est-tab-btn ${eqTipoFiltro === 'ACCESORIO_REFACCION' ? 'active' : ''}`}
            >
              <Layers size={15} />
              Accesorios y Refacciones
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px', alignItems: 'center' }}>
            <div className="est-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder={eqTipoFiltro === 'ACCESORIO_REFACCION'
                  ? 'Buscar por Clave AR, descripción, marca, modelo, serie...'
                  : 'Buscar por No. Inventario, ID, descripción, marca, modelo, serie...'}
                value={eqSearch}
                onChange={e => { setEqPage(1); setEqSearch(e.target.value); }}
              />
            </div>
            <select value={eqEstatusFiltro} onChange={e => { setEqPage(1); setEqEstatusFiltro(e.target.value); }} className="est-select">
              <option value="">Todos los estatus</option>
              {estatusList.map(est => (
                <option key={est.id_estatus} value={est.id_estatus}>{est.nombre}</option>
              ))}
            </select>
            {eqTipoFiltro === 'EQUIPO' && (
              <button
                type="button"
                onClick={handleSyncEquiposExcel}
                className="est-btn-secondary"
                disabled={loading}
              >
                Sincronizar Equipos Excel
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditingEquipo({
                isNew: true, id_equipo: '', no_inventario: '', tipo_elemento: eqTipoFiltro, descripcion: '', marca: '', modelo: '',
                numero_serie: '', id_resguardo: '', nombre_resguardo: '',
                id_estatus: defaultEstatusId, observaciones: ''
              })}
              className="est-btn-primary"
            >
              <Plus size={15} /> {eqTipoFiltro === 'ACCESORIO_REFACCION' ? 'Nuevo Accesorio / Refacción' : 'Nuevo Equipo'}
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>{eqTipoFiltro === 'ACCESORIO_REFACCION' ? 'Clave Distintiva' : 'No. Inventario / ID'}</th>
                  <th style={{ padding: '8px' }}>Descripción</th>
                  <th style={{ padding: '8px' }}>Marca / Modelo</th>
                  <th style={{ padding: '8px' }}>Serie</th>
                  <th style={{ padding: '8px' }}>Resguardo</th>
                  <th style={{ padding: '8px' }}>Estatus</th>
                  <th style={{ padding: '8px' }}>SM / PN</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {(equiposPageData.equipos || []).length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '18px', textAlign: 'center', opacity: 0.65 }}>
                      {eqTipoFiltro === 'ACCESORIO_REFACCION'
                        ? 'No hay accesorios o refacciones registrados con los filtros actuales.'
                        : 'No se encontraron equipos con los filtros actuales.'}
                    </td>
                  </tr>
                ) : (equiposPageData.equipos || []).map(eq => {
                  const isAcc = eq.tipo_elemento === 'ACCESORIO_REFACCION';
                  const claveVisual = eq.no_inventario || (isAcc ? `AR-${String(eq.id_equipo).padStart(4, '0')}` : `#${eq.id_equipo}`);
                  return (
                    <tr key={eq.id_equipo} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px', fontWeight: 700, fontFamily: 'monospace', fontSize: '0.78rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span>{claveVisual}</span>
                          {isAcc && (
                            <span style={{ fontFamily: 'sans-serif', fontSize: '0.67rem', padding: '1px 6px', borderRadius: '999px', background: 'rgba(124, 58, 237, 0.14)', color: '#7c3aed', border: '1px solid rgba(124, 58, 237, 0.3)', fontWeight: 700 }}>
                              Acc./Ref.
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '8px', maxWidth: '280px' }}>
                        <div>{eq.descripcion}</div>
                        {eq.observaciones && <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{eq.observaciones}</div>}
                      </td>
                      <td style={{ padding: '8px' }}>{[eq.marca, eq.modelo].filter(Boolean).join(' ') || '—'}</td>
                      <td style={{ padding: '8px', fontFamily: 'monospace', fontSize: '0.78rem' }}>{eq.numero_serie || '—'}</td>
                      <td style={{ padding: '8px', fontSize: '0.78rem' }}>
                        {eq.id_resguardo ? `#${eq.id_resguardo} ` : ''}{eq.nombre_resguardo || '—'}
                      </td>
                      <td style={{ padding: '8px' }}>
                        {renderEstatusBadge({ nombre: eq.estatus_nombre, color_hex: eq.estatus_color })}
                      </td>
                      <td style={{ padding: '8px', fontSize: '0.74rem' }}>
                        {eq.sistemas_asignados.map((s, i) => <div key={`s-${i}`}>&bull; SM: {s.nombre}</div>)}
                        {eq.patrones_asignados.map((p, i) => <div key={`p-${i}`}>&bull; PN: {p.clave}</div>)}
                        {eq.sistemas_asignados.length === 0 && eq.patrones_asignados.length === 0 && <span style={{ opacity: 0.5 }}>Sin asignar</span>}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right' }}>
                        <button type="button" onClick={() => setEditingEquipo({ isNew: false, tipo_elemento: 'EQUIPO', ...eq })} className="est-btn-secondary">
                          Editar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', fontSize: '0.8rem' }}>
            <span>Total: <strong>{equiposPageData.total}</strong> {eqTipoFiltro === 'ACCESORIO_REFACCION' ? 'accesorios y refacciones' : 'equipos'}</span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button type="button" disabled={eqPage <= 1} onClick={() => setEqPage(p => Math.max(1, p - 1))} className="est-btn-secondary">Anterior</button>
              <span>Página {eqPage}</span>
              <button type="button" disabled={eqPage * 20 >= equiposPageData.total} onClick={() => setEqPage(p => p + 1)} className="est-btn-secondary">Siguiente</button>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: COMPOSICIÓN Y ESTATUS DE SM Y PN */}
      {subTab === 'composicion' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px', alignItems: 'center' }}>
            <button type="button" onClick={() => setCompTipo('SM')} className={`est-tab-btn ${compTipo === 'SM' ? 'active' : ''}`}>
              Sistemas de Medición ({sistemasEstado.length})
            </button>
            <button type="button" onClick={() => setCompTipo('PN')} className={`est-tab-btn ${compTipo === 'PN' ? 'active' : ''}`}>
              Patrones Nacionales ({patronesEstado.length})
            </button>
            <div className="est-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder={`Buscar ${compTipo}...`}
                value={compSearch}
                onChange={e => setCompSearch(e.target.value)}
              />
            </div>
            <select value={compAreaFiltro} onChange={e => setCompAreaFiltro(e.target.value)} className="est-select">
              <option value="">Todas las Áreas</option>
              {compAreasDisponibles.map(([cod, label]) => (
                <option key={cod} value={cod}>{label}</option>
              ))}
            </select>
            <select value={compEstatusFiltro} onChange={e => setCompEstatusFiltro(e.target.value)} className="est-select">
              <option value="">Todos los estatus</option>
              {estatusList.map(est => (
                <option key={est.id_estatus} value={est.id_estatus}>{est.nombre}</option>
              ))}
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Clave / ID</th>
                  <th style={{ padding: '8px' }}>Área</th>
                  <th style={{ padding: '8px' }}>Nombre / Descripción</th>
                  <th style={{ padding: '8px' }}>Estatus Efectivo</th>
                  <th style={{ padding: '8px' }}>Equipos asignados</th>
                  <th style={{ padding: '8px' }}>Observaciones</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {compList.map(item => {
                  const idVal = compTipo === 'SM' ? item.id_sm : item.id_patron;
                  const titulo = compTipo === 'SM' ? item.descripcion : item.nombre;
                  return (
                    <tr key={idVal} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px', fontWeight: 600 }}>{item.clave || `#${idVal}`}</td>
                      <td style={{ padding: '8px', fontSize: '0.78rem' }}>{item.direccion || '—'}</td>
                      <td style={{ padding: '8px', maxWidth: '340px' }}>{titulo}</td>
                      <td style={{ padding: '8px' }}>
                        {renderEstatusBadge(item.effective_estatus)}
                        {item.equipos_con_problema > 0 && (
                          <div style={{ fontSize: '0.72rem', color: '#d97706', marginTop: '2px' }}>
                            {item.equipos_con_problema} equipo(s) con problema
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '8px', fontSize: '0.76rem' }}>
                        {item.equipos.length === 0 ? (
                          <span style={{ opacity: 0.5 }}>0 equipos</span>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {item.equipos.map((e, i) => {
                              const isAcc = e.tipo_elemento === 'ACCESORIO_REFACCION';
                              const accentColor = e.estatus?.color_hex || (isAcc ? '#7c3aed' : '#2563eb');
                              const marcaModelo = [e.marca, e.modelo].filter(Boolean).join(' ');
                              const textoEquipo = [e.descripcion, marcaModelo].filter(Boolean).join(' · ');
                              const claveBadge = e.no_inventario || (isAcc ? `AR-${String(e.id_equipo).padStart(4, '0')}` : 'Sin inv.');
                              return (
                                <div
                                  key={e.id_equipo ?? i}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '3px 7px',
                                    borderRadius: '6px',
                                    borderLeft: `3px solid ${accentColor}`,
                                    background: `${accentColor}12`
                                  }}
                                  title={e.estatus?.nombre ? `Estatus: ${e.estatus.nombre}` : undefined}
                                >
                                  <span
                                    style={{
                                      fontFamily: 'monospace',
                                      fontWeight: 700,
                                      fontSize: '0.72rem',
                                      padding: '1px 6px',
                                      borderRadius: '999px',
                                      background: `${accentColor}22`,
                                      color: accentColor,
                                      whiteSpace: 'nowrap'
                                    }}
                                  >
                                    {claveBadge}
                                  </span>
                                  {isAcc && (
                                    <span style={{ fontSize: '0.65rem', padding: '1px 5px', borderRadius: '999px', background: 'rgba(124, 58, 237, 0.14)', color: '#7c3aed', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                      Acc./Ref.
                                    </span>
                                  )}
                                  <span>{textoEquipo}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '8px', fontSize: '0.76rem', maxWidth: '240px' }}>{item.observaciones || '—'}</td>
                      <td style={{ padding: '8px', textAlign: 'right' }}>
                        {item.puede_editar ? (
                          <button
                            type="button"
                            onClick={() => {
                              setModalEqQuery('');
                              setCompModalMode('equipos');
                              setCisSearchQuery('');
                              setSelectedCisList([]);
                              setCisSugerencias({ equipos: [], inconsistencias: [] });
                              setEditingComp({
                                tipo: compTipo,
                                id: idVal,
                                direccion: item.direccion || '',
                                titulo: `${item.clave || ''} ${titulo}`,
                                id_estatus: item.own_estatus?.id_estatus || defaultEstatusId,
                                observaciones: item.observaciones || '',
                                cis_vinculados: item.cis_vinculados || [],
                                equipos: item.equipos.map(e => ({
                                  id_equipo: e.id_equipo,
                                  no_inventario: e.no_inventario,
                                  tipo_elemento: e.tipo_elemento || 'EQUIPO',
                                  descripcion: e.descripcion,
                                  marca: e.marca,
                                  modelo: e.modelo,
                                  es_critico: e.es_critico
                                }))
                              });
                            }}
                            className="est-btn-secondary"
                          >
                            Estatus y Equipos
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Solo lectura</span>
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

      {/* SUBTAB 4: SERVICIOS AFECTADOS (CIS) */}
      {subTab === 'servicios' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div className="est-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar servicio afectado por CIS, laboratorio o SM/PN..."
                value={servSearch}
                onChange={e => setServSearch(e.target.value)}
              />
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>CIS</th>
                  <th style={{ padding: '8px' }}>Área / Lab</th>
                  <th style={{ padding: '8px' }}>Origen del fallo</th>
                  <th style={{ padding: '8px' }}>Estatus Servicio</th>
                  <th style={{ padding: '8px' }}>Condiciones operativas</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredServicios.length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: '14px', opacity: 0.6 }}>No hay servicios afectados con los estatus actuales.</td></tr>
                ) : filteredServicios.map((srv, idx) => {
                  const cond = srv.condicion;
                  return (
                    <tr key={`${srv.cis}-${srv.origen_tipo}-${srv.origen_id}-${idx}`} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px', fontWeight: 700, fontFamily: 'monospace' }}>{srv.cis}</td>
                      <td style={{ padding: '8px', fontSize: '0.78rem' }}>{srv.division} / {srv.nombre_lab}</td>
                      <td style={{ padding: '8px', fontSize: '0.78rem' }}>
                        <strong>{srv.origen_tipo}:</strong> {srv.origen_nombre}
                        <div style={{ marginTop: '2px' }}>{renderEstatusBadge(srv.origen_estatus)}</div>
                      </td>
                      <td style={{ padding: '8px' }}>
                        {cond ? (
                          <span style={{
                            padding: '3px 8px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600,
                            background: cond.estatus_servicio === 'SUSPENDIDO' ? 'rgba(220,38,38,0.15)' : 'rgba(217,119,6,0.15)',
                            color: cond.estatus_servicio === 'SUSPENDIDO' ? '#dc2626' : '#d97706'
                          }}>
                            {cond.estatus_servicio}
                          </span>
                        ) : <span style={{ opacity: 0.5 }}>Sin definir</span>}
                      </td>
                      <td style={{ padding: '8px', fontSize: '0.76rem' }}>
                        {cond ? (
                          <div>
                            {cond.por_sustitucion_equipo && <div>&bull; Sustitución de equipo</div>}
                            {cond.aumento_incertidumbre && <div>&bull; Aumento de incertidumbre</div>}
                            {cond.incremento_tiempo && <div>&bull; Incremento de tiempo</div>}
                            {cond.otra_condicion && <div>&bull; {cond.otra_condicion}</div>}
                            {cond.observaciones && <div style={{ opacity: 0.75 }}>{cond.observaciones}</div>}
                          </div>
                        ) : '—'}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setEditingCondicion({
                            cis: srv.cis,
                            origen_tipo: srv.origen_tipo,
                            origen_id: srv.origen_id,
                            origen_nombre: srv.origen_nombre,
                            estatus_servicio: cond?.estatus_servicio || 'CON_CONDICION',
                            por_sustitucion_equipo: cond?.por_sustitucion_equipo || false,
                            aumento_incertidumbre: cond?.aumento_incertidumbre || false,
                            incremento_tiempo: cond?.incremento_tiempo || false,
                            otra_condicion: cond?.otra_condicion || '',
                            observaciones: cond?.observaciones || ''
                          })}
                          className="est-btn-secondary"
                        >
                          Definir Condición
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 5: BITÁCORA DE CAMBIOS */}
      {subTab === 'bitacora' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div className="est-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Filtrar por usuario..."
                value={bitUser}
                onChange={e => { setBitPage(1); setBitUser(e.target.value); }}
              />
            </div>
            <select value={bitModulo} onChange={e => { setBitPage(1); setBitModulo(e.target.value); }} className="est-select">
              <option value="">Todos los módulos</option>
              <option value="EQUIPO">Equipos</option>
              <option value="SM">Sistemas de Medición (SM)</option>
              <option value="PN">Patrones Nacionales (PN)</option>
              <option value="SERVICIO_CONDICION">Condiciones CIS</option>
              <option value="ESTATUS_CATALOGO">Catálogo de Estatus</option>
              <option value="USUARIO">Usuarios</option>
              <option value="ESTRATEGIA_PROYECTO">Estrategia Proyectos</option>
              <option value="ESTRATEGIA_CARTERA">Estrategia Cartera</option>
              <option value="ESTRATEGIA_CONVENIO">Estrategia Convenios</option>
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Fecha</th>
                  <th style={{ padding: '8px' }}>Usuario (Rol / Área)</th>
                  <th style={{ padding: '8px' }}>Módulo</th>
                  <th style={{ padding: '8px' }}>Acción</th>
                  <th style={{ padding: '8px' }}>Entidad</th>
                  <th style={{ padding: '8px' }}>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {(bitacoraData.registros || []).length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: '12px', opacity: 0.6 }}>Sin registros de cambios aún.</td></tr>
                ) : (bitacoraData.registros || []).map(b => (
                  <tr key={b.id_bitacora} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px', whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: '0.75rem' }}>{b.fecha_hora}</td>
                    <td style={{ padding: '8px' }}><strong>{b.username}</strong> ({b.rol}{b.division ? ` · ${b.division}` : ''})</td>
                    <td style={{ padding: '8px' }}>{b.modulo}</td>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{b.accion}</td>
                    <td style={{ padding: '8px', fontFamily: 'monospace' }}>{b.entidad_id}</td>
                    <td style={{ padding: '8px', fontSize: '0.74rem', maxWidth: '300px', wordBreak: 'break-word' }}>{b.detalle_nuevo || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', fontSize: '0.8rem' }}>
            <span>Total: <strong>{bitacoraData.total}</strong> eventos</span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button type="button" disabled={bitPage <= 1} onClick={() => setBitPage(p => Math.max(1, p - 1))} className="est-btn-secondary">Anterior</button>
              <span>Página {bitPage}</span>
              <button type="button" disabled={bitPage * 25 >= bitacoraData.total} onClick={() => setBitPage(p => p + 1)} className="est-btn-secondary">Siguiente</button>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 6: ADMINISTRACIÓN DE USUARIOS (SOLO ADMIN) */}
      {subTab === 'usuarios' && isAdmin && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '1rem' }}>Usuarios y Permisos por Área (3 dígitos o centena como 700)</h3>
            <button
              type="button"
              onClick={() => setEditingUser({ isNew: true, username: '', nombre: '', password: '', rol: 'AREA', division: '', activo: true })}
              className="est-btn-primary"
            >
              <Plus size={15} /> Nuevo Usuario
            </button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Usuario</th>
                  <th style={{ padding: '8px' }}>Nombre</th>
                  <th style={{ padding: '8px' }}>Rol</th>
                  <th style={{ padding: '8px' }}>Área / División</th>
                  <th style={{ padding: '8px' }}>Estado</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usersList.map(u => (
                  <tr key={u.id_usuario} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '8px', fontWeight: 700 }}>{u.username}</td>
                    <td style={{ padding: '8px' }}>{u.nombre}</td>
                    <td style={{ padding: '8px' }}>{u.rol}</td>
                    <td style={{ padding: '8px' }}>{u.division || 'Todas / N/A'}</td>
                    <td style={{ padding: '8px' }}>{u.activo ? 'Activo' : 'Inactivo'}</td>
                    <td style={{ padding: '8px', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                      <button type="button" onClick={() => setEditingUser({ isNew: false, ...u })} className="est-btn-secondary">Editar</button>
                      <button type="button" onClick={() => setResetPwdModal({ id_usuario: u.id_usuario, username: u.username, new_password: '' })} className="est-btn-secondary">Resetear Clave</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL EQUIPO / ACCESORIO */}
      {editingEquipo && (
        <div className="est-modal-backdrop" style={{ zIndex: 1100 }}>
          <div className="est-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>
                {editingEquipo.isNew
                  ? (editingEquipo.tipo_elemento === 'ACCESORIO_REFACCION' ? 'Nuevo Accesorio / Refacción' : 'Nuevo Equipo')
                  : `${editingEquipo.tipo_elemento === 'ACCESORIO_REFACCION' ? 'Accesorio / Refacción' : 'Equipo'} #${editingEquipo.id_equipo}`}
              </h3>
              <button type="button" onClick={() => setEditingEquipo(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Tipo de Elemento</label>
                <select
                  value={editingEquipo.tipo_elemento || 'EQUIPO'}
                  onChange={e => setEditingEquipo({ ...editingEquipo, tipo_elemento: e.target.value })}
                  className="est-select"
                  style={{ width: '100%', marginTop: '4px' }}
                >
                  <option value="EQUIPO">Equipo Inventariado</option>
                  <option value="ACCESORIO_REFACCION">Accesorio / Refacción (sin inventario)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  {editingEquipo.tipo_elemento === 'ACCESORIO_REFACCION' ? 'Clave Distintiva (AR-XXXX)' : 'No. Inventario'}
                </label>
                <input
                  type="text"
                  placeholder={editingEquipo.tipo_elemento === 'ACCESORIO_REFACCION' ? 'Auto: AR-XXXX si se deja vacío' : ''}
                  value={editingEquipo.no_inventario || ''}
                  onChange={e => setEditingEquipo({ ...editingEquipo, no_inventario: e.target.value })}
                  className="est-select"
                  style={{ width: '100%', marginTop: '4px' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Estatus</label>
                <select value={editingEquipo.id_estatus} onChange={e => setEditingEquipo({ ...editingEquipo, id_estatus: Number(e.target.value) })} className="est-select" style={{ width: '100%', marginTop: '4px' }}>
                  {estatusList.map(est => <option key={est.id_estatus} value={est.id_estatus}>{est.nombre}</option>)}
                </select>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Descripción</label>
                <input type="text" value={editingEquipo.descripcion} onChange={e => setEditingEquipo({ ...editingEquipo, descripcion: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Marca</label>
                <input type="text" value={editingEquipo.marca} onChange={e => setEditingEquipo({ ...editingEquipo, marca: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Modelo</label>
                <input type="text" value={editingEquipo.modelo} onChange={e => setEditingEquipo({ ...editingEquipo, modelo: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Número de Serie</label>
                <input type="text" value={editingEquipo.numero_serie} onChange={e => setEditingEquipo({ ...editingEquipo, numero_serie: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>ID Resguardo (Persona)</label>
                <input type="number" value={editingEquipo.id_resguardo || ''} onChange={e => setEditingEquipo({ ...editingEquipo, id_resguardo: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Nombre Resguardo</label>
                <input type="text" value={editingEquipo.nombre_resguardo || ''} onChange={e => setEditingEquipo({ ...editingEquipo, nombre_resguardo: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Observaciones</label>
                <textarea rows={4} value={editingEquipo.observaciones || ''} onChange={e => setEditingEquipo({ ...editingEquipo, observaciones: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px', resize: 'vertical' }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setEditingEquipo(null)} className="est-btn-secondary">Cancelar</button>
              <button type="button" onClick={saveEquipo} className="est-btn-primary"><Save size={15} /> Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL COMPOSICIÓN & ESTATUS SM / PN (BUSCADOR ASÍNCRONO DE EQUIPOS) */}
      {editingComp && (
        <div className="est-modal-backdrop">
          <div className="est-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{editingComp.tipo}: {editingComp.titulo}</h3>
              <button type="button" onClick={() => setEditingComp(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>

            <div style={{ marginBottom: '12px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Estatus propio del {editingComp.tipo}</label>
              <select value={editingComp.id_estatus} onChange={e => setEditingComp({ ...editingComp, id_estatus: Number(e.target.value) })} className="est-select" style={{ width: '100%', marginTop: '4px' }}>
                {estatusList.map(est => <option key={est.id_estatus} value={est.id_estatus}>{est.nombre}</option>)}
              </select>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Observaciones</label>
              <textarea rows={3} value={editingComp.observaciones} onChange={e => setEditingComp({ ...editingComp, observaciones: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px', resize: 'vertical' }} />
            </div>

            <div style={{ marginBottom: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <strong style={{ fontSize: '0.84rem' }}>Equipos que lo conforman ({editingComp.equipos.length})</strong>
                {editingComp.equipos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEditingComp({ ...editingComp, equipos: [] })}
                    className="est-btn-secondary"
                    style={{ padding: '3px 9px', fontSize: '0.73rem', color: '#dc2626', borderColor: 'rgba(220,38,38,0.35)' }}
                    title="Eliminar todos los equipos asignados para reiniciar"
                  >
                    Quitar todos
                  </button>
                )}
              </div>
              {editingComp.equipos.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px', maxHeight: '110px', overflowY: 'auto' }}>
                  {editingComp.equipos.map(eq => {
                    const isAcc = eq.tipo_elemento === 'ACCESORIO_REFACCION';
                    const marcaModelo = [eq.marca, eq.modelo].filter(Boolean).join(' ');
                    const textoEquipo = [eq.descripcion, marcaModelo].filter(Boolean).join(' · ');
                    const claveVisual = eq.no_inventario || (isAcc ? `AR-${String(eq.id_equipo).padStart(4, '0')}` : 'Sin inv.');
                    return (
                      <span
                        key={eq.id_equipo}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          fontSize: '0.74rem',
                          fontWeight: 600,
                          background: isAcc ? 'rgba(124, 58, 237, 0.12)' : 'var(--cenam-blue-light)',
                          color: isAcc ? '#7c3aed' : 'var(--cenam-blue)',
                          border: `1px solid ${isAcc ? 'rgba(124, 58, 237, 0.35)' : 'var(--cenam-blue-border)'}`
                        }}
                      >
                        <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{claveVisual}</span>
                        {isAcc && <span style={{ fontSize: '0.65rem', opacity: 0.9 }}>[Acc./Ref.]</span>}
                        <span>&bull; {textoEquipo}</span>
                        <button type="button" onClick={() => setEditingComp({ ...editingComp, equipos: editingComp.equipos.filter(x => x.id_equipo !== eq.id_equipo) })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, display: 'flex' }}>
                          <X size={13} />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selector de modo: Búsqueda directa vs Asistente desde Servicios (CIS) */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setCompModalMode('equipos')}
                className={`est-tab-btn ${compModalMode === 'equipos' ? 'active' : ''}`}
                style={{ padding: '6px 12px', fontSize: '0.78rem' }}
              >
                Buscar equipo individual
              </button>
              <button
                type="button"
                onClick={() => setCompModalMode('cis')}
                className={`est-tab-btn ${compModalMode === 'cis' ? 'active' : ''}`}
                style={{ padding: '6px 12px', fontSize: '0.78rem' }}
              >
                Cargar desde Servicios (CIS)
              </button>
            </div>

            {compModalMode === 'equipos' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {[
                      { id: 'TODOS', label: 'Todos' },
                      { id: 'EQUIPO', label: 'Equipos' },
                      { id: 'ACCESORIO_REFACCION', label: 'Accesorios y Refacciones' }
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setModalEqTipoFiltro(opt.id)}
                        className={`est-tab-btn ${modalEqTipoFiltro === opt.id ? 'active' : ''}`}
                        style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingEquipo({
                      isNew: true, id_equipo: '', no_inventario: '', tipo_elemento: 'ACCESORIO_REFACCION',
                      descripcion: '', marca: '', modelo: '', numero_serie: '',
                      id_resguardo: '', nombre_resguardo: '', id_estatus: defaultEstatusId, observaciones: ''
                    })}
                    className="est-btn-secondary"
                    style={{ padding: '4px 10px', fontSize: '0.74rem', color: '#7c3aed', borderColor: 'rgba(124, 58, 237, 0.35)' }}
                    title="Registrar un nuevo accesorio o refacción y agregarlo a este elemento"
                  >
                    <Plus size={13} /> Nuevo Accesorio / Refacción
                  </button>
                </div>
                <div className="est-search-box" style={{ marginBottom: '8px' }}>
                  <Search size={14} />
                  <input
                    type="text"
                    placeholder="Buscar equipo o accesorio (No. Inv/AR, ID, marca, modelo, serie, descripción)..."
                    value={modalEqQuery}
                    onChange={e => setModalEqQuery(e.target.value)}
                  />
                </div>

                <div style={{ maxHeight: '170px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--bg-secondary)', marginBottom: '14px' }}>
                  {modalEqLoading ? (
                    <div style={{ padding: '10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>Buscando equipos...</div>
                  ) : modalEqResults.length === 0 ? (
                    <div style={{ padding: '10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>Sin resultados.</div>
                  ) : modalEqResults.map(eq => {
                    const isAdded = editingComp.equipos.some(x => x.id_equipo === eq.id_equipo);
                    return (
                      <div
                        key={eq.id_equipo}
                        onClick={() => {
                          if (isAdded) {
                            setEditingComp({ ...editingComp, equipos: editingComp.equipos.filter(x => x.id_equipo !== eq.id_equipo) });
                          } else {
                            setEditingComp({
                              ...editingComp,
                              equipos: [...editingComp.equipos, { id_equipo: eq.id_equipo, no_inventario: eq.no_inventario, tipo_elemento: eq.tipo_elemento || 'EQUIPO', descripcion: eq.descripcion, marca: eq.marca, modelo: eq.modelo, es_critico: true }]
                            });
                          }
                        }}
                        style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          padding: '7px 10px', cursor: 'pointer', fontSize: '0.78rem',
                          borderBottom: '1px solid var(--border-color)',
                          background: isAdded ? 'var(--cenam-blue-light)' : 'transparent'
                        }}
                      >
                        <div>
                          <strong>{eq.no_inventario || (eq.tipo_elemento === 'ACCESORIO_REFACCION' ? `AR-${String(eq.id_equipo).padStart(4, '0')}` : `#${eq.id_equipo}`)}</strong>
                          {eq.tipo_elemento === 'ACCESORIO_REFACCION' && (
                            <span style={{ marginLeft: '6px', fontSize: '0.67rem', padding: '1px 6px', borderRadius: '999px', background: 'rgba(124, 58, 237, 0.14)', color: '#7c3aed', fontWeight: 700 }}>
                              Acc./Ref.
                            </span>
                          )}
                          {' '}&bull; {eq.descripcion}
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>{[eq.marca, eq.modelo].filter(Boolean).join(' ') || '—'} &bull; Serie: {eq.numero_serie || '—'}</div>
                        </div>
                        <span style={{ fontWeight: 700, color: 'var(--cenam-blue)' }}>{isAdded ? '✓ Agregado' : '+ Agregar'}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {compModalMode === 'cis' && (
              <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '12px', marginBottom: '14px', background: 'var(--bg-tertiary)' }}>
                {(editingComp.cis_vinculados || []).length > 0 && (
                  <div style={{ marginBottom: '10px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCisList(editingComp.cis_vinculados);
                        consultarEquiposDesdeCis(editingComp.cis_vinculados);
                      }}
                      className="est-btn-secondary"
                      style={{ fontSize: '0.76rem' }}
                    >
                      Usar los {editingComp.cis_vinculados.length} servicios vinculados a este {editingComp.tipo}
                    </button>
                  </div>
                )}

                <div className="est-search-box" style={{ marginBottom: '8px' }}>
                  <Search size={14} />
                  <input
                    type="text"
                    placeholder="Buscar servicio CIS en costeo (ej. 410-E009 o calibración)..."
                    value={cisSearchQuery}
                    onChange={e => setCisSearchQuery(e.target.value)}
                  />
                </div>

                {selectedCisList.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '8px' }}>
                    {selectedCisList.map(c => (
                      <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 7px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 600, background: 'var(--cenam-blue-light)', color: 'var(--cenam-blue)', border: '1px solid var(--cenam-blue-border)' }}>
                        {c}
                        <button type="button" onClick={() => setSelectedCisList(prev => prev.filter(x => x !== c))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, display: 'flex' }}>
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ maxHeight: '115px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', background: 'var(--bg-secondary)', marginBottom: '8px' }}>
                  {cisSearchResults.map(srv => {
                    const checked = selectedCisList.includes(srv.cis);
                    return (
                      <div
                        key={srv.cis}
                        onClick={() => {
                          setSelectedCisList(prev => checked ? prev.filter(x => x !== srv.cis) : [...prev, srv.cis]);
                        }}
                        style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          padding: '5px 9px', cursor: 'pointer', fontSize: '0.75rem',
                          borderBottom: '1px solid var(--border-color)',
                          background: checked ? 'var(--cenam-blue-light)' : 'transparent'
                        }}
                      >
                        <div>
                          <strong>{srv.cis}</strong> &bull; {srv.descripcion}
                        </div>
                        <span style={{ fontSize: '0.71rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', marginLeft: '8px' }}>
                          {srv.num_equipos} eq.
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', alignItems: 'center' }}>
                  <button
                    type="button"
                    disabled={selectedCisList.length === 0 || cisLoading}
                    onClick={() => consultarEquiposDesdeCis(selectedCisList)}
                    className="est-btn-primary"
                    style={{ padding: '6px 12px', fontSize: '0.77rem' }}
                  >
                    {cisLoading ? 'Consultando...' : `Consultar equipos (${selectedCisList.length} CIS)`}
                  </button>
                  {cisSugerencias.equipos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const existingIds = new Set(editingComp.equipos.map(e => e.id_equipo));
                        const nuevos = cisSugerencias.equipos
                          .filter(e => !existingIds.has(e.id_equipo))
                          .map(e => ({
                            id_equipo: e.id_equipo,
                            no_inventario: e.no_inventario,
                            descripcion: e.descripcion,
                            marca: e.marca,
                            modelo: e.modelo,
                            es_critico: true
                          }));
                        setEditingComp({ ...editingComp, equipos: [...editingComp.equipos, ...nuevos] });
                      }}
                      className="est-btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '0.77rem' }}
                    >
                      + Agregar todos ({cisSugerencias.equipos.length})
                    </button>
                  )}
                </div>

                {cisSugerencias.inconsistencias.length > 0 && (
                  <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'rgba(245,158,11,0.14)', border: '1px solid rgba(245,158,11,0.4)', color: '#b45309', fontSize: '0.74rem', marginBottom: '8px' }}>
                    <strong>Advertencias detectadas (puedes continuar si así lo decides):</strong>
                    <ul style={{ margin: '4px 0 0 16px' }}>
                      {cisSugerencias.inconsistencias.slice(0, 6).map((w, idx) => <li key={idx}>{w}</li>)}
                      {cisSugerencias.inconsistencias.length > 6 && <li>...y {cisSugerencias.inconsistencias.length - 6} más.</li>}
                    </ul>
                  </div>
                )}

                {cisSugerencias.equipos.length > 0 && (
                  <div style={{ maxHeight: '140px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', background: 'var(--bg-secondary)' }}>
                    {cisSugerencias.equipos.map(eq => {
                      const isAdded = editingComp.equipos.some(x => x.id_equipo === eq.id_equipo);
                      return (
                        <div
                          key={eq.id_equipo}
                          onClick={() => {
                            if (isAdded) {
                              setEditingComp({ ...editingComp, equipos: editingComp.equipos.filter(x => x.id_equipo !== eq.id_equipo) });
                            } else {
                              setEditingComp({
                                ...editingComp,
                                equipos: [...editingComp.equipos, { id_equipo: eq.id_equipo, no_inventario: eq.no_inventario, descripcion: eq.descripcion, marca: eq.marca, modelo: eq.modelo, es_critico: true }]
                              });
                            }
                          }}
                          style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            padding: '6px 10px', cursor: 'pointer', fontSize: '0.76rem',
                            borderBottom: '1px solid var(--border-color)',
                            background: isAdded ? 'var(--cenam-blue-light)' : 'transparent'
                          }}
                        >
                          <div>
                            <strong>{eq.no_inventario || `#${eq.id_equipo}`}</strong> &bull; {eq.descripcion}
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              {eq.marca} {eq.modelo} &bull; En {eq.frecuencia}/{eq.total_cis} CIS &bull; {eq.estatus_nombre}
                            </div>
                          </div>
                          <span style={{ fontWeight: 700, color: 'var(--cenam-blue)' }}>{isAdded ? '✓ Agregado' : '+ Agregar'}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {compUsoAdvertencias.length > 0 && (
              <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'rgba(245,158,11,0.14)', border: '1px solid rgba(245,158,11,0.4)', color: '#b45309', fontSize: '0.74rem', marginBottom: '10px' }}>
                <strong>Advertencia de equipo compartido con otra área (puedes continuar si estás de acuerdo):</strong>
                <ul style={{ margin: '4px 0 0 16px' }}>
                  {compUsoAdvertencias.slice(0, 6).map((adv, idx) => (
                    <li key={idx}>Equipo #{adv.id_equipo} también está asignado en área <strong>{adv.otra_area}</strong> ({adv.sistema_tipo}: {adv.sistema_nombre})</li>
                  ))}
                  {compUsoAdvertencias.length > 6 && <li>...y {compUsoAdvertencias.length - 6} más.</li>}
                </ul>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setEditingComp(null)} className="est-btn-secondary">Cancelar</button>
              <button type="button" onClick={saveComposicion} className="est-btn-primary"><Save size={15} /> Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONDICIÓN DE SERVICIO (CIS) */}
      {editingCondicion && (
        <div className="est-modal-backdrop">
          <div className="est-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Condición Operativa: {editingCondicion.cis}</h3>
              <button type="button" onClick={() => setEditingCondicion(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <p style={{ fontSize: '0.82rem', opacity: 0.85, marginTop: 0 }}>Origen: {editingCondicion.origen_tipo} - {editingCondicion.origen_nombre}</p>

            <div style={{ marginBottom: '12px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Estatus del Servicio</label>
              <select value={editingCondicion.estatus_servicio} onChange={e => setEditingCondicion({ ...editingCondicion, estatus_servicio: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }}>
                <option value="CON_CONDICION">Se sigue realizando con condición especial</option>
                <option value="SUSPENDIDO">Suspendido temporalmente</option>
                <option value="NORMAL">Operación normal</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', fontSize: '0.84rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" checked={editingCondicion.por_sustitucion_equipo} onChange={e => setEditingCondicion({ ...editingCondicion, por_sustitucion_equipo: e.target.checked })} />
                Por sustitución de equipo
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" checked={editingCondicion.aumento_incertidumbre} onChange={e => setEditingCondicion({ ...editingCondicion, aumento_incertidumbre: e.target.checked })} />
                Aumento en la incertidumbre de los resultados
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" checked={editingCondicion.incremento_tiempo} onChange={e => setEditingCondicion({ ...editingCondicion, incremento_tiempo: e.target.checked })} />
                Incremento en el tiempo de realización
              </label>
            </div>

            <div style={{ marginBottom: '12px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Otra condición</label>
              <input type="text" value={editingCondicion.otra_condicion} onChange={e => setEditingCondicion({ ...editingCondicion, otra_condicion: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Observaciones detalladas</label>
              <textarea rows={3} value={editingCondicion.observaciones} onChange={e => setEditingCondicion({ ...editingCondicion, observaciones: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px', resize: 'vertical' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setEditingCondicion(null)} className="est-btn-secondary">Cancelar</button>
              <button type="button" onClick={saveCondicion} className="est-btn-primary"><Save size={15} /> Guardar Condición</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CATÁLOGO DE ESTATUS */}
      {editingEstatus && (
        <div className="est-modal-backdrop">
          <div className="est-modal-card" style={{ maxWidth: '460px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{editingEstatus.isNew ? 'Agregar Estatus' : `Editar Estatus: ${editingEstatus.codigo}`}</h3>
              <button type="button" onClick={() => setEditingEstatus(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
              {editingEstatus.isNew && (
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Código (ej. MANTENIMIENTO)</label>
                  <input type="text" value={editingEstatus.codigo} onChange={e => setEditingEstatus({ ...editingEstatus, codigo: e.target.value.toUpperCase() })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
                </div>
              )}
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Nombre visible</label>
                <input type="text" value={editingEstatus.nombre} onChange={e => setEditingEstatus({ ...editingEstatus, nombre: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Color</label>
                  <input type="color" value={editingEstatus.color_hex} onChange={e => setEditingEstatus({ ...editingEstatus, color_hex: e.target.value })} style={{ display: 'block', marginTop: '4px', height: '34px' }} />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', marginTop: '16px' }}>
                  <input type="checkbox" checked={editingEstatus.es_problema} onChange={e => setEditingEstatus({ ...editingEstatus, es_problema: e.target.checked })} />
                  Contabilizar como problema en resumen
                </label>
              </div>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Contraseña especial de catálogo (requerida)</label>
                <input type="password" value={editingEstatus.estatus_password || ''} onChange={e => setEditingEstatus({ ...editingEstatus, estatus_password: e.target.value })} placeholder="Contraseña de catálogo de estatus..." className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setEditingEstatus(null)} className="est-btn-secondary">Cancelar</button>
              <button type="button" onClick={saveEstatusCatalogo} className="est-btn-primary"><Save size={15} /> Guardar Estatus</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL USUARIO (ADMIN) */}
      {editingUser && (
        <div className="est-modal-backdrop">
          <div className="est-modal-card" style={{ maxWidth: '480px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{editingUser.isNew ? 'Nuevo Usuario' : `Editar Usuario: ${editingUser.username}`}</h3>
              <button type="button" onClick={() => setEditingUser(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}><X size={18} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
              {editingUser.isNew && (
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Usuario (login)</label>
                  <input type="text" value={editingUser.username} onChange={e => setEditingUser({ ...editingUser, username: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
                </div>
              )}
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Nombre completo</label>
                <input type="text" value={editingUser.nombre} onChange={e => setEditingUser({ ...editingUser, nombre: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
              </div>
              {editingUser.isNew && (
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Contraseña inicial (mín. 6 caracteres)</label>
                  <input type="password" value={editingUser.password} onChange={e => setEditingUser({ ...editingUser, password: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }} />
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Rol</label>
                  <select value={editingUser.rol} onChange={e => setEditingUser({ ...editingUser, rol: e.target.value })} className="est-select" style={{ width: '100%', marginTop: '4px' }}>
                    <option value="AREA">AREA (Edita su área/descendientes)</option>
                    <option value="ADMIN">ADMIN (Control total)</option>
                    <option value="CONSULTA">CONSULTA (Solo lectura)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Área (ej. 730 o 700)</label>
                  <input type="text" value={editingUser.division || ''} onChange={e => setEditingUser({ ...editingUser, division: e.target.value })} placeholder="Ej. 410 o 700" className="est-select" style={{ width: '100%', marginTop: '4px' }} />
                </div>
              </div>
              {!editingUser.isNew && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
                  <input type="checkbox" checked={editingUser.activo} onChange={e => setEditingUser({ ...editingUser, activo: e.target.checked })} />
                  Usuario activo
                </label>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setEditingUser(null)} className="est-btn-secondary">Cancelar</button>
              <button
                type="button"
                onClick={async () => {
                  const isNew = editingUser.isNew;
                  const url = isNew ? `${apiBase}/auth/users` : `${apiBase}/auth/users/${editingUser.id_usuario}`;
                  const res = await fetch(url, {
                    method: isNew ? 'POST' : 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(editingUser)
                  });
                  const d = await res.json();
                  if (res.ok && d.success) {
                    setEditingUser(null);
                    showToast('Usuario guardado');
                    fetchUsers();
                  } else {
                    setError(d.error || 'Error guardando usuario');
                  }
                }}
                className="est-btn-primary"
              >
                <Save size={15} /> Guardar Usuario
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL RESETEAR CONTRASEÑA (ADMIN) */}
      {resetPwdModal && (
        <div className="est-modal-backdrop">
          <div className="est-modal-card" style={{ maxWidth: '400px' }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '1.05rem' }}>Resetear contraseña: {resetPwdModal.username}</h3>
            <input
              type="password"
              placeholder="Nueva contraseña (mín. 6 caracteres)"
              value={resetPwdModal.new_password}
              onChange={e => setResetPwdModal({ ...resetPwdModal, new_password: e.target.value })}
              className="est-select"
              style={{ width: '100%', marginBottom: '14px' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setResetPwdModal(null)} className="est-btn-secondary">Cancelar</button>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`${apiBase}/auth/users/${resetPwdModal.id_usuario}/reset-password`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ new_password: resetPwdModal.new_password })
                  });
                  const d = await res.json();
                  if (res.ok && d.success) {
                    setResetPwdModal(null);
                    showToast('Contraseña restablecida');
                  } else {
                    setError(d.error || 'Error restableciendo contraseña');
                  }
                }}
                className="est-btn-primary"
              >
                <Save size={15} /> Restablecer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
