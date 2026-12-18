import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';

interface FarmMapProps {
  onLocationSelect?: (lat: number, lng: number) => void;
  initialLat?: number;
  initialLng?: number;
  currentLocation?: { lat: number; lng: number; accuracy?: number } | null;
  onLocateMe?: () => void;
  locating?: boolean;
  markers?: Array<{ lat: number; lng: number; label: string }>;
  height?: string;
}

const FarmMap: React.FC<FarmMapProps> = ({
  onLocationSelect,
  initialLat = 17.385,
  initialLng = 78.4867,
  currentLocation = null,
  onLocateMe,
  locating = false,
  markers = [],
  height = '400px',
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);
  const selectedMarkerRef = useRef<any>(null);
  const currentLocationGroupRef = useRef<any>(null);
  const extraMarkersGroupRef = useRef<any>(null);

  const [selectedPos, setSelectedPos] = useState({ lat: initialLat, lng: initialLng });
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    // Dynamically load Leaflet CSS
    if (!document.querySelector('link[href*="leaflet"]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    let isMounted = true;

    const initMap = async () => {
      const L = await import('leaflet');

      if (!isMounted || !mapRef.current || mapInstanceRef.current) return;
      leafletRef.current = L;

      // Fix default marker icons
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
        iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
      });

      const map = L.map(mapRef.current).setView([initialLat, initialLng], 10);
      mapInstanceRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
      }).addTo(map);

      // Selected farm position marker
      const farmMarker = L.marker([initialLat, initialLng], { draggable: !!onLocationSelect }).addTo(map);
      farmMarker.bindPopup('📍 Selected Farm Location');
      selectedMarkerRef.current = farmMarker;

      if (onLocationSelect) {
        farmMarker.on('dragend', (e: any) => {
          const pos = e.target.getLatLng();
          setSelectedPos({ lat: pos.lat, lng: pos.lng });
          onLocationSelect(pos.lat, pos.lng);
        });

        map.on('click', (e: any) => {
          farmMarker.setLatLng(e.latlng);
          setSelectedPos({ lat: e.latlng.lat, lng: e.latlng.lng });
          onLocationSelect(e.latlng.lat, e.latlng.lng);
        });
      }

      currentLocationGroupRef.current = L.layerGroup().addTo(map);
      extraMarkersGroupRef.current = L.layerGroup().addTo(map);

      setMapLoaded(true);
    };

    initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      selectedMarkerRef.current = null;
      currentLocationGroupRef.current = null;
      extraMarkersGroupRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  // Sync selected farm marker and center when initialLat/initialLng change
  useEffect(() => {
    if (!mapLoaded || !mapInstanceRef.current || !selectedMarkerRef.current) return;
    selectedMarkerRef.current.setLatLng([initialLat, initialLng]);
    setSelectedPos({ lat: initialLat, lng: initialLng });
    mapInstanceRef.current.setView([initialLat, initialLng], mapInstanceRef.current.getZoom());
  }, [initialLat, initialLng, mapLoaded]);

  // Render clearly visible current-location marker only when real device location is available
  useEffect(() => {
    if (!mapLoaded || !mapInstanceRef.current || !leafletRef.current || !currentLocationGroupRef.current) return;
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    const group = currentLocationGroupRef.current;

    group.clearLayers();

    if (!currentLocation) return;

    const { lat, lng, accuracy } = currentLocation;

    if (typeof accuracy === 'number' && accuracy > 0) {
      L.circle([lat, lng], {
        radius: Math.min(accuracy, 1000),
        color: '#3b82f6',
        fillColor: '#3b82f6',
        fillOpacity: 0.15,
        weight: 1.5,
      }).addTo(group);
    }

    const currentMarker = L.circleMarker([lat, lng], {
      radius: 9,
      color: '#ffffff',
      weight: 3,
      fillColor: '#2563eb',
      fillOpacity: 1,
    }).addTo(group);

    currentMarker.bindPopup('📡 Your Current Location').openPopup();

    map.setView([lat, lng], Math.max(map.getZoom(), 13));
  }, [currentLocation, mapLoaded]);

  // Render additional markers
  useEffect(() => {
    if (!mapLoaded || !leafletRef.current || !extraMarkersGroupRef.current) return;
    const L = leafletRef.current;
    const group = extraMarkersGroupRef.current;

    group.clearLayers();
    markers.forEach((m) => {
      L.marker([m.lat, m.lng]).addTo(group).bindPopup(m.label);
    });
  }, [markers, mapLoaded]);

  return (
    <div className="relative rounded-xl overflow-hidden border border-[#E5E9E5]">
      <div ref={mapRef} style={{ height, width: '100%' }} className="z-0" />
      {onLocateMe && (
        <button
          type="button"
          onClick={onLocateMe}
          disabled={locating}
          aria-label="Locate Me"
          className="absolute top-3 right-3 bg-white hover:bg-[#F7F8F6] border border-[#E5E9E5] shadow-sm rounded-lg px-3 py-2 flex items-center gap-1.5 text-xs font-medium text-[#245C45] z-[1000] transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#245C45]/30"
        >
          <Navigation size={14} className={locating ? 'animate-pulse' : ''} />
          <span>{locating ? 'Locating…' : 'Locate Me'}</span>
        </button>
      )}
      <div className="absolute bottom-3 left-3 bg-white/95 border border-[#E5E9E5] shadow-sm rounded-lg px-3 py-1.5 flex items-center gap-2 text-xs font-medium text-[#252B27] z-[1000]">
        <MapPin size={14} className="text-[#245C45]" />
        <span>
          {selectedPos.lat.toFixed(4)}, {selectedPos.lng.toFixed(4)}
        </span>
      </div>
      {!mapLoaded && (
        <div className="absolute inset-0 bg-[#F7F8F6]/80 flex items-center justify-center z-[1001]">
          <div className="animate-spin h-8 w-8 border-4 border-[#E5E9E5] border-t-[#245C45] rounded-full" />
        </div>
      )}
    </div>
  );
};

export default FarmMap;
