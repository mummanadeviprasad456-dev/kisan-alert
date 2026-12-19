import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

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
  const { t } = useLanguage();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);
  const selectedMarkerRef = useRef<any>(null);
  const currentLocationGroupRef = useRef<any>(null);
  const extraMarkersGroupRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);

  const [selectedPos, setSelectedPos] = useState({ lat: initialLat, lng: initialLng });
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapStyle, setMapStyle] = useState<'terrain' | 'hybrid' | 'roadmap'>('terrain');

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

      tileLayerRef.current = L.tileLayer('https://mt1.google.com/vt/lyrs=p&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        attribution: '© Google Maps Terrain',
      }).addTo(map);

      // Selected farm position marker
      const farmMarker = L.marker([initialLat, initialLng], { draggable: !!onLocationSelect }).addTo(map);
      farmMarker.bindPopup(`📍 ${t('selected_farm_location')}`);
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
      tileLayerRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  // Switch Google Maps tile layer (Terrain default, Hybrid, Roadmap)
  useEffect(() => {
    if (!mapLoaded || !mapInstanceRef.current || !leafletRef.current) return;
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    const lyrs = mapStyle === 'terrain' ? 'p' : mapStyle === 'hybrid' ? 'y' : 'm';
    const label =
      mapStyle === 'terrain'
        ? '© Google Maps Terrain'
        : mapStyle === 'hybrid'
          ? '© Google Maps Satellite'
          : '© Google Maps';

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current = L.tileLayer(`https://mt1.google.com/vt/lyrs=${lyrs}&x={x}&y={y}&z={z}`, {
      maxZoom: 20,
      attribution: label,
    }).addTo(map);
  }, [mapStyle, mapLoaded]);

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

    currentMarker.bindPopup(`📡 ${t('your_current_location')}`).openPopup();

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
    <div className="relative rounded-2xl overflow-hidden border border-white/70">
      <div ref={mapRef} style={{ height, width: '100%' }} className="z-0" />
      <div className="absolute top-3 right-3 flex items-center gap-2 z-[1000]">
        <div className="flex items-center gap-0.5 rounded-full bg-white/80 backdrop-blur-md border border-white/90 shadow-sm p-1">
          {([
            { id: 'terrain', label: t('map_terrain') },
            { id: 'hybrid', label: t('map_satellite') },
            { id: 'roadmap', label: t('map_roadmap') },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMapStyle(item.id)}
              className={`ios-pressable px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                mapStyle === item.id
                  ? 'bg-[#245C45] text-white shadow-xs'
                  : 'text-[#5C665E] hover:text-[#1A201C]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {onLocateMe && (
          <button
            type="button"
            onClick={onLocateMe}
            disabled={locating}
            aria-label={t('locate_me')}
            className="ios-pressable bg-white/85 backdrop-blur-md hover:bg-white border border-white/90 shadow-sm rounded-full px-3.5 py-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#245C45] transition-all disabled:opacity-50 focus:outline-none"
          >
            <Navigation size={13} className={locating ? 'animate-pulse' : ''} />
            <span>{locating ? t('locating') : t('locate_me')}</span>
          </button>
        )}
      </div>
      <div className="absolute bottom-3 left-3 bg-white/85 backdrop-blur-md border border-white/90 shadow-sm rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs font-semibold text-[#1A201C] z-[1000] tabular-nums">
        <MapPin size={14} className="text-[#245C45]" />
        <span>
          {selectedPos.lat.toFixed(4)}, {selectedPos.lng.toFixed(4)}
        </span>
      </div>
      {!mapLoaded && (
        <div className="absolute inset-0 bg-[#F7F8F6]/80 backdrop-blur-sm flex items-center justify-center z-[1001]">
          <div className="animate-spin h-8 w-8 border-4 border-black/10 border-t-[#245C45] rounded-full" />
        </div>
      )}
    </div>
  );
};

export default FarmMap;
