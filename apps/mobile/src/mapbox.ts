import { type ComponentType, type ReactNode } from "react";
import { NativeModules } from "react-native";
import { MAPBOX_TOKEN } from "./location";

type MapPressEvent = { geometry: { coordinates: number[] } };

export type MapboxModule = {
  setAccessToken: (token: string) => void;
  StyleURL: { Dark: string; Light: string };
  MapView: ComponentType<{
    style?: object;
    styleURL?: string;
    onPress?: (event: MapPressEvent) => void;
    children?: ReactNode;
  }>;
  Camera: ComponentType<{ zoomLevel?: number; centerCoordinate?: number[] }>;
  PointAnnotation: ComponentType<{
    id: string;
    coordinate: number[];
    onSelected?: () => void;
    children?: ReactNode;
  }>;
};

let loaded: MapboxModule | null | undefined;

/** Expo Go has no Mapbox native module. Importing the package throws before render. */
export function loadMapbox(): MapboxModule | null {
  if (loaded !== undefined) return loaded;
  if (NativeModules.RNMBXModule == null) {
    loaded = null;
    return null;
  }
  try {
    const maps = require("@rnmapbox/maps").default as MapboxModule;
    maps.setAccessToken(MAPBOX_TOKEN);
    loaded = maps;
    return maps;
  } catch {
    loaded = null;
    return null;
  }
}
