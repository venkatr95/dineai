import React, { useState, useEffect, useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";
import { MAPBOX_TOKEN } from "../location";
import { loadMapbox } from "../mapbox";
import { ExpoMapboxFallback } from "./ExpoMapboxFallback";
import { useTheme } from "../theme";

export function MobileMapPicker({ onLocationSelect }: { onLocationSelect?: (address: string, zip: string, lat: number, lng: number) => void }) {
  const { isDark, activeColors } = useTheme();
  const MapboxGL = useMemo(() => loadMapbox(), []);
  const [marker, setMarker] = useState<[number, number]>([11.582, 48.1351]);
  const [address, setAddress] = useState("Loading address...");

  useEffect(() => {
    const [lng, lat] = marker;
    fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${MAPBOX_TOKEN}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.features && data.features.length > 0) {
          const place = data.features[0];
          const zip = data.features.find((f: { place_type: string[]; text: string }) => f.place_type.includes("postcode"))?.text || "";
          setAddress(place.place_name);
          if (lat !== undefined && lng !== undefined) {
            onLocationSelect?.(place.place_name, zip, lat, lng);
          }
        } else {
          setAddress("Unknown location");
        }
      })
      .catch(() => setAddress("Unknown location"));
  }, [marker]);

  return (
    <View style={styles.container}>
      <View style={[styles.mapContainer, { borderColor: activeColors.line }]}>
        {MapboxGL ? (
          <MapboxGL.MapView
            style={styles.map}
            styleURL={isDark ? MapboxGL.StyleURL.Dark : MapboxGL.StyleURL.Light}
            onPress={(event: { geometry: { coordinates: number[] } }) => setMarker([event.geometry.coordinates[0]!, event.geometry.coordinates[1]!])}
          >
            <MapboxGL.Camera zoomLevel={12} centerCoordinate={marker} />
            <MapboxGL.PointAnnotation id="marker" coordinate={marker}>
              <View style={styles.pin} />
            </MapboxGL.PointAnnotation>
          </MapboxGL.MapView>
        ) : (
          <ExpoMapboxFallback
            style={styles.map}
            pickerMarker={marker}
            isDark={isDark}
            onMapPress={(coords) => setMarker(coords)}
          />
        )}
      </View>
      <Text style={[styles.text, { color: activeColors.muted }]}>Pinned Location: {address}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  mapContainer: { height: 200, width: "100%", borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: "#e8dcd4" },
  map: { flex: 1 },
  fallback: { alignItems: "center", justifyContent: "center", padding: 16 },
  pin: { height: 16, width: 16, borderRadius: 8, backgroundColor: "#ff6b5f", borderWidth: 2, borderColor: "white" },
  text: { fontSize: 12, color: "#6e6570" },
});
