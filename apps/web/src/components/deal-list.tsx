export type DealCard = {
  id: string;
  title: string;
  summary: string;
  terms: string;
  dealType: string;
  valueAmount: number;
  memberRequired: boolean;
  partySizeMin: number;
  partySizeMax: number;
  weekdays: string[];
  timeStart: string | null;
  timeEnd: string | null;
  status?: string;
};

export function dealValueLabel(deal: Pick<DealCard, "dealType" | "valueAmount">): string {
  if (deal.dealType === "percent_off") return `${deal.valueAmount}% off food`;
  if (deal.dealType === "fixed_off") return `€${deal.valueAmount} off`;
  if (deal.dealType === "set_menu") return `Set menu €${deal.valueAmount}`;
  return "Complimentary item";
}

export function DealList({ deals }: { deals: DealCard[] }) {
  if (deals.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="serif text-3xl text-plum">Offers</h2>
      <ul className="mt-4 space-y-3">
        {deals.map((deal) => (
          <li key={deal.id} className="rounded-[28px] bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-coral">{deal.memberRequired ? "Plus members" : "Everyone"} · {dealValueLabel(deal)}</p>
            <h3 className="serif mt-1 text-2xl text-plum">{deal.title}</h3>
            <p className="mt-2 text-sm">{deal.summary}</p>
            <p className="mt-2 text-sm text-muted">
              Parties {deal.partySizeMin}–{deal.partySizeMax}
              {deal.weekdays.length ? ` · ${deal.weekdays.join(", ")}` : " · any open day"}
              {deal.timeStart ? ` · ${deal.timeStart}–${deal.timeEnd ?? "close"}` : ""}
            </p>
            <p className="mt-2 text-sm text-muted">{deal.terms}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
