'use client';

import { useState, useRef, useEffect } from 'react';

interface Suggestion {
  place_name: string;
  center: [number, number];
}

interface Props {
  label: string;
  placeholder: string;
  onSelect: (place_name: string, coords: [number, number]) => void;
}

export default function LocationInput({ label, placeholder, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setQuery(val);
    setSelected(false);

    clearTimeout(debounceRef.current);
    if (val.trim().length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
      if (!token) return;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(
          `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(val)}.json?access_token=${token}&country=CL&language=es&limit=5&types=place,locality,neighborhood,address,poi`,
          { signal: controller.signal }
        );
        clearTimeout(timeout);
        const data = await res.json();
        const results: Suggestion[] = (data.features ?? []).map((f: { place_name: string; center: [number, number] }) => ({
          place_name: f.place_name,
          center: f.center,
        }));
        setSuggestions(results);
        setOpen(results.length > 0);
      } catch {
        // network error or aborted — ignore
      }
    }, 350);
  }

  function handleSelect(s: Suggestion) {
    setQuery(s.place_name);
    setSuggestions([]);
    setOpen(false);
    setSelected(true);
    onSelect(s.place_name, s.center);
  }

  return (
    <div ref={containerRef} className="relative">
      <label className="text-xs font-semibold text-gray-500 mb-1 block uppercase tracking-wide">{label} *</label>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={handleChange}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          placeholder={placeholder}
          required
          autoComplete="off"
          className="w-full p-3 bg-white/70 border border-gray-200 rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:border-emerald-400 focus:bg-white transition-colors pr-8"
        />
        {selected && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500 text-sm font-bold">✓</span>
        )}
      </div>

      {open && (
        <ul className="absolute z-[100] w-full bg-white/95 backdrop-blur-xl border border-gray-200 rounded-xl mt-1 shadow-xl max-h-52 overflow-y-auto">
          {suggestions.map((s, i) => (
            <li
              key={i}
              onMouseDown={() => handleSelect(s)}
              className="flex items-start gap-2 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-0 transition-colors"
            >
              <span className="mt-0.5 text-gray-400 flex-shrink-0">📍</span>
              <span className="leading-tight">{s.place_name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
