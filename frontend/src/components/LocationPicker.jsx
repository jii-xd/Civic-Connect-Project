import { useCallback, useEffect, useRef, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

import Icon from './Icon';
import { cn } from '../utils/cn';
import { CHENNAI_CENTER, TILE_ATTRIBUTION, TILE_URL } from '../utils/constants';
import { pickerIcon } from '../utils/leaflet';
import { formatCoord } from '../utils/format';
import useGeolocation, { GEO_STATE } from '../hooks/useGeolocation';
import { forwardGeocode, reverseGeocode } from '../utils/geocode';

function ClickToMove({ onPick }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function PanTo({ position }) {
  const map = useMap();
  const last = useRef('');

  useEffect(() => {
    if (!position) return;
    const key = `${position[0].toFixed(6)},${position[1].toFixed(6)}`;
    if (key === last.current) return;
    last.current = key;
    map.panTo(position, { animate: true, duration: 0.5 });
  }, [map, position]);

  return null;
}

function Measured() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(map.getContainer());
    const timer = setTimeout(() => map.invalidateSize({ animate: false }), 200);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [map]);
  return null;
}

/**
 * Pin placement for a new report. The marker is draggable, tapping the map moves
 * it, and "Use my location" asks the device. The address line comes from
 * OpenStreetMap Nominatim and is advisory — the coordinates are what get filed.
 *
 * @param {object} props
 * @param {{latitude:number, longitude:number, address?:string}|null} props.value
 * @param {(next:{latitude:number, longitude:number, address:string})=>void} props.onChange
 */
export default function LocationPicker({
  value,
  onChange,
  zoom = 17,
  className = 'h-64',
  error,
  describedBy,
}) {
  const geo = useGeolocation({ immediate: false });
  const [address, setAddress] = useState(value?.address || '');
  const [geocodeState, setGeocodeState] = useState('idle');
  const [searchAddress, setSearchAddress] = useState('');
  const [searchLandmark, setSearchLandmark] = useState('');
  const [searchArea, setSearchArea] = useState('');
  const [searchPincode, setSearchPincode] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  
  const debounce = useRef(null);
  const abort = useRef(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const hasPoint = Number.isFinite(value?.latitude) && Number.isFinite(value?.longitude);
  const position = hasPoint
    ? [Number(value.latitude), Number(value.longitude)]
    : [CHENNAI_CENTER.latitude, CHENNAI_CENTER.longitude];

  /* ------------------------------------------ resolve an address for the pin */
  useEffect(() => {
    if (!hasPoint) return undefined;
    if (debounce.current) clearTimeout(debounce.current);
    abort.current?.abort();

    const controller = new AbortController();
    abort.current = controller;
    setGeocodeState('loading');

    debounce.current = setTimeout(() => {
      reverseGeocode(Number(value.latitude), Number(value.longitude), {
        signal: controller.signal,
      })
        .then((result) => {
          if (controller.signal.aborted) return;
          const label = result?.label || '';
          setAddress(label);
          setGeocodeState(label ? 'done' : 'empty');
          onChangeRef.current?.({
            latitude: Number(value.latitude),
            longitude: Number(value.longitude),
            address: label,
          });
        })
        .catch((caught) => {
          if (caught?.name === 'AbortError' || controller.signal.aborted) return;
          setGeocodeState('error');
        });
    }, 700);

    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      controller.abort();
    };
  }, [hasPoint, value?.latitude, value?.longitude]);

  useEffect(() => () => abort.current?.abort(), []);

  const move = useCallback(
    (latitude, longitude, label = '') => {
      onChangeRef.current?.({
        latitude: Number(latitude.toFixed(6)),
        longitude: Number(longitude.toFixed(6)),
        address: label,
      });
      setAddress(label);
      setGeocodeState(label ? 'done' : 'idle');
    },
    [],
  );

  const handleSearch = async () => {
    if (!searchAddress.trim()) {
      setSearchError('Address / Street is required');
      return;
    }
    
    setSearchError('');
    setIsSearching(true);
    setSearchResults([]);

    const buildQuery = (excludeLandmark = false, excludeAddress = false) => {
      const parts = [
        !excludeAddress ? searchAddress.trim() : '',
        !excludeLandmark ? searchLandmark.trim() : '',
        searchArea.trim(),
        searchPincode.trim(),
        'Chennai',
        'Tamil Nadu',
        'India',
      ].filter(Boolean);
      return parts.join(', ');
    };

    // Fallback strategy to handle Nominatim's strict matching
    const queries = [
      buildQuery(false, false), // 1. Full query
      buildQuery(true, false),  // 2. Without landmark (often conversational)
      buildQuery(true, true),   // 3. Without street address (just area/city)
    ];

    try {
      let results = [];
      // Try queries in order until we get a result
      for (const query of queries) {
        if (!query.replace(/Chennai, Tamil Nadu, India/g, '').trim()) continue; // Skip if only city is left
        
        results = await forwardGeocode(query);
        if (results.length > 0) break;
      }

      if (results.length === 0) {
        setSearchError('No location found. Try adjusting the fields or dropping the pin manually.');
      } else if (results.length === 1) {
        move(results[0].latitude, results[0].longitude, results[0].address);
      } else {
        setSearchResults(results);
      }
    } catch (err) {
      setSearchError('Geocoding service unavailable. Please drop the pin manually.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectResult = (result) => {
    move(result.latitude, result.longitude, result.address);
    setSearchResults([]);
  };

  /* -------------------------------------------------- device location button */
  useEffect(() => {
    if (geo.state === GEO_STATE.READY && geo.position) {
      move(geo.position.latitude, geo.position.longitude);
    }
    // Only react to a fresh fix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.state, geo.position?.latitude, geo.position?.longitude]);

  const addressLine = () => {
    if (!hasPoint) return 'Tap the map, or use your location, to place the pin.';
    if (geocodeState === 'loading') return 'Looking up the address…';
    if (geocodeState === 'error') return 'Address lookup is unavailable. The coordinates are enough.';
    if (address) return address;
    return 'No street address here. The coordinates are enough.';
  };

  return (
    <div className="flex flex-col gap-4">
      {/* ---------------------------------------------------- search form */}
      <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4">
        <h3 className="mb-3 font-display text-[0.95rem] font-semibold text-ink">Search Location</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="cc-search-address" className="mb-1 block text-micro font-medium text-stone-600">Address / Street *</label>
            <input
              id="cc-search-address"
              type="text"
              value={searchAddress}
              onChange={(e) => setSearchAddress(e.target.value)}
              placeholder="e.g. 1st Main Road"
              className="field"
            />
          </div>
          <div>
            <label htmlFor="cc-search-landmark" className="mb-1 block text-micro font-medium text-stone-600">Landmark (Optional)</label>
            <input
              id="cc-search-landmark"
              type="text"
              value={searchLandmark}
              onChange={(e) => setSearchLandmark(e.target.value)}
              placeholder="e.g. Near Park"
              className="field"
            />
          </div>
          <div>
            <label htmlFor="cc-search-area" className="mb-1 block text-micro font-medium text-stone-600">Area / Locality (Optional)</label>
            <input
              id="cc-search-area"
              type="text"
              value={searchArea}
              onChange={(e) => setSearchArea(e.target.value)}
              placeholder="e.g. Nanganallur, T. Nagar"
              className="field"
            />
          </div>
          <div>
            <label htmlFor="cc-search-pincode" className="mb-1 block text-micro font-medium text-stone-600">Pincode (Optional)</label>
            <input
              id="cc-search-pincode"
              type="text"
              value={searchPincode}
              onChange={(e) => setSearchPincode(e.target.value)}
              placeholder="e.g. 600061"
              className="field"
            />
          </div>
        </div>
        
        <div className="mt-3 flex items-center justify-between">
          <p className="text-micro text-stone-500">City: Chennai, Tamil Nadu, India (Default)</p>
          <button
            type="button"
            onClick={handleSearch}
            disabled={isSearching}
            className="btn btn-accent btn-sm"
          >
            {isSearching ? 'Searching...' : 'Find Location'}
          </button>
        </div>

        {searchError && (
          <p className="mt-2 text-micro font-semibold text-status-failed">{searchError}</p>
        )}

        {searchResults.length > 0 && (
          <div className="mt-3 rounded-xl border border-stone-200 bg-white shadow-sm">
            <p className="px-3 py-2 text-micro font-semibold text-stone-500 border-b border-stone-100">Multiple results found. Select one:</p>
            <ul className="max-h-48 overflow-y-auto divide-y divide-stone-100">
              {searchResults.map((result, idx) => (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => handleSelectResult(result)}
                    className="w-full text-left px-3 py-2 text-[0.85rem] transition hover:bg-stone-50 text-ink"
                  >
                    {result.address}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div
        className={cn(
          'relative overflow-hidden rounded-2xl bg-stone-200',
          error ? 'shadow-[inset_0_0_0_2px_#B4232A]' : 'shadow-hair',
          className,
        )}
      >
        <MapContainer
          center={position}
          zoom={hasPoint ? zoom : 12}
          scrollWheelZoom
          className="h-full w-full"
          aria-label="Pick the location of the issue"
        >
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />
          <ClickToMove onPick={move} />
          <PanTo position={hasPoint ? position : null} />
          <Measured />
          {hasPoint ? (
            <Marker
              position={position}
              icon={pickerIcon()}
              draggable
              autoPan
              keyboard
              alt="Issue location — drag to adjust"
              eventHandlers={{
                dragend: (event) => {
                  const { lat, lng } = event.target.getLatLng();
                  move(lat, lng);
                },
              }}
            />
          ) : null}
        </MapContainer>

        <button
          type="button"
          onClick={geo.locate}
          disabled={geo.isLocating}
          className="absolute right-2.5 top-2.5 z-[500] inline-flex items-center gap-1.5 rounded-full bg-paper/95 px-3 py-2 text-micro font-semibold text-teal-600 shadow-card backdrop-blur transition hover:bg-paper disabled:opacity-60"
        >
          {geo.isLocating ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-teal-200 border-t-teal-500" />
          ) : (
            <Icon name="crosshair" size={14} />
          )}
          {geo.isLocating ? 'Finding you' : 'Use my location'}
        </button>

        {!hasPoint ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[500] bg-gradient-to-t from-ink/70 to-transparent px-3.5 pb-3 pt-8">
            <p className="text-micro font-semibold text-white">
              Tap where the problem is to drop the pin.
            </p>
          </div>
        ) : null}
      </div>

      <div className="mt-2.5 flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <p
          className={cn('flex-1 text-micro leading-relaxed', hasPoint ? 'text-stone-600' : 'text-stone-500')}
          id={describedBy}
          aria-live="polite"
        >
          {hasPoint ? (
            <Icon name="map-pin" size={12} className="mr-1 inline-block align-[-1px] text-teal-500" />
          ) : null}
          {addressLine()}
        </p>
        {hasPoint ? (
          <p className="data shrink-0 text-stone-400">
            {formatCoord(value.latitude)}, {formatCoord(value.longitude)}
          </p>
        ) : null}
      </div>

      {geo.error ? <p className="hint text-marigold-600">{geo.error}</p> : null}
    </div>
  );
}
