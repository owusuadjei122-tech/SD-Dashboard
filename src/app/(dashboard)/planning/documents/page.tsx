import { trackActivity } from "@/lib/actions/user";
import { PlanningClient } from "../PlanningClient";
import { loadWorkspaceOrEmpty } from "../load";

export const dynamic = "force-dynamic";

export default async function PlanningDocumentsPage() {
  await trackActivity({
    activity_type: "page_view",
    module: "planning",
    description: "Viewed planner documents",
  });

  const { data, error } = await loadWorkspaceOrEmpty();
  return <PlanningClient initialView="documents" initialData={data} initialError={error} />;
}
