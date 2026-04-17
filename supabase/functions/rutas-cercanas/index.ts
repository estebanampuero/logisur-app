// Supabase Edge Function: rutas-cercanas
// Devuelve publicaciones activas dentro de un radio (km) desde una coordenada.
//
// Uso: POST con body { lat: number, lng: number, radius_km?: number }

import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { lat, lng, radius_km = 100 } = await req.json();

    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return Response.json(
        { error: 'Se requieren lat y lng como números.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { data, error } = await supabase
      .from('publicaciones')
      .select('*')
      .eq('estado', 'activa')
      .not('origen_lat', 'is', null)
      .not('origen_lng', 'is', null);

    if (error) throw error;

    // Filtro haversine client-side (no requiere PostGIS)
    const R = 6371;
    const toRad = (d: number) => (d * Math.PI) / 180;

    const nearby = data.filter((pub: { origen_lat: number; origen_lng: number }) => {
      const dLat = toRad(pub.origen_lat - lat);
      const dLng = toRad(pub.origen_lng - lng);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat)) * Math.cos(toRad(pub.origen_lat)) * Math.sin(dLng / 2) ** 2;
      const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return dist <= radius_km;
    });

    return Response.json({ data: nearby }, { headers: corsHeaders });
  } catch (err) {
    return Response.json(
      { error: String(err) },
      { status: 500, headers: corsHeaders }
    );
  }
});
