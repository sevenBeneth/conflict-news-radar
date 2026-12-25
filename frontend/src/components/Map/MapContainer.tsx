"use client";

import { useEffect, useState, useRef } from "react";
import {
  MapContainer as LeafletMap,
  Circle, CircleMarker, Tooltip, TileLayer,
  ZoomControl,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { useAppStore } from "@/store/useAppStore";
import {
  MAP_TILE_LAYERS,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  DEFAULT_TILE_KEY,

  getTileSubdomains,
} from "@/lib/constants";
import NewsLayer from "./NewsLayer";
import LayerControls from "./LayerControls";
import TimelineControl from "./TimelineControl";

function MapResize() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ debounceMoveend: true }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export default function MapContainer() {
  const { layers, activeTileLayer, setActiveTileLayer, hotspots } = useAppStore();
  const [status, setStatus] = useState("连接天地图中…");
  const [attempt, retry] = useState(0);
  const failures = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/tianditu?layer=vec&x=5&y=3&z=3", {signal:controller.signal,cache:"no-store"})
      .then(async r => {
        if (r.ok && r.headers.get("content-type")?.startsWith("image/")) {
          await r.blob();
          if (controller.signal.aborted) return;
          setStatus("");
          if (useAppStore.getState().activeTileLayer === "amapVector") setActiveTileLayer("vec");
        } else setStatus(r.status===503 ? "未配置天地图" : `天地图请求失败 (${r.status})`);
      }).catch(() => { if (!controller.signal.aborted) setStatus("天地图连接失败"); });
    return () => controller.abort();
  },[attempt,setActiveTileLayer]);
  useEffect(() => { failures.current = 0; },[activeTileLayer]);
  const tileConfig = MAP_TILE_LAYERS[activeTileLayer] || MAP_TILE_LAYERS[DEFAULT_TILE_KEY];
  const tileSubdomains = getTileSubdomains(activeTileLayer);
  const satelliteKey = status ? "amapSatellite" : "satellite";
  const satelliteConfig = MAP_TILE_LAYERS[satelliteKey];
  const satelliteSubdomains = getTileSubdomains(satelliteKey);
  const label = activeTileLayer === "vec" ? "cva" : activeTileLayer === "satellite" ? "cia" : "cta";

  return (
    <div className="relative w-full h-full">
      <LeafletMap
        center={DEFAULT_MAP_CENTER}
        zoom={DEFAULT_MAP_ZOOM}
        zoomControl={false}
        className="w-full h-full"
        preferCanvas
        maxBoundsViscosity={0.8}
        worldCopyJump
      >
        {/* 底图 */}
        <TileLayer
          key={activeTileLayer}
          url={tileConfig.url}
          attribution={tileConfig.attribution}
          maxZoom={tileConfig.maxZoom ?? 19}
          subdomains={tileSubdomains}
          eventHandlers={{tileload: () => { failures.current=0; }, tileerror: () => {
            if (tileConfig.requiresKey && ++failures.current >= 4 && useAppStore.getState().activeTileLayer === activeTileLayer) {
              setStatus("天地图瓦片加载失败，已切换高德");
              setActiveTileLayer(activeTileLayer === "satellite" ? "amapSatellite" : "amapVector");
            }
          }}}
        />

        {/* 卫星叠加层（可切换）*/}
        {layers.satellite && !["satellite","amapSatellite"].includes(activeTileLayer) && (
          <TileLayer
            key={`overlay-${satelliteKey}`}
            url={satelliteConfig.url}
            attribution={satelliteConfig.attribution}
            maxZoom={satelliteConfig.maxZoom ?? 19}
            subdomains={satelliteSubdomains}
            opacity={0.5}
          />
        )}

        {tileConfig.requiresKey && <TileLayer key={label} zIndex={3} maxZoom={tileConfig.maxZoom}
          url={`/api/tianditu?layer=${label}&x={x}&y={y}&z={z}`} />}
        {layers.conflicts && hotspots.map(h => <Circle key={h.name} center={[h.lat,h.lng]} radius={h.radius}
          interactive={false} pathOptions={{color:"#ff545e",weight:1.5,fillOpacity:0.18,dashArray:"5 3"}} />)}
        {layers.conflicts && hotspots.map(h => <CircleMarker key={`pin-${h.name}`} center={[h.lat,h.lng]} radius={6}
          pathOptions={{color:"#ff9d90",weight:1.5,fillColor:"#ec414a",fillOpacity:0.85}}>
          <Tooltip permanent direction="bottom" offset={[0,10]} className="zone-name">{h.name}</Tooltip>
        </CircleMarker>)}
        <ZoomControl position="bottomright" />
        <MapResize />

        {/* Data layers */}
        <NewsLayer />
      </LeafletMap>

      {/* Layer toggle controls overlay */}
      <div className="absolute top-3 left-3 z-[1100] w-[202px] max-w-[calc(100%-24px)] max-h-[calc(100%-24px)] overflow-y-auto rounded">
        <LayerControls status={status} retry={() => { setStatus("连接天地图中…"); retry(n=>n+1); }} />
      </div>

      {/* Timeline control */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000]">
        <TimelineControl />
      </div>
    </div>
  );
}
