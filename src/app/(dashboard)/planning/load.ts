import { getWorkspaceSnapshot, type WorkspaceSnapshot } from "@/lib/actions/workspace";

const empty = (userId = "", isAdmin = false): WorkspaceSnapshot => ({
  plans: [],
  tasks: [],
  documents: [],
  updates: [],
  members: [],
  currentUserId: userId,
  isAdmin,
});

/** Loads workspace data; surfaces a clear error when migration 06 is not applied. */
export async function loadWorkspaceOrEmpty(): Promise<{
  data: WorkspaceSnapshot;
  error: string | null;
}> {
  try {
    return { data: await getWorkspaceSnapshot(), error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load Team Workspace.";
    return { data: empty(), error: message };
  }
}
