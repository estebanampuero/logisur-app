'use client';

import type { Publicacion } from '@/lib/types';
import { TIPOS_TRANSPORTE, EXTRAS_OPTIONS } from '@/lib/types';

interface Props {
  publicacion: Publicacion;
  onClose?: () => void;
}

export default function PublicacionPopup({ publicacion, onClose }: Props) {
  const esCarga = publicacion.tipo === 'carga';

  const fechaFormateada = new Date(publicacion.fecha + 'T12:00:00').toLocaleDateString('es-CL', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const transporteLabel = TIPOS_TRANSPORTE.find(t => t.value === publicacion.tipo_transporte)?.label;
  const extrasLabels = (publicacion.extras ?? [])
    .map(v => EXTRAS_OPTIONS.find(e => e.value === v)?.label)
    .filter(Boolean) as string[];

  return (
    <div className="absolute bottom-24 left-3 right-3 md:left-auto md:right-4 md:bottom-10 md:w-80 z-40 pointer-events-auto">
      <div className="bg-white/90 backdrop-blur-2xl border border-white/60 rounded-2xl p-5 shadow-2xl shadow-black/10">

        {/* Header */}
        <div className="flex justify-between items-start mb-4">
          <span className={`text-xs font-bold px-3 py-1 rounded-full ${
            esCarga
              ? 'bg-amber-50 text-amber-600 border border-amber-200'
              : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
          }`}>
            {esCarga ? '📦 CARGA' : '🚛 RUTA DISPONIBLE'}
          </span>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-700 text-xl leading-none w-7 h-7 flex items-center justify-center transition-colors"
            >
              &times;
            </button>
          )}
        </div>

        {/* Origen → Destino */}
        <div className="mb-4">
          <div className="flex items-start gap-2">
            <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${esCarga ? 'bg-amber-400' : 'bg-emerald-400'}`} />
            <div>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">Origen</p>
              <p className="text-gray-900 font-semibold text-sm">{publicacion.origen}</p>
            </div>
          </div>
          <div className="ml-[7px] my-1 border-l border-dashed border-gray-200 h-4" />
          <div className="flex items-start gap-2">
            <span className="mt-1.5 w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
            <div>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">Destino</p>
              <p className="text-gray-900 font-semibold text-sm">{publicacion.destino}</p>
            </div>
          </div>
        </div>

        {/* Fecha */}
        <div className="mb-3 border-t border-gray-100 pt-3">
          <p className="text-[10px] text-gray-400 uppercase tracking-wide">Fecha</p>
          <p className="text-gray-700 text-sm capitalize">{fechaFormateada}</p>
        </div>

        {/* Transporte + Capacidad */}
        {(transporteLabel || publicacion.capacidad_kg) && (
          <div className="mb-3 flex gap-3">
            {transporteLabel && (
              <div className="flex-1">
                <p className="text-[10px] text-gray-400 uppercase tracking-wide">{esCarga ? 'Transporte req.' : 'Vehículo'}</p>
                <p className="text-gray-800 text-sm font-semibold">{transporteLabel}</p>
              </div>
            )}
            {publicacion.capacidad_kg && (
              <div>
                <p className="text-[10px] text-gray-400 uppercase tracking-wide">{esCarga ? 'Peso' : 'Capacidad'}</p>
                <p className="text-gray-800 text-sm font-semibold">{publicacion.capacidad_kg.toLocaleString('es-CL')} kg</p>
              </div>
            )}
          </div>
        )}

        {/* Extras */}
        {extrasLabels.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {extrasLabels.map(label => (
              <span key={label} className="px-2 py-0.5 rounded-full text-xs bg-gray-100 border border-gray-200 text-gray-500">
                {label}
              </span>
            ))}
          </div>
        )}

        {/* Descripción */}
        {publicacion.descripcion && (
          <div className="mb-3">
            <p className="text-[10px] text-gray-400 uppercase tracking-wide">Descripción</p>
            <p className="text-gray-600 text-sm leading-relaxed">{publicacion.descripcion}</p>
          </div>
        )}

        {/* Publicado por */}
        {publicacion.perfiles?.nombre && (
          <p className="text-xs text-gray-400 mb-3">Publicado por {publicacion.perfiles.nombre}</p>
        )}

        {/* CTA */}
        {publicacion.telefono_contacto ? (
          <a
            href={`tel:${publicacion.telefono_contacto}`}
            className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl font-bold text-white transition-colors shadow-sm ${
              esCarga
                ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-100'
                : 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-100'
            }`}
          >
            📞 Contactar
          </a>
        ) : (
          <p className="text-center text-xs text-gray-400 py-2">Sin teléfono de contacto</p>
        )}
      </div>
    </div>
  );
}
