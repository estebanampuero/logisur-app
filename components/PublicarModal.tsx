'use client';

import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import type { TipoPublicacion } from '@/lib/types';
import { TIPOS_TRANSPORTE, EXTRAS_OPTIONS } from '@/lib/types';
import LocationInput from './LocationInput';

interface Props {
  userId: string;
  telefono?: string;
  onClose: () => void;
  onSuccess: () => void;
}

interface Coords {
  text: string;
  lng: number;
  lat: number;
}

export default function PublicarModal({ userId, telefono, onClose, onSuccess }: Props) {
  const [tipo, setTipo] = useState<TipoPublicacion>('carga');
  const [origen, setOrigen] = useState<Coords | null>(null);
  const [destino, setDestino] = useState<Coords | null>(null);
  const [fecha, setFecha] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [telefonoContacto, setTelefonoContacto] = useState(telefono ?? '');
  const [tipoTransporte, setTipoTransporte] = useState('');
  const [capacidadKg, setCapacidadKg] = useState('');
  const [extrasSeleccionados, setExtrasSeleccionados] = useState<string[]>([]);
  const [busquedaTransporte, setBusquedaTransporte] = useState('');
  const [showTransporteDropdown, setShowTransporteDropdown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const transporteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (transporteRef.current && !transporteRef.current.contains(e.target as Node)) {
        setShowTransporteDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function toggleExtra(value: string) {
    setExtrasSeleccionados(prev =>
      prev.includes(value) ? prev.filter(e => e !== value) : [...prev, value]
    );
  }

  const transporteLabel = TIPOS_TRANSPORTE.find(t => t.value === tipoTransporte)?.label ?? '';
  const transportesFiltrados = TIPOS_TRANSPORTE.filter(t =>
    t.label.toLowerCase().includes(busquedaTransporte.toLowerCase())
  );

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    if (!origen) { setError('Selecciona el origen desde las sugerencias.'); return; }
    if (!destino) { setError('Selecciona el destino desde las sugerencias.'); return; }

    setLoading(true);
    setError(null);

    try {
      const { error: insertError } = await supabase.from('publicaciones').insert({
        usuario_id: userId,
        tipo,
        origen: origen.text,
        destino: destino.text,
        origen_lat: origen.lat,
        origen_lng: origen.lng,
        destino_lat: destino.lat,
        destino_lng: destino.lng,
        fecha,
        descripcion: descripcion.trim() || null,
        telefono_contacto: telefonoContacto.trim() || null,
        tipo_transporte: tipoTransporte || null,
        capacidad_kg: capacidadKg ? parseInt(capacidadKg) : null,
        extras: extrasSeleccionados,
      });

      if (insertError) {
        setError(insertError.message);
      } else {
        onSuccess();
      }
    } catch {
      setError('Error de conexión. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  }

  const esCarga = tipo === 'carga';

  return (
    <div className="absolute inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-md shadow-2xl overflow-y-auto max-h-[90vh]">
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-xl font-bold text-white">Nueva publicación</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-2xl leading-none w-8 h-8 flex items-center justify-center"
          >
            &times;
          </button>
        </div>

        {/* Tipo selector */}
        <div className="flex mb-2 bg-gray-800 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setTipo('carga')}
            className={`flex-1 py-3 text-sm font-bold rounded-lg transition-colors ${esCarga ? 'bg-amber-500 text-white shadow' : 'text-gray-400 hover:text-white'}`}
          >
            📦 Tengo una Carga
          </button>
          <button
            type="button"
            onClick={() => setTipo('ruta')}
            className={`flex-1 py-3 text-sm font-bold rounded-lg transition-colors ${!esCarga ? 'bg-emerald-600 text-white shadow' : 'text-gray-400 hover:text-white'}`}
          >
            🚛 Tengo una Ruta
          </button>
        </div>

        <p className="text-xs text-gray-500 mb-5">
          {esCarga
            ? 'Necesitas un transportista para mover tu carga.'
            : 'Tienes espacio disponible en tu vehículo para una ruta.'}
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-900/50 border border-red-500/50 rounded-lg text-red-300 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <LocationInput
            label="Origen"
            placeholder="ej: Puerto Montt, Los Lagos"
            onSelect={(text, [lng, lat]) => setOrigen({ text, lng, lat })}
          />

          <LocationInput
            label="Destino"
            placeholder="ej: Castro, Chiloé"
            onSelect={(text, [lng, lat]) => setDestino({ text, lng, lat })}
          />

          <div>
            <label className="text-xs font-semibold text-gray-400 mb-1 block">Fecha *</label>
            <input
              type="date"
              value={fecha}
              onChange={e => setFecha(e.target.value)}
              required
              className="w-full p-3 bg-gray-800 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Tipo de transporte — buscador */}
          <div ref={transporteRef} className="relative">
            <label className="text-xs font-semibold text-gray-400 mb-1 block">
              {esCarga ? 'Transporte requerido' : 'Tipo de transporte'}
            </label>
            <input
              type="text"
              value={showTransporteDropdown ? busquedaTransporte : transporteLabel}
              onFocus={() => { setShowTransporteDropdown(true); setBusquedaTransporte(''); }}
              onChange={e => setBusquedaTransporte(e.target.value)}
              placeholder="Buscar tipo de transporte..."
              autoComplete="off"
              className="w-full p-3 bg-gray-800 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
            />
            {showTransporteDropdown && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-gray-800 border border-gray-600 rounded-lg max-h-44 overflow-y-auto z-50 shadow-xl">
                <button
                  type="button"
                  onClick={() => { setTipoTransporte(''); setShowTransporteDropdown(false); }}
                  className="w-full text-left px-4 py-2.5 text-sm text-gray-500 hover:bg-gray-700 hover:text-white"
                >
                  Sin especificar
                </button>
                {transportesFiltrados.map(t => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => { setTipoTransporte(t.value); setShowTransporteDropdown(false); }}
                    className={`w-full text-left px-4 py-2.5 text-sm hover:bg-gray-700 hover:text-white transition-colors ${tipoTransporte === t.value ? 'text-emerald-400 bg-gray-700/60' : 'text-gray-300'}`}
                  >
                    {t.label}
                  </button>
                ))}
                {transportesFiltrados.length === 0 && (
                  <p className="px-4 py-3 text-sm text-gray-500">Sin resultados</p>
                )}
              </div>
            )}
          </div>

          {/* Capacidad en kg */}
          <div>
            <label className="text-xs font-semibold text-gray-400 mb-1 block">
              {esCarga ? 'Peso de la carga (kg)' : 'Capacidad disponible (kg)'}
            </label>
            <div className="relative">
              <input
                type="number"
                min="1"
                max="999999"
                placeholder="ej: 500"
                value={capacidadKg}
                onChange={e => setCapacidadKg(e.target.value)}
                className="w-full p-3 pr-12 bg-gray-800 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm font-semibold">kg</span>
            </div>
          </div>

          {/* Extras / Características */}
          <div>
            <label className="text-xs font-semibold text-gray-400 mb-2 block">Características / Extras</label>
            <div className="flex flex-wrap gap-2">
              {EXTRAS_OPTIONS.map(ex => {
                const active = extrasSeleccionados.includes(ex.value);
                return (
                  <button
                    key={ex.value}
                    type="button"
                    onClick={() => toggleExtra(ex.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-gray-800 border-gray-600 text-gray-400 hover:border-gray-500 hover:text-gray-300'
                    }`}
                  >
                    {ex.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-400 mb-1 block">Descripción</label>
            <textarea
              placeholder="ej: Caja de 200 kg de frutas, requiere refrigeración..."
              value={descripcion}
              onChange={e => setDescripcion(e.target.value)}
              rows={3}
              className="w-full p-3 bg-gray-800 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 resize-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-400 mb-1 block">Teléfono de contacto</label>
            <input
              type="tel"
              placeholder="+56912345678"
              value={telefonoContacto}
              onChange={e => setTelefonoContacto(e.target.value)}
              className="w-full p-3 bg-gray-800 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex gap-3 mt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 text-gray-400 font-semibold hover:bg-gray-800 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`flex-1 py-3 font-bold text-white rounded-lg transition-colors disabled:opacity-50 ${esCarga ? 'bg-amber-500 hover:bg-amber-400' : 'bg-emerald-600 hover:bg-emerald-500'}`}
            >
              {loading ? 'Publicando...' : 'Publicar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
