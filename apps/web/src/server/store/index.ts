import { withFoodCatalog } from "../food-catalog";
import { dataMode } from "../env";
import { createFileStore, type DemoStore } from "./demo";
import { createSupabaseAdmin, SupabaseStore } from "./supabase";
import type { Store } from "./types";

const CATALOG_VERSION = "food-db-cities-1";
const globalStore = globalThis as unknown as { dineaiStore?: Store; dineaiCatalog?: string };
let devStore: Store | undefined;

function createStore(): Store {
  const mode = dataMode();
  const inner = mode === "supabase" ? new SupabaseStore(createSupabaseAdmin()) : createFileStore();
  return withFoodCatalog(inner);
}

export function getStore(): Store {
  const stale = globalStore.dineaiCatalog !== CATALOG_VERSION;
  if (process.env.NODE_ENV !== "development") {
    if (stale || !globalStore.dineaiStore) {
      globalStore.dineaiStore = createStore();
      globalStore.dineaiCatalog = CATALOG_VERSION;
    }
    return globalStore.dineaiStore;
  }
  // A global singleton survives hot reload and keeps the previous store class.
  if (stale || !devStore) {
    devStore = createStore();
    globalStore.dineaiCatalog = CATALOG_VERSION;
    globalStore.dineaiStore = devStore;
  }
  return devStore;
}

export function setStoreForTests(store: DemoStore): void {
  globalStore.dineaiStore = store;
  devStore = store;
}

export type { Store } from "./types";
