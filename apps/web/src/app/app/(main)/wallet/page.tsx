import { WalletCard } from "@/components/platform";

export default function WalletPage() {
  return (
    <>
      <h1 className="serif text-5xl text-plum">Offer wallet</h1>
      <p className="mt-2 max-w-xl text-muted">One reference per booking. Staff can read it. Points update when you remember a place after the visit.</p>
      <div className="mt-6">
        <WalletCard />
      </div>
    </>
  );
}
