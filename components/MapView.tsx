'use client';

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Publicacion } from '@/lib/types';
import { TIPOS_TRANSPORTE, EXTRAS_OPTIONS } from '@/lib/types';
import AuthModal from './AuthModal';
import PublicarModal from './PublicarModal';
import PublicacionPopup from './PublicacionPopup';

export default function MapView() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Map<string, mapboxgl.Marker>>(new Map());
  // Ref siempre actualizado — usado en handlers de Mapbox sin stale closures
  const publicacionesRef = useRef<Publicacion[]>([]);
  const [mapLoaded, setMapLoaded] = useState(false);

  const [isMounted, setIsMounted] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [perfil, setPerfil] = useState<{ nombre: string; telefono: string | null } | null>(null);
  const [publicaciones, setPublicaciones] = useState<Publicacion[]>([]);
  const [selected, setSelected] = useState<Publicacion | null>(null);
  const [hovered, setHovered] = useState<Publicacion | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [showPublicar, setShowPublicar] = useState(false);

  // Filter state
  const [showFilters, setShowFilters] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'carga' | 'ruta'>('todos');
  const [filtroTransportes, setFiltroTransportes] = useState<string[]>([]);
  const [filtroExtras, setFiltroExtras] = useState<string[]>([]);
  const [filtroFechaMin, setFiltroFechaMin] = useState('');
  const [filtroFechaMax, setFiltroFechaMax] = useState('');
  const [filtroCapacidadMin, setFiltroCapacidadMin] = useState('');

  const activeFilterCount = [
    filtroTipo !== 'todos',
    filtroTransportes.length > 0,
    filtroExtras.length > 0,
    filtroFechaMin !== '',
    filtroFechaMax !== '',
    filtroCapacidadMin !== '',
  ].filter(Boolean).length;

  function limpiarFiltros() {
    setFiltroTipo('todos');
    setFiltroTransportes([]);
    setFiltroExtras([]);
    setFiltroFechaMin('');
    setFiltroFechaMax('');
    setFiltroCapacidadMin('');
  }

  function toggleFiltroTransporte(v: string) {
    setFiltroTransportes(prev => prev.includes(v) ? prev.filter(x => x !== v) : [...prev, v]);
  }

  function toggleFiltroExtra(v: string) {
    setFiltroExtras(prev => prev.includes(v) ? prev.filter(x => x !== v) : [...prev, v]);
  }

  const publicacionesFiltradas = useMemo(() => {
    return publicaciones.filter(p => {
      if (filtroTipo !== 'todos' && p.tipo !== filtroTipo) return false;
      if (filtroTransportes.length > 0 && !filtroTransportes.includes(p.tipo_transporte ?? '')) return false;
      if (filtroExtras.length > 0 && !filtroExtras.every(e => (p.extras ?? []).includes(e))) return false;
      if (filtroFechaMin && p.fecha < filtroFechaMin) return false;
      if (filtroFechaMax && p.fecha > filtroFechaMax) return false;
      if (filtroCapacidadMin && (p.capacidad_kg ?? 0) < parseInt(filtroCapacidadMin)) return false;
      return true;
    });
  }, [publicaciones, filtroTipo, filtroTransportes, filtroExtras, filtroFechaMin, filtroFechaMax, filtroCapacidadMin]);

  useEffect(() => {
    publicacionesRef.current = publicacionesFiltradas;
  }, [publicacionesFiltradas]);

  useEffect(() => { setIsMounted(true); }, []);

  // Auth state
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        const { data } = await supabase
          .from('perfiles')
          .select('nombre, telefono')
          .eq('id', currentUser.id)
          .single();
        setPerfil(data);
      } else {
        setPerfil(null);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Fetch + realtime
  const fetchPublicaciones = useCallback(async () => {
    const { data, error } = await supabase
      .from('publicaciones')
      .select('*')
      .eq('estado', 'activa')
      .order('created_at', { ascending: false });
    if (error) console.error('fetchPublicaciones error:', error);
    if (data) setPublicaciones(data as Publicacion[]);
  }, []);

  useEffect(() => {
    fetchPublicaciones();
    const channel = supabase
      .channel('publicaciones_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'publicaciones' }, fetchPublicaciones)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchPublicaciones]);

  // Init map
  useEffect(() => {
    if (!isMounted || map.current || !mapContainer.current) return;
    mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!;
    const m = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [-72.9369, -41.4717],
      zoom: 8.5,
    });
    m.addControl(new mapboxgl.NavigationControl(), 'top-right');
    m.on('load', () => setMapLoaded(true));
    map.current = m;
  }, [isMounted]);

  // Sync markers — cada icono queda exactamente en su coordenada de origen
  useEffect(() => {
    if (!map.current) return;

    const activeIds = new Set(publicacionesFiltradas.map(p => p.id));

    for (const [id, marker] of markersRef.current) {
      if (!activeIds.has(id)) { marker.remove(); markersRef.current.delete(id); }
    }

    for (const pub of publicacionesFiltradas) {
      if (markersRef.current.has(pub.id)) continue;
      if (pub.origen_lat == null || pub.origen_lng == null) continue;

      const esCarga    = pub.tipo === 'carga';
      const color      = esCarga ? '#f59e0b' : '#10b981';
      const colorBg    = esCarga ? 'rgba(245,158,11,0.15)'  : 'rgba(16,185,129,0.15)';
      const colorBgHov = esCarga ? 'rgba(245,158,11,0.30)'  : 'rgba(16,185,129,0.30)';
      const glow       = esCarga ? 'rgba(245,158,11,0.45)'  : 'rgba(16,185,129,0.45)';
      const glowHov    = esCarga ? 'rgba(245,158,11,0.85)'  : 'rgba(16,185,129,0.85)';

      // Un solo div anclado por Mapbox — sin transform para que el ícono
      // no se desplace nunca de su coordenada exacta
      const el = document.createElement('div');
      el.style.cssText = `
        width:40px;height:40px;border-radius:50%;cursor:pointer;
        border:2.5px solid ${color};background:${colorBg};
        display:flex;align-items:center;justify-content:center;
        font-size:18px;box-shadow:0 0 14px ${glow};
        transition:box-shadow 0.15s ease,background 0.15s ease;
      `;
      el.textContent = esCarga ? '📦' : '🚛';

      el.onmouseenter = () => {
        el.style.boxShadow = `0 0 28px ${glowHov}`;
        el.style.background = colorBgHov;
      };
      el.onmouseleave = () => {
        el.style.boxShadow = `0 0 14px ${glow}`;
        el.style.background = colorBg;
      };
      el.onclick = () => setSelected(pub);

      const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
        .setLngLat([pub.origen_lng, pub.origen_lat])
        .addTo(map.current!);

      markersRef.current.set(pub.id, marker);
    }
  }, [publicacionesFiltradas]);

  // Draw route lines (filtered)
  useEffect(() => {
    const m = map.current;
    if (!m || !mapLoaded) return;

    const rutas = publicacionesFiltradas.filter(
      p =>
        p.tipo === 'ruta' &&
        p.origen_lat != null && p.origen_lng != null &&
        p.destino_lat != null && p.destino_lng != null
    );

    const features: GeoJSON.Feature<GeoJSON.LineString>[] = rutas.map(p => ({
      type: 'Feature',
      properties: { id: p.id },
      geometry: {
        type: 'LineString',
        coordinates: [
          [p.origen_lng!, p.origen_lat!],
          [p.destino_lng!, p.destino_lat!],
        ],
      },
    }));

    const geojson: GeoJSON.FeatureCollection<GeoJSON.LineString> = {
      type: 'FeatureCollection',
      features,
    };

    const src = m.getSource('routes') as mapboxgl.GeoJSONSource | undefined;
    if (src) {
      src.setData(geojson);
    } else {
      m.addSource('routes', { type: 'geojson', data: geojson });

      m.addLayer({
        id: 'routes-glow',
        type: 'line',
        source: 'routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#10b981', 'line-width': 8, 'line-opacity': 0.15 },
      });

      m.addLayer({
        id: 'routes-line',
        type: 'line',
        source: 'routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#10b981',
          'line-width': 2.5,
          'line-opacity': 0.85,
          'line-dasharray': [2, 2.5],
        },
      });

      // Área invisible ancha para facilitar el hover en móvil y desktop
      m.addLayer({
        id: 'routes-hitarea',
        type: 'line',
        source: 'routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#10b981', 'line-width': 24, 'line-opacity': 0.001 },
      });
    }
  }, [publicacionesFiltradas, mapLoaded]);

  // Popup al pasar el mouse sobre una ruta
  useEffect(() => {
    const m = map.current;
    if (!m || !mapLoaded) return;

    const onEnter = (e: mapboxgl.MapMouseEvent & { features?: mapboxgl.MapboxGeoJSONFeature[] }) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (!id) return;
      const pub = publicacionesRef.current.find(p => p.id === id);
      if (pub) { setHovered(pub); m.getCanvas().style.cursor = 'pointer'; }
    };
    const onLeave = () => { setHovered(null); m.getCanvas().style.cursor = ''; };

    m.on('mouseenter', 'routes-hitarea', onEnter);
    m.on('mouseleave', 'routes-hitarea', onLeave);
    return () => {
      m.off('mouseenter', 'routes-hitarea', onEnter);
      m.off('mouseleave', 'routes-hitarea', onLeave);
    };
  }, [mapLoaded]);

  function handlePublicarClick() {
    if (!user) setShowAuth(true);
    else setShowPublicar(true);
  }

  if (!isMounted) {
    return (
      <div className="w-screen h-screen bg-gray-900 flex items-center justify-center">
        <p className="text-emerald-500 font-bold animate-pulse text-sm px-4 text-center">
          Cargando plataforma territorial...
        </p>
      </div>
    );
  }

  const totalCargas = publicacionesFiltradas.filter(p => p.tipo === 'carga').length;
  const totalRutas  = publicacionesFiltradas.filter(p => p.tipo === 'ruta').length;
  const displayPub  = selected ?? hovered;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-gray-900">
      <div ref={mapContainer} className="absolute inset-0 w-full h-full" />

      {/* ── Header ─────────────────────────────────────────── */}
      <div className="absolute top-0 left-0 w-full px-3 py-3 sm:px-4 sm:py-4 z-10 pointer-events-none">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold text-white drop-shadow-lg leading-tight">LogiSur</h1>
            <p className="text-[10px] sm:text-xs text-gray-300 drop-shadow hidden sm:block">
              Coordinación de Territorios Fragmentados
            </p>
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            {user ? (
              <>
                <span className="text-[10px] sm:text-xs text-gray-300 bg-gray-900/80 backdrop-blur px-2 sm:px-3 py-1.5 rounded-lg border border-gray-700 max-w-[120px] sm:max-w-none truncate">
                  {perfil?.nombre || user.email}
                </span>
                <button
                  onClick={() => supabase.auth.signOut()}
                  className="text-[10px] sm:text-xs text-gray-400 hover:text-white bg-gray-900/80 backdrop-blur px-2 sm:px-2.5 py-1.5 rounded-lg border border-gray-700 transition-colors whitespace-nowrap"
                >
                  Salir
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowAuth(true)}
                className="text-[10px] sm:text-xs text-gray-300 hover:text-white bg-gray-900/80 backdrop-blur px-2 sm:px-3 py-1.5 rounded-lg border border-gray-700 transition-colors whitespace-nowrap"
              >
                Iniciar sesión
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Stats + botón Filtros ───────────────────────────── */}
      <div className="absolute top-[56px] sm:top-[72px] left-3 sm:left-4 z-10 flex flex-wrap gap-1.5 sm:gap-2 items-center">
        <div className="bg-gray-900/80 backdrop-blur border border-amber-500/30 rounded-lg px-2 sm:px-3 py-1 sm:py-1.5">
          <p className="text-[10px] sm:text-xs font-bold text-amber-400">📦 {totalCargas} Cargas</p>
        </div>
        <div className="bg-gray-900/80 backdrop-blur border border-emerald-500/30 rounded-lg px-2 sm:px-3 py-1 sm:py-1.5">
          <p className="text-[10px] sm:text-xs font-bold text-emerald-400">🚛 {totalRutas} Rutas</p>
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-bold border transition-colors backdrop-blur ${
            activeFilterCount > 0
              ? 'bg-emerald-600/90 border-emerald-500 text-white'
              : 'bg-gray-900/80 border-gray-700 text-gray-300 hover:text-white'
          }`}
        >
          ⚙ Filtros
          {activeFilterCount > 0 && (
            <span className="bg-white text-emerald-700 text-[9px] sm:text-[10px] font-black w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full flex items-center justify-center">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Panel de filtros ────────────────────────────────── */}
      {showFilters && (
        <div className="absolute top-[92px] sm:top-[108px] left-2 right-2 sm:left-4 sm:right-auto sm:w-72 z-20 bg-gray-900/95 backdrop-blur border border-gray-700 rounded-2xl shadow-2xl overflow-y-auto max-h-[65vh] sm:max-h-[calc(100vh-200px)]">
          <div className="p-3 sm:p-4">
            <div className="flex justify-between items-center mb-3 sm:mb-4">
              <h3 className="text-sm font-bold text-white">Filtros</h3>
              <div className="flex items-center gap-3">
                {activeFilterCount > 0 && (
                  <button onClick={limpiarFiltros} className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors">
                    Limpiar todo
                  </button>
                )}
                <button onClick={() => setShowFilters(false)} className="text-gray-500 hover:text-white text-lg leading-none">
                  &times;
                </button>
              </div>
            </div>

            {/* Tipo */}
            <div className="mb-3 sm:mb-4">
              <p className="text-xs font-semibold text-gray-400 mb-2">Tipo</p>
              <div className="flex gap-1">
                {(['todos', 'carga', 'ruta'] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setFiltroTipo(t)}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                      filtroTipo === t
                        ? t === 'carga' ? 'bg-amber-500 text-white'
                          : t === 'ruta' ? 'bg-emerald-600 text-white'
                          : 'bg-gray-600 text-white'
                        : 'bg-gray-800 text-gray-400 hover:text-white'
                    }`}
                  >
                    {t === 'todos' ? 'Todos' : t === 'carga' ? '📦 Carga' : '🚛 Ruta'}
                  </button>
                ))}
              </div>
            </div>

            {/* Tipo de transporte */}
            <div className="mb-3 sm:mb-4">
              <p className="text-xs font-semibold text-gray-400 mb-2">Tipo de transporte</p>
              <div className="flex flex-wrap gap-1.5">
                {TIPOS_TRANSPORTE.map(t => {
                  const active = filtroTransportes.includes(t.value);
                  return (
                    <button
                      key={t.value}
                      onClick={() => toggleFiltroTransporte(t.value)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Características */}
            <div className="mb-3 sm:mb-4">
              <p className="text-xs font-semibold text-gray-400 mb-2">Características</p>
              <div className="flex flex-wrap gap-1.5">
                {EXTRAS_OPTIONS.map(ex => {
                  const active = filtroExtras.includes(ex.value);
                  return (
                    <button
                      key={ex.value}
                      onClick={() => toggleFiltroExtra(ex.value)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-300'
                      }`}
                    >
                      {ex.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fecha */}
            <div className="mb-3 sm:mb-4">
              <p className="text-xs font-semibold text-gray-400 mb-2">Fecha</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Desde</label>
                  <input
                    type="date"
                    value={filtroFechaMin}
                    onChange={e => setFiltroFechaMin(e.target.value)}
                    className="w-full p-2 bg-gray-800 border border-gray-600 rounded-lg text-white text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Hasta</label>
                  <input
                    type="date"
                    value={filtroFechaMax}
                    onChange={e => setFiltroFechaMax(e.target.value)}
                    className="w-full p-2 bg-gray-800 border border-gray-600 rounded-lg text-white text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* Capacidad mínima */}
            <div>
              <p className="text-xs font-semibold text-gray-400 mb-2">Capacidad mínima</p>
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  placeholder="ej: 500"
                  value={filtroCapacidadMin}
                  onChange={e => setFiltroCapacidadMin(e.target.value)}
                  className="w-full p-2 pr-10 bg-gray-800 border border-gray-600 rounded-lg text-white text-xs placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs font-semibold">kg</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Popup ───────────────────────────────────────────── */}
      {displayPub && (
        <PublicacionPopup
          publicacion={displayPub}
          onClose={selected ? () => setSelected(null) : undefined}
        />
      )}

      {/* ── CTA ─────────────────────────────────────────────── */}
      <div className="absolute bottom-6 sm:bottom-10 left-1/2 -translate-x-1/2 z-10 px-4 w-full sm:w-auto flex justify-center">
        <button
          onClick={handlePublicarClick}
          className="bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white px-6 sm:px-8 py-3.5 sm:py-4 rounded-full shadow-2xl font-bold text-base sm:text-lg transition-all border-2 border-emerald-400/40 w-full sm:w-auto max-w-sm"
        >
          + Publicar Carga / Ruta
        </button>
      </div>

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onSuccess={() => { setShowAuth(false); setShowPublicar(true); }}
        />
      )}

      {showPublicar && user && (
        <PublicarModal
          userId={user.id}
          telefono={perfil?.telefono ?? undefined}
          onClose={() => setShowPublicar(false)}
          onSuccess={() => { setShowPublicar(false); fetchPublicaciones(); }}
        />
      )}
    </main>
  );
}
