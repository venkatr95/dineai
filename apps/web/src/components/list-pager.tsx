"use client";

import { Children, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, PLACE_CATEGORIES, categoryLabel, placeCategory } from "@dineai/config";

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

  return {
    pageSize,
    setPageSize,
    page: current,
    setPage,
    pages,
    start,
    end,
    total: count,
  };
}

export type PagerState = ReturnType<typeof usePager>;

export function useFoodBrowse<T>(items: readonly T[], categoryOf: (item: T) => string) {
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
  const pager = usePager(filtered.length, category);
  const pageItems = filtered.slice(pager.start, pager.end);
  return { category, setCategory, counts, filtered, pageItems, pager };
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
    <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Place type">
      {tabs.map((tab) => {
        const selected = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`shrink-0 rounded-full px-3 py-2 text-sm ${selected ? "bg-plum text-white" : "border border-line bg-white text-plum"}`}
          >
            {tab.label} · {tab.count}
          </button>
        );
      })}
    </div>
  );
}

export function PageControls({ pager }: { pager: PagerState }) {
  if (pager.total <= DEFAULT_PAGE_SIZE) return null;
  const from = pager.total === 0 ? 0 : pager.start + 1;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">
        Showing {from}–{pager.end} of {pager.total}
      </p>
      <label className="flex items-center gap-2 text-sm text-muted">
        Per page
        <select
          aria-label="Per page"
          value={pager.pageSize}
          onChange={(event) => pager.setPageSize(Number(event.target.value))}
          className="rounded-full border border-line bg-white px-2 py-1 text-sm text-plum"
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={pager.page <= 1}
          onClick={() => pager.setPage(pager.page - 1)}
          className="rounded-full border border-line bg-white px-4 py-2 text-sm disabled:opacity-50"
        >
          Previous
        </button>
        <span className="text-sm text-muted">
          Page {pager.page} of {pager.pages}
        </span>
        <button
          type="button"
          disabled={pager.page >= pager.pages}
          onClick={() => pager.setPage(pager.page + 1)}
          className="rounded-full border border-line bg-white px-4 py-2 text-sm disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  );
}

/** Pages a list of already-rendered rows. Controls appear when there are more than 10. */
export function PagedList({ children, listClassName }: { children: ReactNode; listClassName: string }) {
  const items = Children.toArray(children);
  const pager = usePager(items.length);
  const visible = items.slice(pager.start, pager.end);
  return (
    <div>
      <PageControls pager={pager} />
      <ul className={listClassName}>{visible}</ul>
      {pager.pages > 1 ? <PageControls pager={pager} /> : null}
    </div>
  );
}

export function categoryOfPlace(place: { category?: string | null; features?: readonly string[] | null }): string {
  return placeCategory(place);
}
