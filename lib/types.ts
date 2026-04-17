export type TipoPublicacion = 'carga' | 'ruta';
export type EstadoPublicacion = 'activa' | 'cerrada';

export const TIPOS_TRANSPORTE = [
  { value: 'camion',             label: 'Camión' },
  { value: 'camion_semi',        label: 'Semi-remolque' },
  { value: 'tracto',             label: 'Tracto camión' },
  { value: 'camioneta',          label: 'Camioneta' },
  { value: 'furgon',             label: 'Furgón' },
  { value: 'furgon_refrigerado', label: 'Furgón Refrigerado' },
  { value: 'auto',               label: 'Auto' },
  { value: 'barco',              label: 'Barco / Ferry' },
  { value: 'lancha',             label: 'Lancha' },
  { value: 'barcaza',            label: 'Barcaza' },
  { value: 'helicoptero',        label: 'Helicóptero' },
  { value: 'avioneta',           label: 'Avioneta' },
  { value: 'moto',               label: 'Moto / Motoflete' },
  { value: 'bus',                label: 'Bus / Micro' },
] as const;

export const EXTRAS_OPTIONS = [
  { value: 'con_carro',           label: 'Con carro' },
  { value: 'con_grua',            label: 'Con grúa' },
  { value: 'con_alzahombre',      label: 'Con alzahombre' },
  { value: 'refrigerado',         label: 'Refrigerado' },
  { value: 'con_rampa',           label: 'Con rampa' },
  { value: 'con_lonas',           label: 'Con lonas/toldos' },
  { value: 'carga_peligrosa',     label: 'Carga peligrosa' },
  { value: 'transporte_animales', label: 'Animales' },
  { value: 'con_gps',             label: 'Con GPS' },
  { value: 'con_escolta',         label: 'Con escolta' },
] as const;

export interface Perfil {
  id: string;
  nombre: string;
  telefono: string | null;
  created_at: string;
}

export interface Publicacion {
  id: string;
  usuario_id: string;
  tipo: TipoPublicacion;
  origen: string;
  destino: string;
  origen_lat: number | null;
  origen_lng: number | null;
  destino_lat: number | null;
  destino_lng: number | null;
  fecha: string;
  descripcion: string | null;
  telefono_contacto: string | null;
  estado: EstadoPublicacion;
  tipo_transporte: string | null;
  capacidad_kg: number | null;
  extras: string[];
  created_at: string;
  perfiles?: Pick<Perfil, 'nombre'> | null; // populated only when FK publicaciones→perfiles exists en DB
}
