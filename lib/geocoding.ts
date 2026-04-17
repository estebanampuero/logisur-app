// Returns [lng, lat] or null if not found
export async function geocodeAddress(address: string): Promise<[number, number] | null> {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (!token || !address.trim()) return null;

  try {
    const encoded = encodeURIComponent(address.trim());
    const res = await fetch(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${encoded}.json?access_token=${token}&country=CL&language=es&limit=1`
    );
    const data = await res.json();
    if (data.features?.length > 0) {
      return data.features[0].center as [number, number];
    }
    return null;
  } catch {
    return null;
  }
}
