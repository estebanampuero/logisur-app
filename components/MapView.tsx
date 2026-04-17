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

  useEffect(() => {
    if (!isMounted || map.current || !mapContainer.current) return;
    mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!;
    const m = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center: [-72.9369, -41.4717],
      zoom: 8.5,
    });
    m.addControl(new mapboxgl.NavigationControl(), 'top-right');
    m.on('load', () => setMapLoaded(true));
    map.current = m;
  }, [isMounted]);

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
      const color      = esCarga ? '#d97706' : '#059669';
      const colorBg    = esCarga ? 'rgba(217,119,6,0.12)'  : 'rgba(5,150,105,0.12)';
      const colorBgHov = esCarga ? 'rgba(217,119,6,0.25)'  : 'rgba(5,150,105,0.25)';
      const glow       = esCarga ? 'rgba(217,119,6,0.35)'  : 'rgba(5,150,105,0.35)';
      const glowHov    = esCarga ? 'rgba(217,119,6,0.70)'  : 'rgba(5,150,105,0.70)';

      const el = document.createElement('div');
      el.style.cssText = `
        width:40px;height:40px;border-radius:50%;cursor:pointer;
        border:2px solid ${color};background:${colorBg};
        display:flex;align-items:center;justify-content:center;
        font-size:18px;box-shadow:0 2px 12px ${glow};
        transition:box-shadow 0.15s ease,background 0.15s ease;
        backdrop-filter:blur(4px);
      `;
      el.textContent = esCarga ? '📦' : '🚛';

      el.onmouseenter = () => {
        el.style.boxShadow = `0 4px 24px ${glowHov}`;
        el.style.background = colorBgHov;
      };
      el.onmouseleave = () => {
        el.style.boxShadow = `0 2px 12px ${glow}`;
        el.style.background = colorBg;
      };
      el.onclick = () => setSelected(pub);

      const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
        .setLngLat([pub.origen_lng, pub.origen_lat])
        .addTo(map.current!);

      markersRef.current.set(pub.id, marker);
    }
  }, [publicacionesFiltradas]);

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
        paint: { 'line-color': '#059669', 'line-width': 8, 'line-opacity': 0.12 },
      });

      m.addLayer({
        id: 'routes-line',
        type: 'line',
        source: 'routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#059669',
          'line-width': 2.5,
          'line-opacity': 0.9,
          'line-dasharray': [2, 2.5],
        },
      });

      m.addLayer({
        id: 'routes-hitarea',
        type: 'line',
        source: 'routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#059669', 'line-width': 24, 'line-opacity': 0.001 },
      });
    }
  }, [publicacionesFiltradas, mapLoaded]);

  useEffect(() => {
    const m = map.current;
    if (!m || !mapLoaded) return;

    const onEnter = (e: mapboxgl.MapMouseEvent & { features?: Array<{ properties: Record<string, unknown> | null }> }) => {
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
      <div className="w-screen h-screen bg-white flex flex-col items-center justify-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">LogiSur</h1>
        <p className="text-xs text-gray-400 tracking-wide">Coordinación de Territorios Fragmentados</p>
        <p className="text-emerald-500 text-sm font-medium animate-pulse mt-2">Cargando mapa...</p>
      </div>
    );
  }

  const totalCargas = publicacionesFiltradas.filter(p => p.tipo === 'carga').length;
  const totalRutas  = publicacionesFiltradas.filter(p => p.tipo === 'ruta').length;
  const displayPub  = selected ?? hovered;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-gray-100">
      <div ref={mapContainer} className="absolute inset-0 w-full h-full" />

      {/* ── Header ─────────────────────────────────────────── */}
      <div className="absolute top-0 left-0 w-full px-3 py-3 sm:px-4 sm:py-3 z-10 pointer-events-none">
        <div className="flex items-center justify-between gap-2">
          <div className="bg-white/80 backdrop-blur-xl border border-white/60 shadow-sm rounded-2xl px-4 py-2.5 min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-gray-900 leading-none tracking-tight">LogiSur</h1>
            <p className="text-[10px] text-gray-400 mt-0.5 hidden sm:block">Coordinación de Territorios Fragmentados</p>
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5 flex-shrink-0">
            {user ? (
              <>
                <span className="text-[10px] sm:text-xs text-gray-700 bg-white/80 backdrop-blur-xl px-2.5 sm:px-3 py-2 rounded-xl border border-white/60 shadow-sm max-w-[120px] sm:max-w-none truncate font-medium">
                  {perfil?.nombre || user.email}
                </span>
                <button
                  onClick={() => supabase.auth.signOut()}
                  className="text-[10px] sm:text-xs text-gray-500 hover:text-gray-800 bg-white/80 backdrop-blur-xl px-2.5 py-2 rounded-xl border border-white/60 shadow-sm transition-colors whitespace-nowrap font-medium"
                >
                  Salir
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowAuth(true)}
                className="text-[10px] sm:text-xs text-gray-700 hover:text-gray-900 bg-white/80 backdrop-blur-xl px-3 py-2 rounded-xl border border-white/60 shadow-sm transition-colors whitespace-nowrap font-semibold"
              >
                Iniciar sesión
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Stats + Filtros ─────────────────────────────────── */}
      <div className="absolute top-[62px] sm:top-[66px] left-3 sm:left-4 z-10 flex flex-wrap gap-1.5 sm:gap-2 items-center">
        <div className="bg-white/80 backdrop-blur-xl border border-white/60 shadow-sm rounded-xl px-2.5 sm:px-3 py-1.5">
          <p className="text-[10px] sm:text-xs font-bold text-amber-600">📦 {totalCargas} Cargas</p>
        </div>
        <div className="bg-white/80 backdrop-blur-xl border border-white/60 shadow-sm rounded-xl px-2.5 sm:px-3 py-1.5">
          <p className="text-[10px] sm:text-xs font-bold text-emerald-600">🚛 {totalRutas} Rutas</p>
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold border shadow-sm transition-all backdrop-blur-xl ${
            activeFilterCount > 0
              ? 'bg-emerald-500 border-emerald-400 text-white shadow-emerald-200'
              : 'bg-white/80 border-white/60 text-gray-600 hover:text-gray-900'
          }`}
        >
          ⚙ Filtros
          {activeFilterCount > 0 && (
            <span className="bg-white text-emerald-600 text-[9px] sm:text-[10px] font-black w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full flex items-center justify-center">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Panel de filtros ────────────────────────────────── */}
      {showFilters && (
        <div className="absolute top-[100px] sm:top-[106px] left-2 right-2 sm:left-4 sm:right-auto sm:w-72 z-20 bg-white/90 backdrop-blur-2xl border border-white/60 rounded-2xl shadow-2xl overflow-y-auto max-h-[65vh] sm:max-h-[calc(100vh-180px)]">
          <div className="p-3 sm:p-4">
            <div className="flex justify-between items-center mb-3 sm:mb-4">
              <h3 className="text-sm font-bold text-gray-900">Filtros</h3>
              <div className="flex items-center gap-3">
                {activeFilterCount > 0 && (
                  <button onClick={limpiarFiltros} className="text-xs text-emerald-500 hover:text-emerald-700 font-semibold transition-colors">
                    Limpiar todo
                  </button>
                )}
                <button onClick={() => setShowFilters(false)} className="text-gray-400 hover:text-gray-700 text-lg leading-none transition-colors">
                  &times;
                </button>
              </div>
            </div>

            {/* Tipo */}
            <div className="mb-3 sm:mb-4">
              <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Tipo</p>
              <div className="flex gap-1">
                {(['todos', 'carga', 'ruta'] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setFiltroTipo(t)}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                      filtroTipo === t
                        ? t === 'carga' ? 'bg-amber-500 text-white shadow-sm'
                          : t === 'ruta' ? 'bg-emerald-500 text-white shadow-sm'
                          : 'bg-gray-700 text-white shadow-sm'
                        : 'bg-gray-100 text-gray-500 hover:text-gray-800 hover:bg-gray-200'
                    }`}
                  >
                    {t === 'todos' ? 'Todos' : t === 'carga' ? '📦 Carga' : '🚛 Ruta'}
                  </button>
                ))}
              </div>
            </div>

            {/* Tipo de transporte */}
            <div className="mb-3 sm:mb-4">
              <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Transporte</p>
              <div className="flex flex-wrap gap-1.5">
                {TIPOS_TRANSPORTE.map(t => {
                  const active = filtroTransportes.includes(t.value);
                  return (
                    <button
                      key={t.value}
                      onClick={() => toggleFiltroTransporte(t.value)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                        active
                          ? 'bg-emerald-500 border-emerald-400 text-white shadow-sm'
                          : 'bg-white/70 border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-white'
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
              <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Características</p>
              <div className="flex flex-wrap gap-1.5">
                {EXTRAS_OPTIONS.map(ex => {
                  const active = filtroExtras.includes(ex.value);
                  return (
                    <button
                      key={ex.value}
                      onClick={() => toggleFiltroExtra(ex.value)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                        active
                          ? 'bg-emerald-500 border-emerald-400 text-white shadow-sm'
                          : 'bg-white/70 border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-white'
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
              <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Fecha</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Desde</label>
                  <input
                    type="date"
                    value={filtroFechaMin}
                    onChange={e => setFiltroFechaMin(e.target.value)}
                    className="w-full p-2 bg-white/70 border border-gray-200 rounded-lg text-gray-800 text-xs focus:outline-none focus:border-emerald-400 focus:bg-white transition-colors"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Hasta</label>
                  <input
                    type="date"
                    value={filtroFechaMax}
                    onChange={e => setFiltroFechaMax(e.target.value)}
                    className="w-full p-2 bg-white/70 border border-gray-200 rounded-lg text-gray-800 text-xs focus:outline-none focus:border-emerald-400 focus:bg-white transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* Capacidad mínima */}
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Capacidad mínima</p>
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  placeholder="ej: 500"
                  value={filtroCapacidadMin}
                  onChange={e => setFiltroCapacidadMin(e.target.value)}
                  className="w-full p-2 pr-10 bg-white/70 border border-gray-200 rounded-lg text-gray-800 text-xs placeholder-gray-400 focus:outline-none focus:border-emerald-400 focus:bg-white transition-colors"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs font-semibold">kg</span>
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
          className="bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white px-6 sm:px-8 py-3.5 sm:py-4 rounded-full shadow-lg shadow-emerald-200 font-bold text-base sm:text-lg transition-all border border-emerald-400/50 w-full sm:w-auto max-w-sm"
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
