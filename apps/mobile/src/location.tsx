import { createContext, useContext, useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import * as Location from "expo-location";
import { useTheme } from "./theme";

export const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN || "";

export type Place = { latitude: number; longitude: number; label: string };

type LocationValue = {
  place: Place | null;
  setPlace: (place: Place | null) => void;
};

const LocationContext = createContext<LocationValue | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [place, setPlace] = useState<Place | null>(null);
  return <LocationContext.Provider value={{ place, setPlace }}>{children}</LocationContext.Provider>;
}

export function usePlace(): LocationValue {
  const value = useContext(LocationContext);
  if (!value) throw new Error("Location is unavailable.");
  return value;
}

export async function geocode(query: string): Promise<{ latitude: number; longitude: number } | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(trimmed)}`, {
      headers: { Accept: "application/json", "User-Agent": "DineAI/1.0" },
    });
    const data = (await res.json()) as Array<{ lat: string; lon: string }>;
    const hit = data[0];
    if (!hit) return null;
    return { latitude: Number(hit.lat), longitude: Number(hit.lon) };
  } catch {
    return null;
  }
}

export async function readDeviceLocation(): Promise<{ latitude: number; longitude: number } | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return null;
  const position = await Location.getCurrentPositionAsync({});
  return { latitude: position.coords.latitude, longitude: position.coords.longitude };
}

type Feature = { id: string; place_name: string; center: [number, number] };

export function LocationChip() {
  const { place, setPlace } = usePlace();
  const { styles, activeColors } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Feature[]>([]);
  const [searching, setSearching] = useState(false);

  async function search(text: string) {
    setQuery(text);
    if (text.trim().length < 3) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(text)}.json?access_token=${MAPBOX_TOKEN}&types=place,address`,
      );
      const data = (await res.json()) as { features?: Feature[] };
      setResults(data.features ?? []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function useCurrent() {
    const next = await readDeviceLocation();
    if (!next) return;
    setPlace({ ...next, label: "Current location" });
    setOpen(false);
  }

  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={() => setOpen((value) => !value)} style={[styles.chip, styles.chipFill, { alignSelf: "flex-start" }]}>
        <Text style={styles.chipText}>{place?.label || "Set location"}</Text>
      </Pressable>
      {open ? (
        <View style={styles.card}>
          <TextInput
            value={query}
            onChangeText={(text) => void search(text)}
            placeholder="Search address or city..."
            placeholderTextColor={activeColors.muted}
            style={styles.input}
          />
          <Pressable onPress={() => void useCurrent()}>
            <Text style={styles.link}>Use current location</Text>
          </Pressable>
          {results.map((feature) => (
            <Pressable
              key={feature.id}
              onPress={() => {
                const [longitude, latitude] = feature.center;
                if (latitude === undefined || longitude === undefined) return;
                setPlace({
                  latitude,
                  longitude,
                  label: feature.place_name.split(",")[0] || feature.place_name,
                });
                setOpen(false);
              }}
            >
              <Text style={styles.small}>{feature.place_name}</Text>
            </Pressable>
          ))}
          {searching ? <Text style={styles.note}>Searching...</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
