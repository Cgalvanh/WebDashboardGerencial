import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import FilterBar from './components/FilterBar';
import KpiCards from './components/KpiCards';
import CoverageChart from './components/CoverageChart';
import PathComparison from './components/PathComparison';
import TimelineChart from './components/TimelineChart';
import PnTableAndChart from './components/PnTableAndChart';
import SistemasTableAndChart from './components/SistemasTableAndChart';
import DetailTable from './components/DetailTable';
import FloatingSyncIndicator from './components/FloatingSyncIndicator';
import Footer from './components/Footer';
import ExecutiveNavTabs from './components/ExecutiveNavTabs';
import TabInfraestructuraMM from './components/TabInfraestructuraMM';
import TabSectoresAtendidos from './components/TabSectoresAtendidos';
import TabGestionAsignaciones from './components/TabGestionAsignaciones';
import TabEstrategiaGestion from './components/TabEstrategiaGestion';
import TabSaludInfraestructura from './components/TabSaludInfraestructura';
import LoginGate from './components/LoginGate';
import ExecutiveTourModal from './components/ExecutiveTourModal';
import UpdatingStatusBanner from './components/UpdatingStatusBanner';
import ErrorBoundary from './components/ErrorBoundary';

const API_BASE = window.location.port === '5173'
  ? `http://${window.location.hostname}:5000/api`
  : '/api';

export default function App() {
  // Autenticación por clave
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [isPwdModalOpen, setIsPwdModalOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '', msg: '', err: '' });
  const [authToken, setAuthToken] = useState(() => sessionStorage.getItem('cenam_auth_token') || '');

  // Tema Institucional SCS-AT (Claro por defecto)
  const [theme, setTheme] = useState('light');

  // Filtros Globales
  const [filtrosOptions, setFiltrosOptions] = useState(null);
  const [selectedDivisions, setSelectedDivisions] = useState([]);
  const [selectedLaboratories, setSelectedLaboratories] = useState([]);
  const [selectedOrigen, setSelectedOrigen] = useState('Todos');
  const [selectedSecundario, setSelectedSecundario] = useState('Todos');
  const currentYear = new Date().getFullYear();
  const [fechaInicio, setFechaInicio] = useState(`${currentYear}-01`);
  const [fechaFin, setFechaFin] = useState(`${currentYear}-12`);
  const [activePreset, setActivePreset] = useState(String(currentYear));

  // Pestaña Activa de la Visión Gerencial ('servicios' | 'infraestructura' | 'auditoria')
  const [activeTab, setActiveTab] = useState('servicios');

  // Datos de los Endpoints
  const [kpis, setKpis] = useState(null);
  const [cobertura, setCobertura] = useState([]);
  const [temporal, setTemporal] = useState(null);
  const [patrones, setPatrones] = useState([]);
  const [sistemas, setSistemas] = useState([]);
  const [infraData, setInfraData] = useState(null);
  const [sectoresData, setSectoresData] = useState(null);
  
  // Tabla Detallada
  const [detalle, setDetalle] = useState(null);
  const [tablePage, setTablePage] = useState(1);
  const [tableSearch, setTableSearch] = useState('');
  const [tableCategoria, setTableCategoria] = useState('TODAS');
  const [tableCamino, setTableCamino] = useState('TODOS');

  // Modales y Estados de Control
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [sqlStatus, setSqlStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState('');

  // Inicializar tema en document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Interceptor global de fetch para adjuntar token de sesión y detectar 401
  useEffect(() => {
    const origFetch = window.fetch;
    window.fetch = async (input, init = {}) => {
      const url = typeof input === 'string' ? input : (input?.url || '');
      if (url.includes('/api/')) {
        const headers = new Headers(init.headers || {});
        if (authToken && !headers.has('Authorization')) {
          headers.set('Authorization', `Bearer ${authToken}`);
        }
        init = { ...init, headers, credentials: 'include' };
      }
      const res = await origFetch(input, init);
      if (res.status === 401 && url.includes('/api/') && !url.includes('/api/auth/')) {
        sessionStorage.removeItem('cenam_auth_token');
        setAuthToken('');
        setIsAuthenticated(false);
      }
      return res;
    };
    return () => {
      window.fetch = origFetch;
    };
  }, [authToken]);

  // Verificar sesión al iniciar
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
        const res = await fetch(`${API_BASE}/auth/status`, { credentials: 'include', headers });
        if (res.ok) {
          const data = await res.json();
          setIsAuthenticated(Boolean(data.authenticated));
          setCurrentUser(data.user || null);
        } else {
          setIsAuthenticated(false);
          setCurrentUser(null);
        }
      } catch {
        setIsAuthenticated(false);
      } finally {
        setAuthChecked(true);
      }
    };
    checkAuth();
  }, [authToken]);

  const handleLoginSuccess = (token, userObj) => {
    if (token) {
      sessionStorage.setItem('cenam_auth_token', token);
      setAuthToken(token);
    }
    setCurrentUser(userObj || null);
    setIsAuthenticated(true);
    setAuthChecked(true);
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include' });
    } catch {}
    sessionStorage.removeItem('cenam_auth_token');
    setAuthToken('');
    setCurrentUser(null);
    setIsAuthenticated(false);
  };

  const handleChangeOwnPassword = async (e) => {
    e.preventDefault();
    setPwdForm(p => ({ ...p, msg: '', err: '' }));
    try {
      const res = await fetch(`${API_BASE}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: pwdForm.current_password, new_password: pwdForm.new_password })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPwdForm({ current_password: '', new_password: '', msg: 'Contraseña actualizada correctamente.', err: '' });
      } else {
        setPwdForm(p => ({ ...p, err: data.error || 'No se pudo cambiar la contraseña' }));
      }
    } catch {
      setPwdForm(p => ({ ...p, err: 'Error de conexión' }));
    }
  };

  // Telemetría no visible de navegación y permanencia para la bitácora del servidor
  useEffect(() => {
    if (!isAuthenticated) return;
    const startTime = Date.now();
    const sendTelemetry = (accion) => {
      const segundos = Math.round((Date.now() - startTime) / 1000);
      try {
        fetch(`${API_BASE}/telemetria/actividad`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tab: activeTab,
            tiempo_segundos: segundos,
            accion: accion
          })
        }).catch(() => {});
      } catch (e) {}
    };

    sendTelemetry('ingreso_a_pestaña');

    const timer = setInterval(() => {
      sendTelemetry('permanencia_activa');
    }, 60000);

    return () => clearInterval(timer);
  }, [activeTab, isAuthenticated]);

  // Cargar Catálogos Iniciales y Estado SQL
  useEffect(() => {
    if (!isAuthenticated) return;
    const fetchInit = async () => {
      try {
        const [filtrosRes, sqlRes] = await Promise.all([
          fetch(`${API_BASE}/filtros`),
          fetch(`${API_BASE}/sql-config`)
        ]);
        if (filtrosRes.ok) {
          const fData = await filtrosRes.json();
          setFiltrosOptions(fData);
          if (fData.last_updated) setLastUpdated(fData.last_updated);
        }
        if (sqlRes.ok) {
          const sData = await sqlRes.json();
          setSqlStatus(sData);
          if (sData.scs_admin_enabled === false) {
            setActiveTab('estrategia');
          }
        }
      } catch (err) {
        console.error('Error cargando iniciales:', err);
      }
    };
    fetchInit();
  }, [isAuthenticated]);

  // Forzar recarga en caliente directa desde SQL Server
  const handleReloadFromDb = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/reload`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.timestamp) setLastUpdated(data.timestamp);
      }
      const fRes = await fetch(`${API_BASE}/filtros`);
      if (fRes.ok) {
        const fData = await fRes.json();
        setFiltrosOptions(fData);
        if (fData.last_updated) setLastUpdated(fData.last_updated);
      }
      await loadDashboardData();
    } catch (err) {
      console.error('Error sincronizando con SQL Server:', err);
    } finally {
      setLoading(false);
    }
  };

  // Construir parámetros de consulta para filtros (admite multidivisión y multilaboratorio)
  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams();
    if (selectedDivisions.length > 0) {
      selectedDivisions.forEach(d => params.append('divisiones', d));
    }
    if (selectedLaboratories.length > 0) {
      selectedLaboratories.forEach(l => params.append('laboratorios', l));
    }
    if (selectedOrigen && selectedOrigen !== 'Todos') {
      params.append('origen', selectedOrigen);
    }
    if (selectedSecundario && selectedSecundario !== 'Todos') {
      params.append('secundario', selectedSecundario);
    }
    if (fechaInicio) params.append('fecha_inicio', fechaInicio);
    if (fechaFin) params.append('fecha_fin', fechaFin);
    return params;
  }, [selectedDivisions, selectedLaboratories, selectedOrigen, selectedSecundario, fechaInicio, fechaFin]);

  // Cargar Métricas y Gráficos Principales
  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = buildQueryParams().toString();
      const [kpisRes, cobRes, tempRes, pnsRes, sisRes, infraRes, secRes] = await Promise.all([
        fetch(`${API_BASE}/kpis?${q}`),
        fetch(`${API_BASE}/cobertura?${q}`),
        fetch(`${API_BASE}/temporal?${q}`),
        fetch(`${API_BASE}/patrones-nacionales?${q}`),
        fetch(`${API_BASE}/sistemas-medida?${q}`),
        fetch(`${API_BASE}/infraestructura-mm?${q}`),
        fetch(`${API_BASE}/servicios-sector?${q}`)
      ]);

      if (kpisRes.ok) setKpis(await kpisRes.json());
      if (cobRes.ok) setCobertura(await cobRes.json());
      if (tempRes.ok) setTemporal(await tempRes.json());
      if (pnsRes.ok) setPatrones(await pnsRes.json());
      if (sisRes.ok) setSistemas(await sisRes.json());
      if (infraRes.ok) setInfraData(await infraRes.json());
      if (secRes.ok) setSectoresData(await secRes.json());

      // Resetear página de tabla al cambiar filtros principales
      setTablePage(1);
    } catch (err) {
      console.error('Error cargando dashboard:', err);
      setError('No se pudo conectar con el servidor Flask. Verifique que el backend esté ejecutándose en http://127.0.0.1:5000');
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  // Disparar carga de dashboard cuando cambien filtros globales
  useEffect(() => {
    if (!isAuthenticated) return;
    loadDashboardData();
  }, [loadDashboardData, isAuthenticated]);

  // Cargar datos de la tabla detallada (paginación y búsqueda local)
  const loadDetalleData = useCallback(async () => {
    try {
      const q = buildQueryParams();
      q.append('page', tablePage);
      q.append('page_size', 25);
      if (tableSearch) q.append('search', tableSearch);
      if (tableCategoria && tableCategoria !== 'TODAS') q.append('categoria', tableCategoria);
      if (tableCamino && tableCamino !== 'TODOS') q.append('camino', tableCamino);

      const res = await fetch(`${API_BASE}/servicios-detalle?${q.toString()}`);
      if (res.ok) {
        setDetalle(await res.json());
      }
    } catch (err) {
      console.error('Error cargando detalle:', err);
    }
  }, [buildQueryParams, tablePage, tableSearch, tableCategoria, tableCamino]);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadDetalleData();
  }, [loadDetalleData, isAuthenticated]);

  // Handlers para División
  const handleToggleDivision = (div) => {
    setActivePreset(null);
    setSelectedDivisions(prev => {
      if (prev.includes(div)) {
        return prev.filter(d => d !== div);
      } else {
        return [...prev, div];
      }
    });
  };

  const handleSelectAllDivisions = () => {
    setSelectedDivisions([]);
    setSelectedLaboratories([]);
  };

  const handleClearDivisions = () => {
    setSelectedDivisions([]);
    setSelectedLaboratories([]);
  };

  // Toggle de un grupo completo de divisiones (ej. todas las 400's, 500's, etc.)
  const handleToggleDivisionGroup = (divsInGroup) => {
    setActivePreset(null);
    setSelectedDivisions(prev => {
      const allSelected = divsInGroup.every(d => prev.includes(d));
      if (allSelected) {
        return prev.filter(d => !divsInGroup.includes(d));
      } else {
        const newSet = new Set([...prev, ...divsInGroup]);
        return Array.from(newSet);
      }
    });
  };

  // Handlers para Laboratorios
  const handleToggleLaboratory = (lab) => {
    setSelectedLaboratories(prev => 
      prev.includes(lab) ? prev.filter(l => l !== lab) : [...prev, lab]
    );
  };

  const handleSelectAllLaboratories = () => {
    setSelectedLaboratories([]);
  };

  // Limpiar automáticamente laboratorios seleccionados que ya no pertenezcan a las divisiones activas
  useEffect(() => {
    if (!filtrosOptions?.laboratorios_por_division || selectedLaboratories.length === 0) return;
    if (selectedDivisions.length === 0) return; // Si no hay filtro de divisiones, todos los labs son válidos

    const validLabs = new Set();
    selectedDivisions.forEach(div => {
      const labs = filtrosOptions.laboratorios_por_division[div] || [];
      labs.forEach(l => validLabs.add(l));
    });

    setSelectedLaboratories(prev => {
      const filtered = prev.filter(l => validLabs.has(l));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [selectedDivisions, filtrosOptions, selectedLaboratories]);

  // Presets de periodo
  const handleApplyPreset = (preset) => {
    setActivePreset(preset);
    const currYear = new Date().getFullYear();
    if (preset === 'actual' || preset === String(currYear)) {
      setFechaInicio(`${currYear}-01`);
      setFechaFin(`${currYear}-12`);
    } else if (preset === '2024') {
      setFechaInicio('2024-01');
      setFechaFin('2024-12');
    } else if (preset === '2025') {
      setFechaInicio('2025-01');
      setFechaFin('2025-12');
    } else if (preset === 'traslape') {
      // Caso de traslape interanual expreso: Jul 2024 a Jun 2025
      setFechaInicio('2024-07');
      setFechaFin('2025-06');
    } else if (preset === 'todo') {
      setFechaInicio('2020-01');
      setFechaFin('2026-12');
    }
  };

  // Guardar configuración SQL
  const handleSaveSqlConfig = async (newCfg) => {
    try {
      const res = await fetch(`${API_BASE}/sql-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCfg)
      });
      const data = await res.json();
      setSqlStatus(data);
      setIsSqlModalOpen(false);
      loadDashboardData();
    } catch (err) {
      console.error('Error guardando config SQL:', err);
    }
  };

  if (!authChecked) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        Verificando sesión...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginGate apiBase={API_BASE} onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="app-container">
      {/* 1. Header & Navegación */}
      <Navbar
        theme={theme}
        onToggleTheme={toggleTheme}
        onRefresh={handleReloadFromDb}
        loading={loading}
        lastUpdated={lastUpdated}
        onOpenTour={() => setIsTourOpen(true)}
        onLogout={handleLogout}
        sqlStatus={sqlStatus}
        currentUser={currentUser}
        onOpenChangePassword={() => {
          setPwdForm({ current_password: '', new_password: '', msg: '', err: '' });
          setIsPwdModalOpen(true);
        }}
      />

      {/* Indicador Visual Ejecutivo de Actualización de Datos en Tiempo Real */}
      <UpdatingStatusBanner
        loading={loading}
        lastUpdated={lastUpdated}
      />

      {/* Alerta de Error si el backend no responde */}
      {error && (
        <div style={{
          padding: '14px 20px',
          borderRadius: 'var(--radius-md)',
          background: 'rgba(244, 63, 94, 0.15)',
          border: '1px solid rgba(244, 63, 94, 0.35)',
          color: '#fb7185',
          marginBottom: '20px',
          fontSize: '0.88rem'
        }}>
          {error}
        </div>
      )}

      {/* 2. Navegación Modular Ejecutiva (Cockpit Gerencial al inicio de la pantalla) */}
      <ExecutiveNavTabs
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        loading={loading}
        totalServicios={kpis?.totalServicios ?? kpis?.resumen?.total_servicios}
        totalSistemas={infraData?.kpis?.total_sistemas}
        totalPns={infraData?.kpis?.total_pns}
        totalEnlaces={infraData?.kpis?.total_enlaces_mm}
        totalCatalogo={kpis?.serviciosUnicosCatalogo}
        totalSinAsignar={kpis?.sinRelacion}
        totalSectores={sectoresData?.resumen?.total_servicios}
        totalDetalle={detalle?.total_registros}
      />

      {/* 3. Barra de Filtros Globales (Visible para pestañas transaccionales y de infraestructura) */}
      {activeTab !== 'asignaciones' && activeTab !== 'estrategia' && activeTab !== 'salud' && (
        <FilterBar
          options={filtrosOptions}
          selectedDivisions={selectedDivisions}
          onToggleDivision={handleToggleDivision}
          onSelectAllDivisions={handleSelectAllDivisions}
          onClearDivisions={handleClearDivisions}
          onToggleDivisionGroup={handleToggleDivisionGroup}
          selectedLaboratories={selectedLaboratories}
          onToggleLaboratory={handleToggleLaboratory}
          onSelectAllLaboratories={handleSelectAllLaboratories}
          selectedOrigen={selectedOrigen}
          onSelectOrigen={(o) => {
            setSelectedOrigen(o);
            if (o === 'Solo Internos') setSelectedSecundario('Todos');
          }}
          selectedSecundario={selectedSecundario}
          onSelectSecundario={setSelectedSecundario}
          fechaInicio={fechaInicio}
          fechaFin={fechaFin}
          onChangeFechaInicio={(val) => { setActivePreset(null); setFechaInicio(val); }}
          onChangeFechaFin={(val) => { setActivePreset(null); setFechaFin(val); }}
          onApplyPreset={handleApplyPreset}
          activePreset={activePreset}
          tieneTraslape={temporal?.tiene_traslape_ano}
        />
      )}

      {/* 4. CONTENIDO MODULAR SEGÚN LA PESTAÑA ACTIVA CON PROTECCIÓN ERROR BOUNDARY */}
      <div className={`modular-content-wrapper ${loading ? 'view-is-syncing' : ''}`}>
        <ErrorBoundary
          onReset={loadDashboardData}
          onGoToHome={() => setActiveTab('servicios')}
        >
          {/* PESTAÑA 1: SERVICIOS Y DEMANDA */}
          {activeTab === 'servicios' && (
            <div className="tab-fade-in">
              {/* Tarjetas KPI de Métricas Principales (Ingresos deduplicados) */}
              <KpiCards kpis={kpis} />

              {/* Distribución de Cobertura y Comparativa de Caminos */}
              <div className="charts-dual-grid">
                <CoverageChart cobertura={cobertura} />
                <PathComparison kpis={kpis} />
              </div>

              {/* Evolución Temporal con Separación por Año en caso de Traslape */}
              <TimelineChart temporalData={temporal} />

              {/* Trazabilidad a Patrones Nacionales (PN) y Reparto de Ingresos Proporcional */}
              <PnTableAndChart pnsData={patrones} />

              {/* Sistemas de Medición: Demanda e Ingreso Proporcional (1/K) */}
              <SistemasTableAndChart sistemasData={sistemas} />
            </div>
          )}

          {/* PESTAÑA 2: INFRAESTRUCTURA & RED M-M (vSistemaPatron) */}
          {activeTab === 'infraestructura' && (
            <div className="tab-fade-in">
              <TabInfraestructuraMM
                data={infraData}
                loading={loading}
                selectedDivisions={selectedDivisions}
                selectedLaboratories={selectedLaboratories}
              />
            </div>
          )}

          {/* PESTAÑA 3: SECTORES ATENDIDOS (vServicioSector) */}
          {activeTab === 'sectores' && (
            <div className="tab-fade-in">
              <TabSectoresAtendidos
                data={sectoresData}
                loading={loading}
              />
            </div>
          )}

          {/* PESTAÑA 4: GESTIÓN Y AUDITORÍA DE ASIGNACIONES (Fase A) */}
          {activeTab === 'asignaciones' && (
            <div className="tab-fade-in">
              <TabGestionAsignaciones
                apiBase={API_BASE}
                selectedGlobalDivisions={selectedDivisions}
                selectedGlobalLaboratories={selectedLaboratories}
              />
            </div>
          )}

          {/* PESTAÑA 5: AUDITORÍA TRANSACCIONAL Y DETALLE DE SERVICIOS */}
          {activeTab === 'auditoria' && (
            <div className="tab-fade-in">
              <DetailTable
                detalleData={detalle}
                page={tablePage}
                onChangePage={setTablePage}
                searchTerm={tableSearch}
                onChangeSearch={setTableSearch}
                categoriaFiltro={tableCategoria}
                onChangeCategoria={setTableCategoria}
                caminoFiltro={tableCamino}
                onChangeCamino={setTableCamino}
              />
            </div>
          )}

          {/* PESTAÑA 6: ESTRATEGIA, CARTERA FIVE, LT/PROYECTOS Y GESTOR DE RELACIONES */}
          {activeTab === 'estrategia' && (
            <div className="tab-fade-in">
              <TabEstrategiaGestion apiBase={API_BASE} currentUser={currentUser} />
            </div>
          )}

          {/* PESTAÑA 7: SALUD DE INFRAESTRUCTURA E IMPACTO EN SERVICIOS */}
          {activeTab === 'salud' && (
            <div className="tab-fade-in">
              <TabSaludInfraestructura apiBase={API_BASE} currentUser={currentUser} />
            </div>
          )}
        </ErrorBoundary>
      </div>

      {/* 8. Footer Institucional al pie de la página con estado y actualización */}
      <Footer
        lastUpdated={lastUpdated}
        loading={loading}
        onRefresh={handleReloadFromDb}
      />

      {/* 9. Píldora Flotante Inteligente de Sincronización (visible al desplazarse hacia abajo) */}
      <FloatingSyncIndicator
        lastUpdated={lastUpdated}
        loading={loading}
        onRefresh={handleReloadFromDb}
      />

      {/* 10. Tour Guiado y Ayuda Visual Animada para Gerencia */}
      <ExecutiveTourModal
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
        onNavigateToTab={(tab) => setActiveTab(tab)}
      />

      {isPwdModalOpen && (
        <div className="est-modal-backdrop">
          <form onSubmit={handleChangeOwnPassword} className="est-modal-card" style={{ maxWidth: '420px' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '1.05rem' }}>Cambiar mi contraseña</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
              <input
                type="password"
                placeholder="Contraseña actual"
                value={pwdForm.current_password}
                onChange={e => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                className="est-select"
                required
              />
              <input
                type="password"
                placeholder="Nueva contraseña (mín. 6 caracteres)"
                value={pwdForm.new_password}
                onChange={e => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                className="est-select"
                required
              />
              {pwdForm.err && <div style={{ color: '#ef4444', fontSize: '0.8rem' }}>{pwdForm.err}</div>}
              {pwdForm.msg && <div style={{ color: '#10b981', fontSize: '0.8rem' }}>{pwdForm.msg}</div>}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setIsPwdModalOpen(false)} className="est-btn-secondary">Cerrar</button>
              <button type="submit" className="est-btn-primary">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
