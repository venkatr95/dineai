import { Children, useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, PLACE_CATEGORIES, categoryLabel, categoryTone, placeCategory } from "@dineai/config";
import { useTheme } from "./theme";

export function usePager(count: number, resetKey: string | number = "") {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  const pages = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(page, pages);
  const start = count === 0 ? 0 : (current - 1) * pageSize;
  const end = Math.min(count, start + pageSize);

  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);

  return { pageSize, setPageSize, page: current, setPage, pages, start, end, total: count };
}

export type PagerState = ReturnType<typeof usePager>;

export function useFoodBrowse<T>(items: readonly T[], categoryOf: (item: T) => string, resetKey: string | number = "") {
  const [category, setCategory] = useState("all");
  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of items) {
      const id = categoryOf(item);
      map[id] = (map[id] ?? 0) + 1;
    }
    return map;
  }, [items, categoryOf]);
  const filtered = useMemo(
    () => (category === "all" ? items : items.filter((item) => categoryOf(item) === category)),
    [items, category, categoryOf],
  );
  const pager = usePager(filtered.length, `${category}:${resetKey}`);
  return { category, setCategory, counts, filtered, pageItems: filtered.slice(pager.start, pager.end), pager };
}

export function placeKind(place: { category?: string | null; features?: readonly string[] | null }): string {
  return placeCategory(place);
}

/** Place-type tag. It is not a control; the card around it is the press target. */
export function CategoryBadge({ category }: { category: string }) {
  const { isDark } = useTheme();
  const tone = categoryTone(category);
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: isDark ? tone.darkBg : tone.lightBg,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
      }}
    >
      <Text style={{ color: isDark ? tone.darkText : tone.lightText, fontSize: 12, fontWeight: "600" }}>{categoryLabel(category)}</Text>
    </View>
  );
}

export function CategoryTabs({
  value,
  onChange,
  counts,
  total,
}: {
  value: string;
  onChange: (id: string) => void;
  counts: Record<string, number>;
  total: number;
}) {
  const { styles } = useTheme();
  const known = new Set<string>(PLACE_CATEGORIES.map((item) => item.id));
  const extras = Object.keys(counts).filter((id) => !known.has(id) && (counts[id] ?? 0) > 0);
  const tabs = [
    { id: "all", label: "All", count: total },
    ...PLACE_CATEGORIES.filter((item) => (counts[item.id] ?? 0) > 0 || value === item.id).map((item) => ({
      id: item.id,
      label: item.label,
      count: counts[item.id] ?? 0,
    })),
    ...extras.map((id) => ({ id, label: categoryLabel(id), count: counts[id] ?? 0 })),
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={[styles.row, { paddingRight: 12 }]}>
        {tabs.map((tab) => {
          const selected = value === tab.id;
          return (
            <Pressable key={tab.id} onPress={() => onChange(tab.id)} style={[styles.chip, selected ? styles.chipActive : null]}>
              <Text style={selected ? styles.chipTextActive : styles.chipText}>
                {tab.label} · {tab.count}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

export function ListPager({ pager }: { pager: PagerState }) {
  const { styles } = useTheme();
  if (pager.total <= DEFAULT_PAGE_SIZE) return null;
  const from = pager.total === 0 ? 0 : pager.start + 1;
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.note}>
        Showing {from}–{pager.end} of {pager.total}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[styles.row, { paddingRight: 12 }]}>
          {PAGE_SIZE_OPTIONS.map((size) => (
            <Pressable key={size} onPress={() => pager.setPageSize(size)} style={[styles.chip, pager.pageSize === size ? styles.chipActive : null]}>
              <Text style={pager.pageSize === size ? styles.chipTextActive : styles.chipText}>{size}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <View style={styles.between}>
        <Pressable onPress={() => pager.setPage(pager.page - 1)} disabled={pager.page <= 1}>
          <Text style={[styles.link, pager.page <= 1 ? { opacity: 0.4 } : null]}>Previous</Text>
        </Pressable>
        <Text style={styles.note}>
          Page {pager.page} of {pager.pages}
        </Text>
        <Pressable onPress={() => pager.setPage(pager.page + 1)} disabled={pager.page >= pager.pages}>
          <Text style={[styles.link, pager.page >= pager.pages ? { opacity: 0.4 } : null]}>Next</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Pages a block of already-rendered rows. Controls show when there are more than 10. */
export function PagedStack({ children }: { children: ReactNode }) {
  const items = Children.toArray(children);
  const pager = usePager(items.length);
  if (items.length === 0) return null;
  const visible = items.slice(pager.start, pager.end);
  return (
    <View style={{ gap: 12 }}>
      <ListPager pager={pager} />
      {visible}
      {pager.pages > 1 ? <ListPager pager={pager} /> : null}
    </View>
  );
}
