import { useState, useCallback } from 'react';

export interface GeoPosition {
  lat: number;
  lng: number;
  accuracy?: number;
}

interface UseGeolocationReturn {
  position: GeoPosition | null;
  error: string | null;
  loading: boolean;
  requestLocation: () => void;
}

const mapGeolocationError = (err: GeolocationPositionError): string => {
  switch (err.code) {
    case 1: // PERMISSION_DENIED
      return 'Location permission denied. Please allow location access in your browser settings and try again.';
    case 2: // POSITION_UNAVAILABLE
      return 'Location is unavailable. Please check your device GPS or network connection and try again.';
    case 3: // TIMEOUT
      return 'Location request timed out. Please try again.';
    default:
      return err.message || 'Unable to detect your current location.';
  }
};

const useGeolocation = (): UseGeolocationReturn => {
  const [position, setPosition] = useState<GeoPosition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const requestLocation = useCallback(() => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setError('Location detection requires a secure origin (HTTPS or localhost).');
      setLoading(false);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not supported by this browser.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(mapGeolocationError(err));
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  return { position, error, loading, requestLocation };
};

export default useGeolocation;
