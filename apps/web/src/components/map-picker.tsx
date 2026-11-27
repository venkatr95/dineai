// @ts-nocheck
"use client";

import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import Map, { Marker } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

export function MapPicker({ onLocationSelect }: { onLocationSelect?: (address: string, zip: string, lat: number, lng: number) => void }) {
  const { resolvedTheme } = useTheme();
  const [viewState, setViewState] = useState({
    longitude: 11.582,
    latitude: 48.1351,
    zoom: 12,
  });
  const [marker, setMarker] = useState({ longitude: 11.582, latitude: 48.1351 });
  const [address, setAddress] = useState("Loading address...");

  useEffect(() => {
    // Reverse geocode
    fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${marker.longitude},${marker.latitude}.json?access_token=${MAPBOX_TOKEN}`)
      .then(r => r.json())
      .then(data => {
        if (data.features && data.features.length > 0) {
          const place = data.features[0];
          const zip = data.features.find((f: any) => f.place_type.includes("postcode"))?.text || "";
          setAddress(place.place_name);
          onLocationSelect?.(place.place_name, zip, marker.latitude, marker.longitude);
        } else {
          setAddress("Unknown location");
        }
      })
      .catch(() => setAddress("Unknown location"));
  }, [marker]);

  return (
    <div className="flex flex-col gap-2">
      <div className="h-[200px] w-full overflow-hidden rounded-lg border border-line">
        <Map
          {...viewState}
          onMove={evt => setViewState(evt.viewState)}
          onClick={evt => setMarker({ longitude: evt.lngLat.lng, latitude: evt.lngLat.lat })}
          mapStyle={resolvedTheme === "dark" ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11"}
          mapboxAccessToken={MAPBOX_TOKEN}
        >
          <Marker longitude={marker.longitude} latitude={marker.latitude} anchor="bottom">
            <div className="map-pin relative h-4 w-4 rounded-full border-2 border-white bg-coral shadow-md" />
          </Marker>
        </Map>
      </div>
      <p className="text-xs text-muted">Pinned Location: <span className="text-ink">{address}</span></p>
    </div>
  );
}
