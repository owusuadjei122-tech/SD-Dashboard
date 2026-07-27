"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type PlanPeriod = "day" | "week" | "month" | "year";
export type PlanStatus = "posted" | "active" | "done" | "archived";
export type TaskStatus = "todo" | "doing" | "done";

export interface WorkspaceMember {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  role: string | null;
  avatar_url: string | null;
  google_avatar_url: string | null;
}

export interface WorkspacePlan {
  id: string;
  period: PlanPeriod;
  title: string;
  body: string;
  plan_date: string;
  status: PlanStatus;
  created_by: string;
  created_at: string;
  author_name: string | null;
}

export interface WorkspaceTask {
  id: string;
  plan_id: string | null;
  title: string;
  description: string;
  assignee_id: string | null;
  status: TaskStatus;
  due_date: string | null;
  created_by: string;
  created_at: string;
  assignee_name: string | null;
  assignee_email: string | null;
  plan_title: string | null;
}

export interface WorkspaceDocument {
  id: string;
  name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
  uploader_name: string | null;
  url: string | null;
}

export interface WorkspaceUpdate {
  id: string;
  body: string;
  created_by: string;
  created_at: string;
  author_name: string | null;
}

export interface WorkspaceSnapshot {
  plans: WorkspacePlan[];
  tasks: WorkspaceTask[];
  documents: WorkspaceDocument[];
  updates: WorkspaceUpdate[];
  members: WorkspaceMember[];
  currentUserId: string;
  isAdmin: boolean;
}

function displayName(row: {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
}) {
  const name = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
  return name || row.email || "Team member";
}

function revalidateWorkspace() {
  revalidatePath("/planning");
  revalidatePath("/planning/tasks");
  revalidatePath("/planning/documents");
  revalidatePath("/planning/board");
  revalidatePath("/planning/team");
}

async function requireWorkspaceUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to use Team Workspace.");

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("id, role, approval_status, modules_configured")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.approval_status !== "approved") {
    throw new Error("Your account must be approved to use Team Workspace.");
  }

  const isAdmin = profile.role === "admin";
  if (!isAdmin && profile.modules_configured !== false) {
    const { data: access } = await supabase
      .from("user_module_access")
      .select("module_id")
      .eq("user_id", user.id)
      .eq("module_id", "workspace")
      .maybeSingle();
    if (!access) throw new Error("You do not have access to Team Workspace.");
  }

  return { supabase, user, isAdmin };
}

export async function getWorkspaceSnapshot(): Promise<WorkspaceSnapshot> {
  const { supabase, user, isAdmin } = await requireWorkspaceUser();

  const [plansRes, tasksRes, docsRes, updatesRes, membersRes, accessRes] = await Promise.all([
    supabase
      .from("workspace_plans")
      .select("id, period, title, body, plan_date, status, created_by, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("workspace_tasks")
      .select("id, plan_id, title, description, assignee_id, status, due_date, created_by, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("workspace_documents")
      .select("id, name, storage_path, mime_type, size_bytes, uploaded_by, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("workspace_updates")
      .select("id, body, created_by, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("user_profiles")
      .select(
        "id, email, first_name, last_name, role, avatar_url, google_avatar_url, approval_status, modules_configured"
      )
      .eq("approval_status", "approved")
      .order("email"),
    supabase.from("user_module_access").select("user_id").eq("module_id", "workspace"),
  ]);

  if (plansRes.error?.message?.includes("does not exist")) {
    throw new Error(
      'Workspace tables are missing. Run supabase/migrations/00000000000006_workspace.sql in the Supabase SQL Editor.'
    );
  }

  const workspaceUserIds = new Set((accessRes.data || []).map((row) => row.user_id as string));
  const profiles = ((membersRes.data || []) as Array<
    WorkspaceMember & { modules_configured?: boolean | null; approval_status?: string }
  >).filter(
    (member) =>
      member.role === "admin" ||
      member.modules_configured === false ||
      workspaceUserIds.has(member.id)
  );
  const byId = new Map(profiles.map((p) => [p.id, p]));
  // Authors/assignees outside the filtered list still need names
  for (const row of membersRes.data || []) {
    if (!byId.has(row.id)) byId.set(row.id, row as WorkspaceMember);
  }

  const plans: WorkspacePlan[] = (plansRes.data || []).map((row) => ({
    ...row,
    period: row.period as PlanPeriod,
    status: row.status as PlanStatus,
    author_name: byId.has(row.created_by) ? displayName(byId.get(row.created_by)!) : null,
  }));

  const planTitleById = new Map(plans.map((p) => [p.id, p.title]));

  const tasks: WorkspaceTask[] = (tasksRes.data || []).map((row) => {
    const assignee = row.assignee_id ? byId.get(row.assignee_id) : null;
    return {
      ...row,
      status: row.status as TaskStatus,
      assignee_name: assignee ? displayName(assignee) : null,
      assignee_email: assignee?.email ?? null,
      plan_title: row.plan_id ? planTitleById.get(row.plan_id) ?? null : null,
    };
  });

  const documents: WorkspaceDocument[] = await Promise.all(
    (docsRes.data || []).map(async (row) => {
      let url: string | null = null;
      try {
        const { data } = await supabase.storage
          .from("workspace-docs")
          .createSignedUrl(row.storage_path, 60 * 60);
        url = data?.signedUrl ?? null;
      } catch {
        url = null;
      }
      const uploader = byId.get(row.uploaded_by);
      return {
        ...row,
        size_bytes: Number(row.size_bytes) || 0,
        uploader_name: uploader ? displayName(uploader) : null,
        url,
      };
    })
  );

  const updates: WorkspaceUpdate[] = (updatesRes.data || []).map((row) => ({
    ...row,
    author_name: byId.has(row.created_by) ? displayName(byId.get(row.created_by)!) : null,
  }));

  return {
    plans,
    tasks,
    documents,
    updates,
    members: profiles,
    currentUserId: user.id,
    isAdmin,
  };
}

export async function createPlan(input: {
  period: PlanPeriod;
  title: string;
  body: string;
  planDate: string;
}) {
  const { supabase, user } = await requireWorkspaceUser();
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || !body) throw new Error("Title and plan details are required.");

  const { error } = await supabase.from("workspace_plans").insert({
    period: input.period,
    title,
    body,
    plan_date: input.planDate || new Date().toISOString().slice(0, 10),
    created_by: user.id,
  });
  if (error) throw new Error(error.message);
  revalidateWorkspace();
}

export async function updatePlanStatus(id: string, status: PlanStatus) {
  const { supabase } = await requireWorkspaceUser();
  const { error } = await supabase.from("workspace_plans").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidateWorkspace();
}

export async function deletePlan(id: string) {
  const { supabase } = await requireWorkspaceUser();
  const { error } = await supabase.from("workspace_plans").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidateWorkspace();
}

export async function createTask(input: {
  title: string;
  description?: string;
  assigneeId?: string | null;
  planId?: string | null;
  dueDate?: string | null;
}) {
  const { supabase, user } = await requireWorkspaceUser();
  const title = input.title.trim();
  if (!title) throw new Error("Task title is required.");

  const { error } = await supabase.from("workspace_tasks").insert({
    title,
    description: (input.description || "").trim(),
    assignee_id: input.assigneeId || null,
    plan_id: input.planId || null,
    due_date: input.dueDate || null,
    created_by: user.id,
  });
  if (error) throw new Error(error.message);
  revalidateWorkspace();
}

export async function updateTaskStatus(id: string, status: TaskStatus) {
  const { supabase } = await requireWorkspaceUser();
  const { error } = await supabase.from("workspace_tasks").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidateWorkspace();
}

export async function deleteTask(id: string) {
  const { supabase } = await requireWorkspaceUser();
  const { error } = await supabase.from("workspace_tasks").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidateWorkspace();
}

export async function uploadWorkspaceDocument(formData: FormData) {
  const { supabase, user } = await requireWorkspaceUser();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Choose a file to upload.");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Files must be 20 MB or smaller.");
  }

  const safeName = file.name.replace(/[^\w.\- ()]+/g, "_");
  const path = `${user.id}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from("workspace-docs")
    .upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (uploadError) throw new Error(uploadError.message);

  const { error } = await supabase.from("workspace_documents").insert({
    name: file.name,
    storage_path: path,
    mime_type: file.type || null,
    size_bytes: file.size,
    uploaded_by: user.id,
  });
  if (error) {
    await supabase.storage.from("workspace-docs").remove([path]);
    throw new Error(error.message);
  }

  revalidateWorkspace();
}

export async function deleteWorkspaceDocument(id: string) {
  const { supabase } = await requireWorkspaceUser();
  const { data, error } = await supabase
    .from("workspace_documents")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Document not found.");

  await supabase.storage.from("workspace-docs").remove([data.storage_path]);
  const { error: deleteError } = await supabase.from("workspace_documents").delete().eq("id", id);
  if (deleteError) throw new Error(deleteError.message);
  revalidateWorkspace();
}

export async function createUpdate(body: string) {
  const { supabase, user } = await requireWorkspaceUser();
  const text = body.trim();
  if (!text) throw new Error("Write a short update first.");

  const { error } = await supabase.from("workspace_updates").insert({
    body: text,
    created_by: user.id,
  });
  if (error) throw new Error(error.message);
  revalidateWorkspace();
}

export async function deleteUpdate(id: string) {
  const { supabase } = await requireWorkspaceUser();
  const { error } = await supabase.from("workspace_updates").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidateWorkspace();
}
