import { useLayoutEffect } from 'react';
import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type BasemapId = 'dark' | 'satellite' | 'topo' | 'osm' | 'light';

const BASEMAPS: Record<BasemapId, { url: string; attribution: string; maxZoom?: number }> = {
  dark: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri, HERE, Garmin',
    maxZoom: 16,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri World Imagery',
    maxZoom: 18,
  },
  topo: {
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '© OpenTopoMap (CC-BY-SA)',
    maxZoom: 17,
  },
  osm: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap',
    maxZoom: 19,
  },
  light: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri',
    maxZoom: 16,
  },
};

export interface MapCircleItem {
  id: string;
  lat: number;
  lon: number;
  radius: number; // px for circleMarker
  color: string;
  fillColor?: string;
  fillOpacity?: number;
  weight?: number;
  popupHtml?: string;
  onClick?: () => void;
}

export interface MapGeoCircle {
  lat: number;
  lon: number;
  radiusMeters: number;
  color: string;
  fillOpacity?: number;
  dashArray?: string;
}

export interface MapPolygon {
  coords: Array<[number, number]>;
  color: string;
  fillColor?: string;
  fillOpacity?: number;
  popupHtml?: string;
}

export interface MapPolyline {
  coords: Array<[number, number]>;
  color: string;
  weight?: number;
  dashArray?: string;
}

interface Props {
  center: [number, number];
  zoom: number;
  height?: number | string;
  basemap?: BasemapId;
  scrollWheelZoom?: boolean;
  markers?: MapCircleItem[];
  geoCircles?: MapGeoCircle[];
  polygons?: MapPolygon[];
  polylines?: MapPolyline[];
  flyTo?: { lat: number; lon: number; zoom?: number; seq: number } | null;
  onMapClick?: (lat: number, lon: number) => void;
  style?: React.CSSProperties;
}

export const LeafletMap: React.FC<Props> = ({
  center,
  zoom,
  height = 380,
  basemap = 'dark',
  scrollWheelZoom = false,
  markers = [],
  geoCircles = [],
  polygons = [],
  polylines = [],
  flyTo,
  onMapClick,
  style,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const clickCbRef = useRef(onMapClick);
  useLayoutEffect(() => { clickCbRef.current = onMapClick; });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      worldCopyJump: true,
      preferCanvas: true,
      scrollWheelZoom,
    });
    const bm = BASEMAPS[basemap];
    tileRef.current = L.tileLayer(bm.url, { attribution: bm.attribution, maxZoom: bm.maxZoom ?? 18 }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on('click', (e) => {
      clickCbRef.current?.(e.latlng.lat, e.latlng.lng);
    });
    mapRef.current = map;
    const t1 = window.setTimeout(() => map.invalidateSize(), 150);
    const t2 = window.setTimeout(() => map.invalidateSize(), 600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    const bm = BASEMAPS[basemap];
    tileRef.current = L.tileLayer(bm.url, { attribution: bm.attribution, maxZoom: bm.maxZoom ?? 18 }).addTo(map);
    tileRef.current.bringToBack();
  }, [basemap]);

  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const poly of polygons) {
      const p = L.polygon(poly.coords, {
        color: poly.color,
        fillColor: poly.fillColor || poly.color,
        fillOpacity: poly.fillOpacity ?? 0.16,
        weight: 1.5,
      });
      if (poly.popupHtml) p.bindPopup(poly.popupHtml);
      p.addTo(group);
    }

    for (const line of polylines) {
      L.polyline(line.coords, {
        color: line.color,
        weight: line.weight ?? 2,
        dashArray: line.dashArray,
      }).addTo(group);
    }

    for (const gc of geoCircles) {
      L.circle([gc.lat, gc.lon], {
        radius: gc.radiusMeters,
        color: gc.color,
        fillColor: gc.color,
        fillOpacity: gc.fillOpacity ?? 0.08,
        weight: 1.5,
        dashArray: gc.dashArray,
      }).addTo(group);
    }

    for (const m of markers) {
      if (Number.isNaN(m.lat) || Number.isNaN(m.lon)) continue;
      const cm = L.circleMarker([m.lat, m.lon], {
        radius: m.radius,
        color: m.color,
        fillColor: m.fillColor || m.color,
        fillOpacity: m.fillOpacity ?? 0.72,
        weight: m.weight ?? 1.2,
      });
      if (m.popupHtml) cm.bindPopup(m.popupHtml, { maxWidth: 280 });
      if (m.onClick) cm.on('click', () => m.onClick!());
      cm.addTo(group);
    }
  }, [markers, geoCircles, polygons, polylines]);

  useEffect(() => {
    if (!flyTo || !mapRef.current) return;
    mapRef.current.flyTo([flyTo.lat, flyTo.lon], flyTo.zoom ?? mapRef.current.getZoom(), { duration: 0.7 });
  }, [flyTo]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height,
        borderRadius: 10,
        overflow: 'hidden',
        background: '#050b12',
        zIndex: 1,
        ...style,
      }}
    />
  );
};
