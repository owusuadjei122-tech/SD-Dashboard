import { trackActivity } from "@/lib/actions/user";
import { PlanningClient } from "./PlanningClient";
import { loadWorkspaceOrEmpty } from "./load";

export const dynamic = "force-dynamic";

export default async function PlanningPage() {
  await trackActivity({
    activity_type: "page_view",
    module: "planning",
    description: "Viewed company planner workspace",
  });

  const { data, error } = await loadWorkspaceOrEmpty();
  return <PlanningClient initialView="plans" initialData={data} initialError={error} />;
}
