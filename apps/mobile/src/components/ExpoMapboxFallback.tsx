import React, { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View, Platform, ActivityIndicator } from "react-native";
import { WebView } from "react-native-webview";
import { MAPBOX_TOKEN } from "../location";

export type FallbackMarker = {
  id: string;
  coordinate: [number, number]; // [lng, lat]
  title?: string;
};

type Props = {
  center?: [number, number]; // [lng, lat]
  zoom?: number;
  markers?: FallbackMarker[];
  pickerMarker?: [number, number]; // [lng, lat]
  isDark?: boolean;
  onMarkerPress?: (id: string) => void;
  onMapPress?: (coords: [number, number]) => void;
  style?: object;
};

const WebViewComponent = WebView as unknown as React.ComponentType<any>;

export function ExpoMapboxFallback({
  center = [11.582, 48.1351],
  zoom = 12,
  markers = [],
  pickerMarker,
  isDark = false,
  onMarkerPress,
  onMapPress,
  style,
}: Props) {
  const webViewRef = useRef<any>(null);

  const html = useMemo(() => {
    const styleUrl = isDark ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11";
    const initialCenter = pickerMarker || center;

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <script src="https://api.mapbox.com/mapbox-gl-js/v3.4.0/mapbox-gl.js"></script>
  <link href="https://api.mapbox.com/mapbox-gl-js/v3.4.0/mapbox-gl.css" rel="stylesheet" />
  <style>
    body, html, #map { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: ${isDark ? "#121212" : "#f5f5f5"}; }
    .restaurant-marker {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #E85D45;
      border: 2px solid #ffffff;
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .picker-marker {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #FF6B5F;
      border: 3px solid #ffffff;
      box-shadow: 0 2px 6px rgba(0,0,0,0.4);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    mapboxgl.accessToken = "${MAPBOX_TOKEN}";
    const map = new mapboxgl.Map({
      container: 'map',
      style: '${styleUrl}',
      center: [${initialCenter[0]}, ${initialCenter[1]}],
      zoom: ${zoom},
      attributionControl: false
    });

    const activeMarkers = [];
    let pickerEl = null;

    function sendMessage(payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      } else if (window.parent) {
        window.parent.postMessage(JSON.stringify(payload), '*');
      }
    }

    const markersData = ${JSON.stringify(markers)};
    const isPicker = ${Boolean(pickerMarker)};

    map.on('load', () => {
      if (isPicker) {
        const el = document.createElement('div');
        el.className = 'picker-marker';
        pickerEl = new mapboxgl.Marker(el)
          .setLngLat([${(pickerMarker || center)[0]}, ${(pickerMarker || center)[1]}])
          .addTo(map);

        map.on('click', (e) => {
          pickerEl.setLngLat([e.lngLat.lng, e.lngLat.lat]);
          sendMessage({ type: 'mapPress', coordinates: [e.lngLat.lng, e.lngLat.lat] });
        });
      } else {
        markersData.forEach((item) => {
          const el = document.createElement('div');
          el.className = 'restaurant-marker';
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            sendMessage({ type: 'markerPress', id: item.id });
          });
          const m = new mapboxgl.Marker(el)
            .setLngLat(item.coordinate)
            .addTo(map);
          activeMarkers.push(m);
        });

        map.on('click', (e) => {
          sendMessage({ type: 'mapPress', coordinates: [e.lngLat.lng, e.lngLat.lat] });
        });
      }
    });

    window.updateMarkers = function(newMarkers) {
      activeMarkers.forEach((m) => m.remove());
      activeMarkers.length = 0;
      (newMarkers || []).forEach((item) => {
        const el = document.createElement('div');
        el.className = 'restaurant-marker';
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          sendMessage({ type: 'markerPress', id: item.id });
        });
        const m = new mapboxgl.Marker(el)
          .setLngLat(item.coordinate)
          .addTo(map);
        activeMarkers.push(m);
      });
    };

    window.addEventListener('message', (event) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data.type === 'setMarkers') {
          window.updateMarkers(data.markers);
        }
      } catch(e) {}
    });

    document.addEventListener('message', (event) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data.type === 'setMarkers') {
          window.updateMarkers(data.markers);
        }
      } catch(e) {}
    });
  </script>
</body>
</html>`;
  }, [center, zoom, pickerMarker, isDark]);

  useEffect(() => {
    if (pickerMarker || !webViewRef.current) return;
    const payload = JSON.stringify({ type: "setMarkers", markers });
    webViewRef.current.postMessage?.(payload);
  }, [markers, pickerMarker]);

  return (
    <View style={[styles.container, style]}>
      <WebViewComponent
        ref={webViewRef}
        originWhitelist={["*"]}
        source={{ html }}
        style={styles.webView}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color="#E85D45" size="small" />
          </View>
        )}
        onMessage={(event: { nativeEvent: { data: string } }) => {
          try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === "markerPress" && onMarkerPress) {
              onMarkerPress(data.id);
            } else if (data.type === "mapPress" && onMapPress) {
              onMapPress(data.coordinates);
            }
          } catch {
            // ignore non-json messages
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: "hidden",
  },
  webView: {
    flex: 1,
    backgroundColor: "transparent",
  },
  loadingContainer: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
});
