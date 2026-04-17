'use client';

import dynamic from 'next/dynamic';

// ssr: false evita que Next.js intente pre-renderizar el mapa en el servidor
// durante el build — Mapbox y Supabase son exclusivamente client-side
const MapView = dynamic(() => import('@/components/MapView'), { ssr: false });

export default function Page() {
  return <MapView />;
}