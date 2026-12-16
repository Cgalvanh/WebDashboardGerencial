import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  ChevronRight, 
  ChevronLeft, 
  X, 
  Layers, 
  Filter, 
  Network, 
  BarChart3, 
  FileSpreadsheet, 
  RefreshCw, 
  CheckCircle2, 
  MousePointer2, 
  Sparkles, 
  ShieldAlert, 
  Cpu, 
  Award,
  Clock,
  Download,
  AlertTriangle,
  XCircle,
  Search
} from 'lucide-react';

const TOUR_SCENES = [
  {
    id: 'servicios',
    title: '1. Servicios & Demanda Comercial',
    subtitle: 'Pestaña 1: Ingresos Deduplicados y Cobertura',
    tag: 'Pestaña 1 • Demanda',
    duration: 11,
    tabTarget: 'servicios',
    description: 'Análisis global de demanda con ingresos deduplicados (evita duplicidad de montos cuando múltiples sistemas atienden un servicio), series 400s a 800s y cobertura de mercado.',
    benefits: [
      'Ingresos comerciales reales y deduplicados por sistema y laboratorio.',
      'Desglose de estados de calidad: SM + PN, Solo SM, Solo PN y Sin Asignar.',
      'Evolución temporal mensual con comparativas y filtros rápidos.'
    ],
    mockupType: 'servicios'
  },
  {
    id: 'infraestructura',
    title: '2. Relaciones Servicios-SM -PN',
    subtitle: 'Pestaña 2: vSistemaPatron & Matriz de Resiliencia',
    tag: 'Pestaña 2 • Relaciones SM - PN',
    duration: 12,
    tabTarget: 'infraestructura',
    description: 'Explora la red maestro de 140 Sistemas de Medición y 44 Patrones Nacionales vinculados en 225 enlaces Muchos a Muchos, midiendo resiliencia y transferencias inter-dirección.',
    benefits: [
      'Sistemas Multi-Patrón: identifica equipos con respaldo de ≥2 PNs ante contingencias.',
      'Matriz de Interconexión: mapa de calor con las transferencias entre direcciones técnicas.',
      '4 Sub-vistas interactivas: por Sistema, por Patrón Nacional, Matriz o Catálogo M-M.'
    ],
    mockupType: 'infraestructura'
  },
  {
    id: 'sectores',
    title: '3. Sectores Atendidos',
    subtitle: 'Pestaña 3: Impacto Socioeconómico & Ejes Nacionales',
    tag: 'Pestaña 3 • Sectores',
    duration: 11,
    tabTarget: 'sectores',
    description: 'Visualiza la contribución de los servicios a los Ejes Nacionales (Bienestar, Comercio, Competitividad Industrial) y el ranking de sectores económicos atendidos.',
    benefits: [
      'Clasificación por Eje I (Salud/Ambiente), Eje II (Comercio) y Eje III (Industria).',
      'Ranking de sectores: Automotriz, Salud, Alimentos, Energía, etc.',
      'Alerta temprana de servicios entregados pendientes de vinculación sectorial.'
    ],
    mockupType: 'sectores'
  },
  {
    id: 'asignaciones',
    title: '4. Gestión de Asignaciones',
    subtitle: 'Pestaña 4: Gobierno y Auditoría del Catálogo de Servicios',
    tag: 'Pestaña 4 • Gobierno',
    duration: 13,
    tabTarget: 'asignaciones',
    description: 'Herramienta para Directores de Área y Responsables Técnicos. Permite verificar las 5,676 claves de servicio por Dirección, Laboratorio, Sistema o PN, con estados claros.',
    benefits: [
      'Diagnóstico instantáneo: SM + PN (🟢), SM o PN (🟡) y Sin Asignar (🔴).',
      'Filtros específicos por Responsable de Sistema, Patrón Nacional y Laboratorio.',
      'Buscador universal con ventana de auditoría y simulación de asignación.'
    ],
    mockupType: 'asignaciones'
  },
  {
    id: 'auditoria',
    title: '5. Auditoría Transaccional',
    subtitle: 'Pestaña 5: Trazabilidad Granular Registro por Registro',
    tag: 'Pestaña 5 • Detalle',
    duration: 10,
    tabTarget: 'auditoria',
    description: 'Explorador tabular de transacciones entregadas con búsqueda por folio CIS, filtros por origen interno/externo, desglose industria vs laboratorios secundarios y exportación CSV.',
    benefits: [
      'Búsqueda instantánea por folio CIS (ej. C000451) o descripción técnica.',
      'Trazabilidad comprobable 1 a 1 para acreditación ISO 17025.',
      'Exportación rápida de registros auditados a hojas de cálculo.'
    ],
    mockupType: 'auditoria'
  },
  {
    id: 'estrategia',
    title: '6. Estrategia & Cartera FIVE',
    subtitle: 'Pestaña 6: Líneas de Trabajo, Proyectos, Cartera 2610K2H0001 y Convenios',
    tag: 'Pestaña 6 • Estrategia',
    duration: 12,
    tabTarget: 'estrategia',
    description: 'Conecta la planeación estratégica con la operación actual: vincula 24 Líneas de Trabajo y 85 Proyectos con Sistemas de Medición, Patrones Nacionales, Cartera de Inversión (62 sistemas / 428 equipos) y Convenios 2026.',
    benefits: [
      'Visibilidad bidireccional LT ↔ Proyectos, Cartera SM (Nuevo / Reemplazo / Mejora) y Convenios.',
      'Gestor intuitivo con buscador en tiempo real, chips removibles y sincronización bidireccional Excel.',
      'Edición exclusiva para Administrador; consulta abierta para Dirección y Áreas.'
    ],
    mockupType: 'estrategia'
  },
  {
    id: 'salud',
    title: '7. Salud & Impacto en Servicios',
    subtitle: 'Pestaña 7: Estatus Operativo de PN, SM, Equipos y Condiciones CIS',
    tag: 'Pestaña 7 • Salud & Impacto',
    duration: 13,
    tabTarget: 'salud',
    description: 'Monitorea en tiempo real qué PN, SM y Equipos están Completos, Parciales o Dañados, conforma sistemas desde el inventario o desde Servicios (CIS) y documenta las condiciones operativas ante contingencias.',
    benefits: [
      'Resumen gerencial por Total, Área y Laboratorio con propagación automática de fallos.',
      'Asistente desde Equipos de Costeo (CIS), advertencias de equipos compartidos y bitácora por usuario.',
      'Permisos jerárquicos por Área (3 dígitos o centena ej. 700 → 710..740) y catálogo configurable.'
    ],
    mockupType: 'salud'
  },
  {
    id: 'sync',
    title: '8. Sincronización en Vivo (Hora UTC-6)',
    subtitle: 'Píldora Flotante Inteligente & Control de Tema',
    tag: 'Control • Tiempo Real',
    duration: 9,
    tabTarget: 'servicios',
    description: 'Indicador persistente que permite conocer en todo momento la hora oficial de sincronización (UTC-6) y recargar datos en caliente sin tener que regresar al inicio.',
    benefits: [
      'Píldora flotante visible al hacer scroll: recarga en 1 clic desde cualquier vista.',
      'Hora oficial del Centro de México (UTC-6) en todos los registros y sincronizaciones.',
      'Alternancia de tema Claro/Oscuro optimizada para proyección ejecutiva.'
    ],
    mockupType: 'sync'
  }
];

export default function ExecutiveTourModal({ 
  isOpen, 
  onClose, 
  onNavigateToTab 
}) {
  const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1); // 1x | 1.5x
  const [sceneProgress, setSceneProgress] = useState(0); // 0 a 100%

  const activeScene = TOUR_SCENES[currentSceneIndex];
  const timerRef = useRef(null);

  // Reiniciar progreso al cambiar de escena
  useEffect(() => {
    setSceneProgress(0);
  }, [currentSceneIndex]);

  // Manejador del temporizador de reproducción automática (animación de video)
  useEffect(() => {
    if (!isOpen) return;

    if (!isPlaying) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const durationMs = (activeScene.duration * 1000) / playbackSpeed;
    const intervalMs = 50; // Cada 50ms actualizamos barra de progreso suave
    const stepIncrement = (intervalMs / durationMs) * 100;

    timerRef.current = setInterval(() => {
      setSceneProgress(prev => {
        if (prev >= 100) {
          // Pasar a la siguiente escena automáticamente o detener al final
          if (currentSceneIndex < TOUR_SCENES.length - 1) {
            setCurrentSceneIndex(i => i + 1);
            return 0;
          } else {
            setIsPlaying(false);
            return 100;
          }
        }
        return prev + stepIncrement;
      });
    }, intervalMs);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isOpen, isPlaying, currentSceneIndex, activeScene.duration, playbackSpeed]);

  // Controles de navegación de escenas
  const handleNext = () => {
    if (currentSceneIndex < TOUR_SCENES.length - 1) {
      setCurrentSceneIndex(prev => prev + 1);
    } else {
      setCurrentSceneIndex(0);
    }
  };

  const handlePrev = () => {
    if (currentSceneIndex > 0) {
      setCurrentSceneIndex(prev => prev - 1);
    } else {
      setCurrentSceneIndex(TOUR_SCENES.length - 1);
    }
  };

  const handleRestart = () => {
    setCurrentSceneIndex(0);
    setSceneProgress(0);
    setIsPlaying(true);
  };

  const handleSelectScene = (index) => {
    setCurrentSceneIndex(index);
    setSceneProgress(0);
  };

  // Ir a la pestaña en el dashboard real
  const handleGoToFeature = () => {
    if (onNavigateToTab && activeScene.tabTarget) {
      onNavigateToTab(activeScene.tabTarget);
    }
    onClose();
  };

  // Manejo de teclado (Espacio para pausar, Flechas para navegar, Esc para cerrar)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        setIsPlaying(p => !p);
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentSceneIndex]);

  if (!isOpen) return null;

  return (
    <div className="tour-modal-overlay" onClick={onClose}>
      <div className="tour-modal-card" onClick={e => e.stopPropagation()}>
        {/* Encabezado del Tour */}
        <div className="tour-modal-header">
          <div className="tour-modal-brand">
            <div className="tour-badge-live">
              <span className="tour-dot-pulse" />
              <span>RECORRIDO GUIADO & DEMO INTERACTIVA</span>
            </div>
            <h2 className="tour-modal-title">
              Cockpit Ejecutivo SCS_AT &bull; CENAM
            </h2>
          </div>

          <div className="tour-header-controls">
            <span className="tour-shortcut-pill">
              [Espacio] Pausar &bull; [←/→] Cambiar
            </span>
            <button className="tour-btn-close" onClick={onClose} title="Cerrar tour">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Barra de Capítulos de las 6 Escenas */}
        <div className="tour-scenes-bar">
          {TOUR_SCENES.map((scene, idx) => {
            const isActive = idx === currentSceneIndex;
            const isCompleted = idx < currentSceneIndex;
            const progressVal = isActive ? sceneProgress : isCompleted ? 100 : 0;

            return (
              <div 
                key={scene.id} 
                className={`tour-step-tab ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                onClick={() => handleSelectScene(idx)}
                title={scene.title}
              >
                <div className="tour-step-progress-bg">
                  <div 
                    className="tour-step-progress-fill" 
                    style={{ width: `${progressVal}%` }}
                  />
                </div>
                <div className="tour-step-label">
                  <span className="tour-step-num">0{idx + 1}</span>
                  <span className="tour-step-name">{scene.tag}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Cuerpo Principal Dividido: Pantalla de Simulación (Izq) y Panel Explicativo (Der) */}
        <div className="tour-main-grid">
          {/* Lado Izquierdo: Escenario de Animación / Video Interactivo */}
          <div className="tour-simulation-stage">
            <div className="tour-stage-screen">
              <TourSimulationCanvas 
                mockupType={activeScene.mockupType} 
                progress={sceneProgress}
              />
              <TourVirtualCursor 
                mockupType={activeScene.mockupType} 
                progress={sceneProgress} 
              />
            </div>

            <div className="tour-stage-caption">
              <Sparkles size={16} className="tour-caption-icon" />
              <span>{activeScene.subtitle}</span>
            </div>
          </div>

          {/* Lado Derecho: Panel Informativo con Beneficios de Negocio */}
          <div className="tour-info-panel">
            <div className="tour-info-header">
              <span className="tour-badge-category">{activeScene.tag}</span>
              <h3 className="tour-scene-title">{activeScene.title}</h3>
              <p className="tour-scene-desc">{activeScene.description}</p>
            </div>

            <div className="tour-benefits-box">
              <div className="benefits-title">
                <ShieldAlert size={16} color="var(--cenam-emerald)" />
                <span>Valor Estratégico para la Dirección:</span>
              </div>
              <ul className="tour-benefits-list">
                {activeScene.benefits.map((b, i) => (
                  <li key={i}>
                    <CheckCircle2 size={15} className="tour-benefit-check" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="tour-action-footer">
              <button 
                className="tour-btn-try-feature"
                onClick={handleGoToFeature}
              >
                <span>Ir a esta sección en la página</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Barra de Controles de Reproducción Inferior */}
        <div className="tour-playback-bar">
          <div className="tour-playback-left">
            <button className="tour-playback-btn" onClick={handleRestart} title="Reiniciar tour desde el inicio">
              <RotateCcw size={16} />
            </button>

            <button className="tour-playback-btn" onClick={handlePrev} title="Escena anterior (←)">
              <ChevronLeft size={18} />
            </button>

            <button 
              className="tour-playback-btn tour-btn-play-pause" 
              onClick={() => setIsPlaying(p => !p)}
              title={isPlaying ? "Pausar video (Espacio)" : "Reanudar video (Espacio)"}
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} style={{ marginLeft: '2px' }} />}
            </button>

            <button className="tour-playback-btn" onClick={handleNext} title="Siguiente escena (→)">
              <ChevronRight size={18} />
            </button>

            <span className="tour-time-display">
              Escena {currentSceneIndex + 1} de {TOUR_SCENES.length}
            </span>
          </div>

          <div className="tour-playback-right">
            <button 
              className={`tour-speed-pill ${playbackSpeed === 1 ? 'active' : ''}`}
              onClick={() => setPlaybackSpeed(1)}
            >
              1.0x
            </button>
            <button 
              className={`tour-speed-pill ${playbackSpeed === 1.5 ? 'active' : ''}`}
              onClick={() => setPlaybackSpeed(1.5)}
            >
              1.5x
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// SUB-COMPONENTE: Cursor Virtual que Simula la Interacción del Usuario
// =============================================================================
function TourVirtualCursor({ mockupType, progress }) {
  let x = 50;
  let y = 50;
  let clicking = false;

  if (mockupType === 'servicios') {
    x = 35 + (progress * 0.3);
    y = 40 + (progress * 0.2);
    clicking = progress > 30 && progress < 45;
  } else if (mockupType === 'infraestructura') {
    x = 25 + (progress * 0.45);
    y = 55;
    clicking = progress > 40 && progress < 55;
  } else if (mockupType === 'sectores') {
    x = 65;
    y = 35 + (progress * 0.25);
    clicking = progress > 35 && progress < 50;
  } else if (mockupType === 'asignaciones') {
    x = 45;
    y = 40 + (progress * 0.2);
    clicking = progress > 25 && progress < 40;
  } else if (mockupType === 'auditoria') {
    x = 48; 
    y = 36;
    clicking = progress > 20 && progress < 35;
  } else if (mockupType === 'sync') {
    x = 78; 
    y = 78;
    clicking = progress > 40 && progress < 55;
  }

  return (
    <div 
      className={`tour-virtual-cursor ${clicking ? 'clicking' : ''}`}
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <div className="tour-cursor-icon">
        <MousePointer2 size={24} />
      </div>
      {clicking && <div className="tour-click-ripple" />}
    </div>
  );
}

// =============================================================================
// SUB-COMPONENTE: Canvas Visual de Simulación en Alta Fidelidad
// =============================================================================
function TourSimulationCanvas({ mockupType, progress }) {
  return (
    <div className="tour-canvas-container">
      {/* 1. MOCKUP DE PESTAÑA 1 (SERVICIOS Y DEMANDA) */}
      {mockupType === 'servicios' && (
        <div className="sim-screen sim-servicios-view">
          <div className="sim-kpi-row">
            <div className="sim-kpi-card">
              <span className="lbl">Servicios Entregados</span>
              <span className="val">23,701</span>
              <span className="badge">100% Entregables</span>
            </div>
            <div className="sim-kpi-card green">
              <span className="lbl">Ingresos Deduplicados</span>
              <span className="val">$18.9M MXN</span>
              <span className="badge">Sin doble conteo</span>
            </div>
            <div className="sim-kpi-card purple">
              <span className="lbl">Con Sistema (SM)</span>
              <span className="val">83.5%</span>
              <span className="badge">19,790 servicios</span>
            </div>
          </div>

          <div className="sim-dual-charts">
            <div className="sim-chart-card">
              <strong>Distribución de Cobertura</strong>
              <div className="sim-donut-mock">
                <div className="donut-circle" />
                <div className="donut-legend">
                  <span>🔵 SM + PN (68.2%)</span>
                  <span>🟡 Solo SM (15.3%)</span>
                  <span>🟢 Solo PN (14.2%)</span>
                  <span>🔴 Sin Asignar (2.3%)</span>
                </div>
              </div>
            </div>
            <div className="sim-chart-card">
              <strong>Evolución Mensual (Series 400-800)</strong>
              <div className="sim-bars-mock">
                <div className="bar b1" />
                <div className="bar b2" />
                <div className="bar b3" />
                <div className="bar b4" />
                <div className="bar b5" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. MOCKUP DE PESTAÑA 2 (INFRAESTRUCTURA M-M) */}
      {mockupType === 'infraestructura' && (
        <div className="sim-screen sim-infra-view">
          <div className="sim-infra-kpis">
            <div className="sim-infra-kpi">
              <Cpu size={14} />
              <span>140 Sistemas</span>
            </div>
            <div className="sim-infra-kpi purple">
              <Award size={14} />
              <span>44 Patrones</span>
            </div>
            <div className="sim-infra-kpi green">
              <Network size={14} />
              <span>225 Enlaces</span>
            </div>
            <div className="sim-infra-kpi amber">
              <span>51 Multi-Patrón (36.4%)</span>
            </div>
          </div>

          <div className="sim-subtabs-row">
            <span className="sim-subtab">Por Sistema</span>
            <span className="sim-subtab">Por Patrón</span>
            <span className={`sim-subtab ${progress > 30 ? 'active' : ''}`}>
              Matriz Inter-Dirección
            </span>
            <span className="sim-subtab">Catálogo M-M</span>
          </div>

          {/* Matriz de calor simulada */}
          <div className="sim-matrix-grid">
            <div className="matrix-cell head">Dirección</div>
            <div className="matrix-cell head">D400</div>
            <div className="matrix-cell head">D500</div>
            <div className="matrix-cell head">D700</div>
            <div className="matrix-cell">S410</div>
            <div className="matrix-cell active-dark">12</div>
            <div className="matrix-cell">0</div>
            <div className="matrix-cell active-light">3</div>
            <div className="matrix-cell">S740</div>
            <div className="matrix-cell">0</div>
            <div className="matrix-cell">0</div>
            <div className="matrix-cell active-dark">19</div>
          </div>
        </div>
      )}

      {/* 3. MOCKUP DE PESTAÑA 3 (SECTORES ATENDIDOS) */}
      {mockupType === 'sectores' && (
        <div className="sim-screen sim-servicios-view">
          <div className="sim-kpi-row">
            <div className="sim-kpi-card green">
              <span className="lbl">Eje I: Bienestar & Salud</span>
              <span className="val">28.4%</span>
              <span className="badge">Salud, Ambiente</span>
            </div>
            <div className="sim-kpi-card" style={{ color: '#f59e0b' }}>
              <span className="lbl">Eje II: Comercio</span>
              <span className="val">34.1%</span>
              <span className="badge">Exportación, Aduanas</span>
            </div>
            <div className="sim-kpi-card purple">
              <span className="lbl">Eje III: Competitividad</span>
              <span className="val">37.5%</span>
              <span className="badge">Industria y Energía</span>
            </div>
          </div>

          <div className="sim-table-mock">
            <div className="sim-table-row head">
              <span>Sector Económico</span>
              <span>Eje Prioritario</span>
              <span>Demanda Ponderada</span>
              <span>Ingresos</span>
            </div>
            <div className="sim-table-row highlight-row">
              <strong>Manufactura e Industria Automotriz</strong>
              <span>Eje III: Competitividad</span>
              <strong className="code">8,412 serv</strong>
              <span>$7.12M MXN</span>
            </div>
            <div className="sim-table-row">
              <strong>Sector Salud, Farmacéutico y Clínico</strong>
              <span>Eje I: Bienestar</span>
              <strong className="code">4,890 serv</strong>
              <span>$4.25M MXN</span>
            </div>
          </div>
        </div>
      )}

      {/* 4. MOCKUP DE PESTAÑA 4 (GESTIÓN DE ASIGNACIONES) */}
      {mockupType === 'asignaciones' && (
        <div className="sim-screen sim-servicios-view">
          <div className="sim-kpi-row">
            <div className="sim-kpi-card">
              <span className="lbl">1. Catálogo de Servicios</span>
              <span className="val">5,676</span>
              <span className="badge">Total Activos</span>
            </div>
            <div className="sim-kpi-card green">
              <span className="lbl">2. SM + PN</span>
              <span className="val">3,874 (68.2%)</span>
              <span className="badge">🟢 Cobertura Completa</span>
            </div>
            <div className="sim-kpi-card" style={{ color: '#f59e0b' }}>
              <span className="lbl">3. SM o PN</span>
              <span className="val">1,671 (29.4%)</span>
              <span className="badge">🟡 Solo SM o PN</span>
            </div>
            <div className="sim-kpi-card" style={{ color: '#ef4444' }}>
              <span className="lbl">4. Sin Asignar</span>
              <span className="val">131 (2.3%)</span>
              <span className="badge">🔴 Requiere Asignación</span>
            </div>
          </div>

          <div className="sim-table-mock">
            <div className="sim-table-row head">
              <span>CIS & Código</span>
              <span>Descripción de Servicio</span>
              <span>Sistema Asignado</span>
              <span>Estado</span>
            </div>
            <div className={`sim-table-row ${progress > 25 ? 'highlight-row' : ''}`}>
              <strong className="code">C000104</strong>
              <span>Calibración de Bloques Patrón</span>
              <span>[S-740-01] Interferómetro</span>
              <span className="badge" style={{ background: '#dcfce7', color: '#15803d' }}>SM + PN</span>
            </div>
            <div className="sim-table-row">
              <strong className="code">C000882</strong>
              <span>Medición de Atenuación Óptica</span>
              <span style={{ color: '#ef4444' }}>⚠️ Sin Sistema</span>
              <span className="badge" style={{ background: '#fee2e2', color: '#dc2626' }}>Sin Asignar</span>
            </div>
          </div>
        </div>
      )}

      {/* 5. MOCKUP DE PESTAÑA 5 (AUDITORÍA POR CIS) */}
      {mockupType === 'auditoria' && (
        <div className="sim-screen sim-audit-view">
          <div className="sim-search-bar">
            <span>🔍 Buscar folio CIS:</span>
            <div className="sim-input-mock">
              {progress > 20 ? 'C000451' : 'Escriba un folio...'}
              <span className="sim-cursor-blink">|</span>
            </div>
          </div>

          <div className="sim-table-mock">
            <div className="sim-table-row head">
              <span>Folio CIS</span>
              <span>Dirección</span>
              <span>Sistema de Medición</span>
              <span>Patrón Nacional</span>
            </div>
            <div className={`sim-table-row ${progress > 25 ? 'highlight-row' : ''}`}>
              <strong className="code">C000451</strong>
              <span>740 Dimensional</span>
              <span>Máquina Medidora por Coordenadas</span>
              <span className="pn-tag">PN-04 Longitud</span>
            </div>
            <div className="sim-table-row">
              <strong className="code">C000452</strong>
              <span>510 Eléctrica</span>
              <span>Puente de Resistencia</span>
              <span className="pn-tag">PN-01 Voltaje</span>
            </div>
          </div>
        </div>
      )}

      {/* 6. MOCKUP DE PESTAÑA 6 (ESTRATEGIA & CARTERA) */}
      {mockupType === 'estrategia' && (
        <div className="sim-screen sim-servicios-view">
          <div className="sim-kpi-row">
            <div className="sim-kpi-card">
              <span className="lbl">Cartera 2610K2H0001</span>
              <span className="val">62 SM</span>
              <span className="badge">428 Equipos</span>
            </div>
            <div className="sim-kpi-card purple">
              <span className="lbl">Líneas & Proyectos</span>
              <span className="val">24 LT / 85 P</span>
              <span className="badge">Trazabilidad 0..N</span>
            </div>
            <div className="sim-kpi-card green">
              <span className="lbl">Convenios 2026</span>
              <span className="val">33 Vigentes</span>
              <span className="badge">10 En Proceso</span>
            </div>
          </div>

          <div className="sim-table-mock">
            <div className="sim-table-row head">
              <span>Línea de Trabajo</span>
              <span>Proyectos</span>
              <span>Vertiente Cartera</span>
              <span>Vínculo</span>
            </div>
            <div className={`sim-table-row ${progress > 30 ? 'highlight-row' : ''}`}>
              <strong>LT 4 · Alimentos</strong>
              <span>11 proyectos</span>
              <span>Mejora / Nuevo SM</span>
              <span className="pn-tag">SM + PN</span>
            </div>
            <div className="sim-table-row">
              <strong>LT 24 · Micro-manufactura</strong>
              <span>8 proyectos</span>
              <span>Reemplazo SM</span>
              <span className="pn-tag">Convenio CGC</span>
            </div>
          </div>
        </div>
      )}

      {/* 7. MOCKUP DE PESTAÑA 7 (SALUD & IMPACTO) */}
      {mockupType === 'salud' && (
        <div className="sim-screen sim-servicios-view">
          <div className="sim-kpi-row">
            <div className="sim-kpi-card green">
              <span className="lbl">Equipos Reales</span>
              <span className="val">1,809</span>
              <span className="badge">Búsqueda SQL</span>
            </div>
            <div className="sim-kpi-card" style={{ color: '#d97706' }}>
              <span className="lbl">Parciales</span>
              <span className="val">Operando</span>
              <span className="badge">Con condición</span>
            </div>
            <div className="sim-kpi-card" style={{ color: '#dc2626' }}>
              <span className="lbl">Dañados</span>
              <span className="val">Alerta CIS</span>
              <span className="badge">Impacto por Área/Lab</span>
            </div>
          </div>

          <div className="sim-table-mock">
            <div className="sim-table-row head">
              <span>CIS Afectado</span>
              <span>Área / Lab</span>
              <span>Origen</span>
              <span>Condición Operativa</span>
            </div>
            <div className={`sim-table-row ${progress > 30 ? 'highlight-row' : ''}`}>
              <strong className="code">410-E009-001-CC</strong>
              <span>410 / Eléctrica</span>
              <span>SM Parcial</span>
              <span>Sustitución + ↑ Incertidumbre</span>
            </div>
            <div className="sim-table-row">
              <strong className="code">730-F007-114-CC</strong>
              <span>730 / Masa</span>
              <span>Equipo Dañado</span>
              <span>↑ Tiempo de entrega</span>
            </div>
          </div>
        </div>
      )}

      {/* 8. MOCKUP DE SINCRONIZACIÓN Y PÍLDORA FLOTANTE */}
      {mockupType === 'sync' && (
        <div className="sim-screen sim-sync-view">
          <div className="sim-page-scroll-mock">
            <div className="sim-page-content-ghost">
              <div className="ghost-bar w-80" />
              <div className="ghost-bar w-60" />
              <div className="ghost-bar w-90" />
              <div className="ghost-bar w-70" />
            </div>

            {/* Píldora Flotante fija en la esquina */}
            <div className={`sim-floating-pill ${progress > 45 ? 'pill-glow' : ''}`}>
              <div className="pill-dot green" />
              <div className="pill-text">
                <strong>Base de datos en vivo</strong>
                <small>Hora oficial: 15:34:57 (UTC-6)</small>
              </div>
              <button className="pill-btn">
                <RefreshCw size={12} className={progress > 45 ? 'spin-icon' : ''} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
