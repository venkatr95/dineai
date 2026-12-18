import { GroupBoard } from "@/components/platform";

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GroupBoard id={id} />;
}
