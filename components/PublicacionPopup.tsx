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
    <div className="absolute bottom-24 left-4 right-4 md:left-auto md:right-4 md:bottom-10 md:w-80 z-40 pointer-events-auto">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-5 shadow-2xl">
        {/* Header */}
        <div className="flex justify-between items-start mb-4">
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full ${
              esCarga
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
            }`}
          >
            {esCarga ? '📦 CARGA' : '🚛 RUTA DISPONIBLE'}
          </span>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-white text-xl leading-none w-7 h-7 flex items-center justify-center"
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
              <p className="text-xs text-gray-500">Origen</p>
              <p className="text-white font-semibold text-sm">{publicacion.origen}</p>
            </div>
          </div>
          <div className="ml-[7px] my-1 border-l border-dashed border-gray-700 h-4" />
          <div className="flex items-start gap-2">
            <span className="mt-1.5 w-2 h-2 rounded-full flex-shrink-0 bg-gray-400" />
            <div>
              <p className="text-xs text-gray-500">Destino</p>
              <p className="text-white font-semibold text-sm">{publicacion.destino}</p>
            </div>
          </div>
        </div>

        {/* Fecha */}
        <div className="mb-3 border-t border-gray-800 pt-3">
          <p className="text-xs text-gray-500">Fecha</p>
          <p className="text-gray-200 text-sm capitalize">{fechaFormateada}</p>
        </div>

        {/* Transporte + Capacidad */}
        {(transporteLabel || publicacion.capacidad_kg) && (
          <div className="mb-3 flex gap-3">
            {transporteLabel && (
              <div className="flex-1">
                <p className="text-xs text-gray-500">{esCarga ? 'Transporte req.' : 'Vehículo'}</p>
                <p className="text-gray-200 text-sm font-semibold">{transporteLabel}</p>
              </div>
            )}
            {publicacion.capacidad_kg && (
              <div>
                <p className="text-xs text-gray-500">{esCarga ? 'Peso' : 'Capacidad'}</p>
                <p className="text-gray-200 text-sm font-semibold">{publicacion.capacidad_kg.toLocaleString('es-CL')} kg</p>
              </div>
            )}
          </div>
        )}

        {/* Extras */}
        {extrasLabels.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {extrasLabels.map(label => (
              <span
                key={label}
                className="px-2 py-0.5 rounded-full text-xs bg-gray-800 border border-gray-700 text-gray-400"
              >
                {label}
              </span>
            ))}
          </div>
        )}

        {/* Descripción */}
        {publicacion.descripcion && (
          <div className="mb-3">
            <p className="text-xs text-gray-500">Descripción</p>
            <p className="text-gray-300 text-sm leading-relaxed">{publicacion.descripcion}</p>
          </div>
        )}

        {/* Publicado por */}
        {publicacion.perfiles?.nombre && (
          <p className="text-xs text-gray-600 mb-3">
            Publicado por {publicacion.perfiles.nombre}
          </p>
        )}

        {/* CTA Contactar */}
        {publicacion.telefono_contacto ? (
          <a
            href={`tel:${publicacion.telefono_contacto}`}
            className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl font-bold text-white transition-colors ${
              esCarga ? 'bg-amber-500 hover:bg-amber-400' : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            📞 Contactar
          </a>
        ) : (
          <p className="text-center text-xs text-gray-600 py-2">Sin teléfono de contacto</p>
        )}
      </div>
    </div>
  );
}
