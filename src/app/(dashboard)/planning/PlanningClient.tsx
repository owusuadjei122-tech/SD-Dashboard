"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState, useTransition } from "react";
import {
  CalendarDays,
  CheckSquare,
  ClipboardList,
  FileText,
  FolderOpen,
  MessageSquareText,
  Plus,
  Trash2,
  Upload,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  createPlan,
  createTask,
  createUpdate,
  deletePlan,
  deleteTask,
  deleteUpdate,
  deleteWorkspaceDocument,
  getWorkspaceSnapshot,
  updatePlanStatus,
  updateTaskStatus,
  uploadWorkspaceDocument,
  type PlanPeriod,
  type PlanStatus,
  type TaskStatus,
  type WorkspaceSnapshot,
} from "@/lib/actions/workspace";

type WorkspaceView = "plans" | "tasks" | "documents" | "board" | "team";

const periods: PlanPeriod[] = ["year", "month", "week", "day"];

const periodLabels: Record<PlanPeriod, string> = {
  year: "Year",
  month: "Month",
  week: "Week",
  day: "Day",
};

const planStatusLabels: Record<PlanStatus, string> = {
  posted: "Posted",
  active: "In progress",
  done: "Done",
  archived: "Archived",
};

const taskStatusLabels: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "Doing",
  done: "Done",
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value: string | null) {
  if (!value) return "No date";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function fileSize(size: number) {
  if (size < 1000) return `${size} B`;
  if (size < 1000 * 1000) return `${Math.round(size / 1000)} KB`;
  return `${(size / 1000 / 1000).toFixed(1)} MB`;
}

function memberLabel(member: WorkspaceSnapshot["members"][number]) {
  const name = [member.first_name, member.last_name].filter(Boolean).join(" ").trim();
  return name ? `${name} (${member.email})` : member.email;
}

export function PlanningClient({
  initialView = "plans",
  initialData,
  initialError = null,
}: {
  initialView?: WorkspaceView;
  initialData: WorkspaceSnapshot;
  initialError?: string | null;
}) {
  const [view, setView] = useState<WorkspaceView>(initialView);
  const [data, setData] = useState(initialData);
  const [error, setError] = useState<string | null>(initialError);
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<void>) => {
    startTransition(async () => {
      try {
        setError(null);
        await action();
        setData(await getWorkspaceSnapshot());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    });
  };

  const stats = [
    { label: "Plans", value: data.plans.length, icon: ClipboardList },
    { label: "Open tasks", value: data.tasks.filter((t) => t.status !== "done").length, icon: CheckSquare },
    { label: "Documents", value: data.documents.length, icon: FolderOpen },
    { label: "People", value: data.members.length, icon: UsersRound },
  ];

  const titles: Record<WorkspaceView, string> = {
    plans: "Plans",
    tasks: "Tasks",
    documents: "Documents",
    board: "Board",
    team: "People",
  };

  return (
    <div className="animate-fade-in space-y-7">
      <header className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-label mb-2">Team Workspace</p>
          <h1 className="text-[32px] font-semibold leading-[1.1] tracking-tight text-foreground sm:text-[36px]">
            {titles[view]}
          </h1>
          <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
            Post plans, assign tasks, share documents, and leave short updates for the team. Everything is saved.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <WorkspaceTab active={view === "plans"} onClick={() => setView("plans")} icon={ClipboardList}>
            Plans
          </WorkspaceTab>
          <WorkspaceTab active={view === "tasks"} onClick={() => setView("tasks")} icon={CheckSquare}>
            Tasks
          </WorkspaceTab>
          <WorkspaceTab active={view === "documents"} onClick={() => setView("documents")} icon={FolderOpen}>
            Documents
          </WorkspaceTab>
          <WorkspaceTab active={view === "board"} onClick={() => setView("board")} icon={MessageSquareText}>
            Board
          </WorkspaceTab>
          <WorkspaceTab active={view === "team"} onClick={() => setView("team")} icon={UsersRound}>
            People
          </WorkspaceTab>
        </div>
      </header>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
          {/relation .* does not exist|workspace_plans/i.test(error) && (
            <span className="mt-1 block text-[13px]">
              Run migration{" "}
              <code className="rounded bg-red-100 px-1.5 py-0.5 text-[12px]">
                supabase/migrations/00000000000006_workspace.sql
              </code>{" "}
              in the Supabase SQL Editor.
            </span>
          )}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="surface-panel p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[12px] font-medium text-muted-foreground">{stat.label}</p>
                <p className="mt-2 text-[30px] font-semibold tracking-tight text-foreground">{stat.value}</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                <stat.icon className="h-5 w-5 text-primary" strokeWidth={1.75} />
              </div>
            </div>
          </div>
        ))}
      </section>

      {view === "plans" && <PlansView data={data} pending={pending} run={run} />}
      {view === "tasks" && <TasksView data={data} pending={pending} run={run} />}
      {view === "documents" && <DocumentsView data={data} pending={pending} run={run} />}
      {view === "board" && <BoardView data={data} pending={pending} run={run} />}
      {view === "team" && <TeamView data={data} />}
    </div>
  );
}

function WorkspaceTab({
  children,
  active,
  onClick,
  icon: Icon,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-[14px] font-semibold transition",
        active ? "bg-foreground text-background" : "bg-card text-foreground/80 ring-1 ring-border hover:bg-muted"
      )}
    >
      <Icon className="h-4 w-4" />
      {children}
    </button>
  );
}

function PlansView({
  data,
  pending,
  run,
}: {
  data: WorkspaceSnapshot;
  pending: boolean;
  run: (action: () => Promise<void>) => void;
}) {
  const [periodFilter, setPeriodFilter] = useState<"all" | PlanPeriod>("all");
  const [form, setForm] = useState({
    period: "week" as PlanPeriod,
    title: "",
    body: "",
    planDate: today(),
  });

  const plans = useMemo(
    () => data.plans.filter((plan) => periodFilter === "all" || plan.period === periodFilter),
    [data.plans, periodFilter]
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      await createPlan(form);
      setForm({ period: "week", title: "", body: "", planDate: today() });
    });
  };

  return (
    <section className="grid gap-5 xl:grid-cols-[380px_1fr]">
      <form onSubmit={submit} className="surface-panel h-fit space-y-4 p-5">
        <div>
          <h2 className="text-[18px] font-semibold text-foreground">Create plan</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Post a yearly, monthly, weekly, or daily plan for the team to see.
          </p>
        </div>
        <label className="space-y-1.5 block">
          <span className="text-[13px] font-medium text-foreground/80">Period</span>
          <select
            value={form.period}
            onChange={(e) => setForm((c) => ({ ...c, period: e.target.value as PlanPeriod }))}
            className="h-10 w-full rounded-[10px] border border-border bg-muted px-3 text-[14px] outline-none focus:border-primary/50 focus:bg-card focus:ring-2 focus:ring-primary/15"
          >
            {periods.map((period) => (
              <option key={period} value={period}>
                {periodLabels[period]}
              </option>
            ))}
          </select>
        </label>
        <Input
          value={form.title}
          onChange={(e) => setForm((c) => ({ ...c, title: e.target.value }))}
          placeholder="Plan title"
          required
        />
        <textarea
          value={form.body}
          onChange={(e) => setForm((c) => ({ ...c, body: e.target.value }))}
          placeholder="Goals, agenda, or instructions for the team"
          required
          className="min-h-[140px] w-full resize-y rounded-[10px] border border-border bg-muted px-3 py-2 text-[14px] outline-none placeholder:text-muted-foreground focus:border-primary/50 focus:bg-card focus:ring-2 focus:ring-primary/15"
        />
        <Input
          type="date"
          value={form.planDate}
          onChange={(e) => setForm((c) => ({ ...c, planDate: e.target.value }))}
        />
        <Button type="submit" disabled={pending} className="w-full gap-2">
          <Plus className="h-4 w-4" />
          {pending ? "Saving..." : "Post plan"}
        </Button>
      </form>

      <div className="space-y-4">
        <div className="surface-panel p-4">
          <div className="flex flex-wrap gap-2">
            {(["all", ...periods] as const).map((period) => (
              <button
                key={period}
                type="button"
                onClick={() => setPeriodFilter(period)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-[13px] font-semibold transition",
                  periodFilter === period
                    ? "bg-foreground text-background"
                    : "bg-muted text-foreground/80 hover:bg-muted"
                )}
              >
                {period === "all" ? "All" : periodLabels[period]}
              </button>
            ))}
          </div>
        </div>

        {plans.length === 0 && (
          <div className="surface-panel p-8 text-center text-[14px] text-muted-foreground">
            No plans yet. Post the first one for the team.
          </div>
        )}

        {plans.map((plan) => (
          <article key={plan.id} className="surface-panel overflow-hidden">
            <div className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="bg-muted text-foreground/80">
                      {periodLabels[plan.period]} plan
                    </Badge>
                    <Badge variant="secondary" className="bg-[#eaf8ee] text-[#1f8f46]">
                      {planStatusLabels[plan.status]}
                    </Badge>
                  </div>
                  <h3 className="text-[18px] font-semibold text-foreground">{plan.title}</h3>
                  <p className="mt-2 whitespace-pre-line text-[14px] leading-6 text-foreground/80">{plan.body}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={pending}
                  onClick={() => run(() => deletePlan(plan.id))}
                  className="text-muted-foreground hover:text-[#ff3b30]"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid gap-3 border-t border-border/60 pt-4 md:grid-cols-3">
                <SmallInfo icon={CalendarDays} label="Plan date" value={formatDate(plan.plan_date)} />
                <SmallInfo icon={UsersRound} label="Posted by" value={plan.author_name || "Team"} />
                <div>
                  <p className="text-[12px] font-medium text-muted-foreground">Status</p>
                  <select
                    value={plan.status}
                    disabled={pending}
                    onChange={(e) =>
                      run(() => updatePlanStatus(plan.id, e.target.value as PlanStatus))
                    }
                    className="mt-1 h-10 w-full rounded-[10px] border border-border bg-muted px-3 text-[14px] outline-none focus:border-primary/50 focus:bg-card focus:ring-2 focus:ring-primary/15"
                  >
                    {Object.entries(planStatusLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function TasksView({
  data,
  pending,
  run,
}: {
  data: WorkspaceSnapshot;
  pending: boolean;
  run: (action: () => Promise<void>) => void;
}) {
  const [form, setForm] = useState({
    title: "",
    description: "",
    assigneeId: "",
    planId: "",
    dueDate: "",
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      await createTask({
        title: form.title,
        description: form.description,
        assigneeId: form.assigneeId || null,
        planId: form.planId || null,
        dueDate: form.dueDate || null,
      });
      setForm({ title: "", description: "", assigneeId: "", planId: "", dueDate: "" });
    });
  };

  return (
    <section className="grid gap-5 xl:grid-cols-[380px_1fr]">
      <form onSubmit={submit} className="surface-panel h-fit space-y-4 p-5">
        <div>
          <h2 className="text-[18px] font-semibold text-foreground">Assign task</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">Give someone a clear task by their email.</p>
        </div>
        <Input
          value={form.title}
          onChange={(e) => setForm((c) => ({ ...c, title: e.target.value }))}
          placeholder="Task title"
          required
        />
        <textarea
          value={form.description}
          onChange={(e) => setForm((c) => ({ ...c, description: e.target.value }))}
          placeholder="Optional details"
          className="min-h-[100px] w-full resize-y rounded-[10px] border border-border bg-muted px-3 py-2 text-[14px] outline-none placeholder:text-muted-foreground focus:border-primary/50 focus:bg-card focus:ring-2 focus:ring-primary/15"
        />
        <label className="space-y-1.5 block">
          <span className="text-[13px] font-medium text-foreground/80">Assign to</span>
          <select
            value={form.assigneeId}
            onChange={(e) => setForm((c) => ({ ...c, assigneeId: e.target.value }))}
            className="h-10 w-full rounded-[10px] border border-border bg-muted px-3 text-[14px] outline-none focus:border-primary/50 focus:bg-card focus:ring-2 focus:ring-primary/15"
          >
            <option value="">Unassigned</option>
            {data.members.map((member) => (
              <option key={member.id} value={member.id}>
                {memberLabel(member)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 block">
          <span className="text-[13px] font-medium text-foreground/80">Linked plan (optional)</span>
          <select
            value={form.planId}
            onChange={(e) => setForm((c) => ({ ...c, planId: e.target.value }))}
            className="h-10 w-full rounded-[10px] border border-border bg-muted px-3 text-[14px] outline-none focus:border-primary/50 focus:bg-card focus:ring-2 focus:ring-primary/15"
          >
            <option value="">No plan</option>
            {data.plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.title}
              </option>
            ))}
          </select>
        </label>
        <Input
          type="date"
          value={form.dueDate}
          onChange={(e) => setForm((c) => ({ ...c, dueDate: e.target.value }))}
        />
        <Button type="submit" disabled={pending} className="w-full gap-2">
          <Plus className="h-4 w-4" />
          {pending ? "Saving..." : "Add task"}
        </Button>
      </form>

      <div className="surface-panel overflow-hidden">
        <div className="border-b border-border/60 p-5">
          <h2 className="text-[18px] font-semibold text-foreground">Team tasks</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">{data.tasks.length} tasks saved for the team.</p>
        </div>
        <div className="divide-y divide-border/60">
          {data.tasks.length === 0 && (
            <p className="p-8 text-center text-[14px] text-muted-foreground">No tasks yet.</p>
          )}
          {data.tasks.map((task) => (
            <div key={task.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap gap-2">
                  <Badge variant="secondary" className="bg-muted text-foreground/80">
                    {taskStatusLabels[task.status]}
                  </Badge>
                  {task.plan_title && (
                    <Badge variant="secondary" className="bg-[#e8f2ff] text-primary">
                      {task.plan_title}
                    </Badge>
                  )}
                </div>
                <h3 className="text-[16px] font-semibold text-foreground">{task.title}</h3>
                {task.description && (
                  <p className="mt-1 whitespace-pre-line text-[14px] text-foreground/80">{task.description}</p>
                )}
                <p className="mt-2 text-[12px] text-muted-foreground">
                  {task.assignee_email
                    ? `Assigned to ${task.assignee_name || task.assignee_email}`
                    : "Unassigned"}
                  {task.due_date ? ` · Due ${formatDate(task.due_date)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={task.status}
                  disabled={pending}
                  onChange={(e) => run(() => updateTaskStatus(task.id, e.target.value as TaskStatus))}
                  className="h-10 rounded-[10px] border border-border bg-muted px-3 text-[14px] outline-none"
                >
                  {Object.entries(taskStatusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={pending}
                  onClick={() => run(() => deleteTask(task.id))}
                  className="text-muted-foreground hover:text-[#ff3b30]"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DocumentsView({
  data,
  pending,
  run,
}: {
  data: WorkspaceSnapshot;
  pending: boolean;
  run: (action: () => Promise<void>) => void;
}) {
  const onUpload = (files: FileList | null) => {
    if (!files?.length) return;
    run(async () => {
      for (const file of Array.from(files)) {
        const formData = new FormData();
        formData.set("file", file);
        await uploadWorkspaceDocument(formData);
      }
    });
  };

  return (
    <section className="grid gap-5 xl:grid-cols-[360px_1fr]">
      <div className="surface-panel h-fit p-5">
        <h2 className="text-[18px] font-semibold text-foreground">Upload document</h2>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
          Agendas, PDFs, reports, and instructions stay here for everyone with workspace access.
        </p>
        <label className="mt-5 flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-[14px] border border-dashed border-border bg-muted p-6 text-center transition hover:bg-muted">
          <Upload className="mb-3 h-8 w-8 text-muted-foreground" strokeWidth={1.5} />
          <span className="text-[14px] font-semibold text-foreground">
            {pending ? "Uploading..." : "Choose files"}
          </span>
          <span className="mt-1 text-[12px] text-muted-foreground">Up to 20 MB each</span>
          <input
            type="file"
            multiple
            disabled={pending}
            className="sr-only"
            onChange={(e) => onUpload(e.target.files)}
          />
        </label>
      </div>

      <div className="surface-panel overflow-hidden">
        <div className="border-b border-border/60 p-5">
          <h2 className="text-[18px] font-semibold text-foreground">Shared documents</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">{data.documents.length} files available.</p>
        </div>
        <div className="divide-y divide-border/60">
          {data.documents.length === 0 && (
            <p className="p-8 text-center text-[14px] text-muted-foreground">No documents uploaded yet.</p>
          )}
          {data.documents.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e8f2ff]">
                  <FileText className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0">
                  {doc.url ? (
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-[15px] font-semibold text-primary hover:underline"
                    >
                      {doc.name}
                    </a>
                  ) : (
                    <p className="truncate text-[15px] font-semibold text-foreground">{doc.name}</p>
                  )}
                  <p className="text-[12px] text-muted-foreground">
                    {fileSize(doc.size_bytes)} · {formatDate(doc.created_at)} by{" "}
                    {doc.uploader_name || "Team"}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={pending}
                onClick={() => run(() => deleteWorkspaceDocument(doc.id))}
                className="text-muted-foreground hover:text-[#ff3b30]"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function BoardView({
  data,
  pending,
  run,
}: {
  data: WorkspaceSnapshot;
  pending: boolean;
  run: (action: () => Promise<void>) => void;
}) {
  const [body, setBody] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      await createUpdate(body);
      setBody("");
    });
  };

  return (
    <section className="mx-auto grid w-full max-w-3xl gap-5">
      <form onSubmit={submit} className="surface-panel space-y-4 p-5">
        <div>
          <h2 className="text-[18px] font-semibold text-foreground">Post an update</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            A simple team board — announcements, notes, or quick check-ins.
          </p>
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What should the team know?"
          required
          className="min-h-[110px] w-full resize-y rounded-[10px] border border-border bg-muted px-3 py-2 text-[14px] outline-none placeholder:text-muted-foreground focus:border-primary/50 focus:bg-card focus:ring-2 focus:ring-primary/15"
        />
        <Button type="submit" disabled={pending} className="gap-2">
          <Plus className="h-4 w-4" />
          {pending ? "Posting..." : "Post update"}
        </Button>
      </form>

      <div className="space-y-3">
        {data.updates.length === 0 && (
          <div className="surface-panel p-8 text-center text-[14px] text-muted-foreground">
            No updates yet. Start the conversation.
          </div>
        )}
        {data.updates.map((update) => (
          <article key={update.id} className="surface-panel p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[13px] font-semibold text-foreground">
                  {update.author_name || "Team"}
                  <span className="ml-2 font-normal text-muted-foreground">
                    {formatDateTime(update.created_at)}
                  </span>
                </p>
                <p className="mt-2 whitespace-pre-line text-[15px] leading-6 text-foreground/80">
                  {update.body}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={pending}
                onClick={() => run(() => deleteUpdate(update.id))}
                className="text-muted-foreground hover:text-[#ff3b30]"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function TeamView({ data }: { data: WorkspaceSnapshot }) {
  return (
    <section className="surface-panel overflow-hidden">
      <div className="border-b border-border/60 p-5">
        <h2 className="text-[18px] font-semibold text-foreground">People in the workspace</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Approved members you can assign tasks to. Invite or manage access from Access control.
        </p>
        {data.isAdmin && (
          <Link
            href="/admin/members"
            className="mt-3 inline-flex text-[13px] font-semibold text-primary hover:underline"
          >
            Open Access control →
          </Link>
        )}
      </div>
      <div className="divide-y divide-border/60">
        {data.members.map((member) => (
          <div key={member.id} className="flex items-center justify-between gap-4 p-5">
            <div>
              <h3 className="text-[15px] font-semibold text-foreground">
                {memberLabel(member)}
              </h3>
              <p className="mt-1 text-[12px] text-muted-foreground">
                {member.role === "admin" ? "Admin" : "Member"}
              </p>
            </div>
            <Badge variant="secondary" className="bg-[#eaf8ee] text-[#1f8f46]">
              Approved
            </Badge>
          </div>
        ))}
      </div>
    </section>
  );
}

function SmallInfo({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
}) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div>
        <p className="text-[12px] font-medium text-muted-foreground">{label}</p>
        <p className="text-[14px] font-semibold text-foreground">{value}</p>
      </div>
    </div>
  );
}
