"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export interface UserLocation {
  latitude: number;
  longitude: number;
  label: string;
}

interface LocationContextType {
  location: UserLocation | null;
  setLocation: (loc: UserLocation | null) => void;
  isLoading: boolean;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [location, setLocationState] = useState<UserLocation | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem("user_location");
    if (saved) {
      try {
        setLocationState(JSON.parse(saved));
        setIsLoading(false);
      } catch {
        // ignore
      }
    } else {
      // Default to Munich or current location
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const loc = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, label: "Current Location" };
            setLocationState(loc);
            setIsLoading(false);
          },
          () => {
            setIsLoading(false);
          }
        );
      } else {
        setIsLoading(false);
      }
    }
  }, []);

  const setLocation = (loc: UserLocation | null) => {
    setLocationState(loc);
    if (loc) {
      localStorage.setItem("user_location", JSON.stringify(loc));
    } else {
      localStorage.removeItem("user_location");
    }
  };

  return <LocationContext.Provider value={{ location, setLocation, isLoading }}>{children}</LocationContext.Provider>;
}

export function useLocation() {
  const context = useContext(LocationContext);
  if (context === undefined) {
    throw new Error("useLocation must be used within a LocationProvider");
  }
  return context;
}
