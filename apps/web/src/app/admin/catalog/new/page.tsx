import Link from "next/link";
import { RestaurantEditor } from "@/components/restaurant-editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add restaurant" };

export default function NewRestaurantPage() {
  return (
    <div className="space-y-6">
      <Link href="/admin/catalog" className="text-sm text-muted underline">
        Back to catalog
      </Link>
      <div>
        <h1 className="serif text-5xl text-plum">Add a restaurant</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted">
          Hours stay closed until you set both an open and a close time. The house stays hidden until you publish it. A new review is posted as your admin account.
        </p>
      </div>
      <RestaurantEditor restaurant={null} contact={null} reviews={[]} />
    </div>
  );
}
