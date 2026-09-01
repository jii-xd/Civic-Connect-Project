import { useCallback, useEffect, useRef, useState } from 'react';

import { CHENNAI_CENTER } from '../utils/constants';

export const GEO_STATE = {
  IDLE: 'idle',
  LOCATING: 'locating',
  READY: 'ready',
  DENIED: 'denied',
  UNAVAILABLE: 'unavailable',
  TIMEOUT: 'timeout',
};

const MESSAGES = {
  [GEO_STATE.DENIED]:
    'Location permission is off. Turn it on in your browser settings, or drop the pin yourself.',
  [GEO_STATE.UNAVAILABLE]: 'This device could not provide a location. Drop the pin yourself.',
  [GEO_STATE.TIMEOUT]: 'Finding you took too long. Try again, or drop the pin yourself.',
};

/**
 * Browser geolocation with an explicit permission/error state and a Chennai
 * fallback, so a map always has somewhere sensible to open.
 *
 * @param {object} [options]
 * @param {boolean} [options.immediate=true] request a fix on mount
 * @param {boolean} [options.watch=false]    keep following the device
 */
export default function useGeolocation({ immediate = true, watch = false } = {}) {
  const [position, setPosition] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [state, setState] = useState(GEO_STATE.IDLE);
  const watchId = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (watchId.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
    };
  }, []);

  const onSuccess = useCallback((result) => {
    if (!mounted.current) return;
    setPosition({ latitude: result.coords.latitude, longitude: result.coords.longitude });
    setAccuracy(result.coords.accuracy ?? null);
    setState(GEO_STATE.READY);
  }, []);

  const onError = useCallback((error) => {
    if (!mounted.current) return;
    if (error?.code === 1) setState(GEO_STATE.DENIED);
    else if (error?.code === 3) setState(GEO_STATE.TIMEOUT);
    else setState(GEO_STATE.UNAVAILABLE);
  }, []);

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState(GEO_STATE.UNAVAILABLE);
      return;
    }
    setState(GEO_STATE.LOCATING);
    const options = { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 };

    if (watch) {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = navigator.geolocation.watchPosition(onSuccess, onError, options);
    } else {
      navigator.geolocation.getCurrentPosition(onSuccess, onError, options);
    }
  }, [watch, onSuccess, onError]);

  useEffect(() => {
    if (immediate) locate();
  }, [immediate, locate]);

  const isFallback = !position;

  return {
    /** Always a usable point: the device fix, or the Chennai reference point. */
    coords: position || CHENNAI_CENTER,
    position,
    accuracy,
    state,
    isLocating: state === GEO_STATE.LOCATING,
    isReady: state === GEO_STATE.READY,
    isFallback,
    error: MESSAGES[state] || null,
    locate,
  };
}

export { useGeolocation };
