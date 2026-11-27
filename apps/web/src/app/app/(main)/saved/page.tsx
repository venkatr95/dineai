import { FoodPlaceCards } from "@/components/food-place-cards";
import { getActor } from "@/server/actor";
import { listSaved } from "@/server/services/concierge";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const actor = await getActor();
  const restaurants = await listSaved(getStore(), actor);
  return (
    <>
      <h1 className="serif text-5xl text-plum">Saved</h1>
      <FoodPlaceCards
        places={restaurants}
        variant="saved"
        emptyLabel="Nothing saved yet. When a room feels right, keep it from the concierge."
      />
    </>
  );
}
