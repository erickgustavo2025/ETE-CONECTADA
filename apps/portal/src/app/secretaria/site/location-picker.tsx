'use client';

import { useEffect, useRef, useState } from 'react';
import type { CircleMarker, Map as LeafletMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  parseSchoolPoint,
  pointFromMapLink,
  type SchoolLocationResult,
  type SchoolPoint,
} from '@/lib/school-location-input';
import styles from './location-picker.module.css';

type Props = {
  current: SchoolPoint;
  suggestion: string;
  disabled: boolean;
  onConfirm: (point: SchoolPoint) => void;
};

export default function LocationPicker({
  current,
  suggestion,
  disabled,
  onConfirm,
}: Props) {
  const [point, setPoint] = useState<SchoolPoint | null>(() =>
    parseSchoolPoint(current.latitude, current.longitude),
  );
  const [query, setQuery] = useState(suggestion.slice(0, 180));
  const [result, setResult] = useState<SchoolLocationResult[]>([]);
  const [link, setLink] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [mapWarning, setMapWarning] = useState('');
  const [searching, setSearching] = useState(false);
  const [ready, setReady] = useState(false);
  const mapElement = useRef<HTMLDivElement>(null);
  const state = useRef<{ map: LeafletMap; marker: CircleMarker } | null>(null);
  const initial = useRef(point);
  const activeSearch = useRef<AbortController | null>(null);
  const osmSearch = `https://www.openstreetmap.org/search?query=${encodeURIComponent(query.trim())}`;

  useEffect(() => {
    let mounted = true;
    const startingPoint = initial.current ?? {
      latitude: '-8.1399278',
      longitude: '-34.9460059',
    };
    import('leaflet')
      .then((L) => {
        if (!mounted || !mapElement.current) return;
        const coords: [number, number] = [
          Number(startingPoint.latitude),
          Number(startingPoint.longitude),
        ];
        const map = L.map(mapElement.current, {
          center: coords,
          zoom: 16,
          scrollWheelZoom: false,
          worldCopyJump: true,
          preferCanvas: true,
        });
        const tiles = L.tileLayer(
          'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          {
            maxZoom: 19,
            referrerPolicy: 'strict-origin-when-cross-origin',
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          },
        ).addTo(map);
        tiles.on('tileerror', () =>
          setMapWarning(
            'Algumas partes do mapa não carregaram. Você também pode usar um link de localização.',
          ),
        );
        const marker = L.circleMarker(coords, {
          radius: 9,
          weight: 3,
          color: '#fff',
          fillColor: '#164ca2',
          fillOpacity: 1,
        }).addTo(map);
        map.on('click', ({ latlng }) => {
          const position = latlng.wrap();
          const next = parseSchoolPoint(position.lat, position.lng);
          if (!next) return;
          marker.setLatLng(position);
          setPoint(next);
          setNotice('Ponto marcado no mapa. Confirme para usar no rascunho.');
        });
        state.current = { map, marker };
        setReady(true);
      })
      .catch(() => {
        if (mounted)
          setMapWarning('Não foi possível carregar o mapa interativo.');
      });
    return () => {
      mounted = false;
      state.current?.map.remove();
      state.current = null;
      activeSearch.current?.abort();
    };
  }, []);

  function selectPoint(next: SchoolPoint, center: boolean) {
    setPoint({ latitude: next.latitude, longitude: next.longitude });
    setError('');
    const coords: [number, number] = [
      Number(next.latitude),
      Number(next.longitude),
    ];
    state.current?.marker.setLatLng(coords);
    if (center) state.current?.map.setView(coords, 17);
    setNotice('Ponto marcado no mapa. Confirme para usar no rascunho.');
  }

  async function search() {
    if (searching || disabled) return;
    setSearching(true);
    setResult([]);
    setError('');
    setNotice('');
    const controller = new AbortController();
    activeSearch.current = controller;
    try {
      const response = await fetch('/api/secretaria/site/localizacao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Busca indisponível.');
      if (data.available === false)
        setNotice(
          'A busca integrada ainda precisa de configuração. Abra a busca no OpenStreetMap ou marque o ponto aqui.',
        );
      else if (!data.results?.length)
        setNotice('Nenhum resultado. Tente incluir o bairro e o município.');
      else setResult(data.results);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : 'Busca indisponível.',
        );
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  return (
    <section className={styles.picker} aria-labelledby="school-map-title">
      <h3 id="school-map-title">Ponto da escola no mapa</h3>
      <p>
        Pesquise pelo endereço institucional ou marque no mapa a entrada usada
        pelos visitantes.
      </p>
      <label>
        Endereço ou nome do local
        <input
          value={query}
          maxLength={180}
          disabled={disabled || searching}
          onChange={(event) => {
            setQuery(event.target.value);
            setResult([]);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              if (query.trim().length >= 4) void search();
            }
          }}
        />
      </label>
      <div className={styles.actions}>
        <button
          type="button"
          className="ete-button ete-button--secondary"
          disabled={disabled || searching || query.trim().length < 4}
          onClick={() => void search()}
        >
          {searching ? 'Buscando…' : 'Pesquisar endereço'}
        </button>
        <a href={osmSearch} target="_blank" rel="noopener noreferrer">
          Abrir busca no OpenStreetMap
        </a>
      </div>
      {result.length > 0 && (
        <>
          <ul
            className={styles.results}
            aria-label="Resultados da busca de endereço"
          >
            {result.map((item, index) => (
              <li key={`${item.latitude},${item.longitude}-${index}`}>
                <button
                  className="ete-button ete-button--secondary"
                  type="button"
                  disabled={disabled}
                  onClick={() => selectPoint(item, true)}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
          <small>
            Resultados de{' '}
            <a
              href="https://www.geoapify.com/"
              target="_blank"
              rel="noreferrer"
            >
              Geoapify
            </a>
            {' · © '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              Colaboradores do OpenStreetMap
            </a>
          </small>
        </>
      )}
      <p id="school-map-help">
        Clique no mapa para marcar. Pelo teclado, mova o mapa com as setas e use
        o centro.
      </p>
      <div
        ref={mapElement}
        className={styles.map}
        aria-label="Mapa interativo da escola"
        aria-describedby="school-map-help"
      />
      {mapWarning && <p role="status">{mapWarning}</p>}
      <button
        className="ete-button ete-button--secondary"
        type="button"
        disabled={!ready || disabled}
        onClick={() => {
          const center = state.current?.map.getCenter().wrap();
          const next = center && parseSchoolPoint(center.lat, center.lng);
          if (next) selectPoint(next, false);
        }}
      >
        Marcar o centro do mapa
      </button>
      <details>
        <summary>Usar link de localização</summary>
        <label>
          Link completo do OpenStreetMap ou Google Maps
          <input
            inputMode="url"
            value={link}
            maxLength={2000}
            onChange={(event) => setLink(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
            disabled={disabled}
          />
        </label>
        <button
          type="button"
          className="ete-button ete-button--secondary"
          disabled={disabled || !link.trim()}
          onClick={() => {
            const next = pointFromMapLink(link);
            if (next) selectPoint(next, true);
            else
              setError(
                'Use o link completo com o ponto marcado. Links encurtados precisam ser abertos antes de copiar.',
              );
          }}
        >
          Mostrar ponto do link
        </button>
      </details>
      <button
        type="button"
        className="ete-button"
        disabled={disabled || !point}
        onClick={() => {
          if (point) onConfirm(point);
        }}
      >
        Confirmar ponto no rascunho
      </button>
      <p aria-live="polite">{notice}</p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
