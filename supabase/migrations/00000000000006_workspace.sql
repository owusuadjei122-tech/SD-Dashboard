-- Team Workspace: plans, tasks, documents, and a simple board.
-- Idempotent — safe to re-run.

-- ---------------------------------------------------------------------------
-- Access helper: approved users with the workspace module (or admins)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_workspace_access(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p_user_id IS NOT NULL
    AND (
      public.is_platform_admin(p_user_id)
      OR EXISTS (
        SELECT 1
        FROM public.user_profiles up
        WHERE up.id = p_user_id
          AND up.approval_status = 'approved'
          AND (
            COALESCE(up.modules_configured, false) = false
            OR EXISTS (
              SELECT 1
              FROM public.user_module_access uma
              WHERE uma.user_id = p_user_id
                AND uma.module_id = 'workspace'
            )
          )
      )
    );
$$;

GRANT EXECUTE ON FUNCTION public.has_workspace_access(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- Plans (daily / weekly / monthly / yearly)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period TEXT NOT NULL CHECK (period IN ('day', 'week', 'month', 'year')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  plan_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'posted'
    CHECK (status IN ('posted', 'active', 'done', 'archived')),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_plans_period_date
  ON public.workspace_plans (period, plan_date DESC);

ALTER TABLE public.workspace_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workspace_plans_select" ON public.workspace_plans;
CREATE POLICY "workspace_plans_select"
  ON public.workspace_plans FOR SELECT
  TO authenticated
  USING (public.has_workspace_access());

DROP POLICY IF EXISTS "workspace_plans_insert" ON public.workspace_plans;
CREATE POLICY "workspace_plans_insert"
  ON public.workspace_plans FOR INSERT
  TO authenticated
  WITH CHECK (public.has_workspace_access() AND created_by = auth.uid());

DROP POLICY IF EXISTS "workspace_plans_update" ON public.workspace_plans;
CREATE POLICY "workspace_plans_update"
  ON public.workspace_plans FOR UPDATE
  TO authenticated
  USING (public.has_workspace_access())
  WITH CHECK (public.has_workspace_access());

DROP POLICY IF EXISTS "workspace_plans_delete" ON public.workspace_plans;
CREATE POLICY "workspace_plans_delete"
  ON public.workspace_plans FOR DELETE
  TO authenticated
  USING (created_by = auth.uid() OR public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Tasks (assignable to workspace members by user id / email)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID REFERENCES public.workspace_plans(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  assignee_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo', 'doing', 'done')),
  due_date DATE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_tasks_assignee
  ON public.workspace_tasks (assignee_id, status);

CREATE INDEX IF NOT EXISTS idx_workspace_tasks_plan
  ON public.workspace_tasks (plan_id);

ALTER TABLE public.workspace_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workspace_tasks_select" ON public.workspace_tasks;
CREATE POLICY "workspace_tasks_select"
  ON public.workspace_tasks FOR SELECT
  TO authenticated
  USING (public.has_workspace_access());

DROP POLICY IF EXISTS "workspace_tasks_insert" ON public.workspace_tasks;
CREATE POLICY "workspace_tasks_insert"
  ON public.workspace_tasks FOR INSERT
  TO authenticated
  WITH CHECK (public.has_workspace_access() AND created_by = auth.uid());

DROP POLICY IF EXISTS "workspace_tasks_update" ON public.workspace_tasks;
CREATE POLICY "workspace_tasks_update"
  ON public.workspace_tasks FOR UPDATE
  TO authenticated
  USING (public.has_workspace_access())
  WITH CHECK (public.has_workspace_access());

DROP POLICY IF EXISTS "workspace_tasks_delete" ON public.workspace_tasks;
CREATE POLICY "workspace_tasks_delete"
  ON public.workspace_tasks FOR DELETE
  TO authenticated
  USING (created_by = auth.uid() OR public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Shared documents (metadata; files live in Storage)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  uploaded_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_documents_created
  ON public.workspace_documents (created_at DESC);

ALTER TABLE public.workspace_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workspace_documents_select" ON public.workspace_documents;
CREATE POLICY "workspace_documents_select"
  ON public.workspace_documents FOR SELECT
  TO authenticated
  USING (public.has_workspace_access());

DROP POLICY IF EXISTS "workspace_documents_insert" ON public.workspace_documents;
CREATE POLICY "workspace_documents_insert"
  ON public.workspace_documents FOR INSERT
  TO authenticated
  WITH CHECK (public.has_workspace_access() AND uploaded_by = auth.uid());

DROP POLICY IF EXISTS "workspace_documents_delete" ON public.workspace_documents;
CREATE POLICY "workspace_documents_delete"
  ON public.workspace_documents FOR DELETE
  TO authenticated
  USING (uploaded_by = auth.uid() OR public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Simple board posts (lightweight team communication)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  body TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_updates_created
  ON public.workspace_updates (created_at DESC);

ALTER TABLE public.workspace_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workspace_updates_select" ON public.workspace_updates;
CREATE POLICY "workspace_updates_select"
  ON public.workspace_updates FOR SELECT
  TO authenticated
  USING (public.has_workspace_access());

DROP POLICY IF EXISTS "workspace_updates_insert" ON public.workspace_updates;
CREATE POLICY "workspace_updates_insert"
  ON public.workspace_updates FOR INSERT
  TO authenticated
  WITH CHECK (public.has_workspace_access() AND created_by = auth.uid());

DROP POLICY IF EXISTS "workspace_updates_delete" ON public.workspace_updates;
CREATE POLICY "workspace_updates_delete"
  ON public.workspace_updates FOR DELETE
  TO authenticated
  USING (created_by = auth.uid() OR public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Storage bucket for workspace documents
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('workspace-docs', 'workspace-docs', false, 20971520)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS "workspace_docs_select" ON storage.objects;
CREATE POLICY "workspace_docs_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'workspace-docs' AND public.has_workspace_access());

DROP POLICY IF EXISTS "workspace_docs_insert" ON storage.objects;
CREATE POLICY "workspace_docs_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'workspace-docs' AND public.has_workspace_access());

DROP POLICY IF EXISTS "workspace_docs_delete" ON storage.objects;
CREATE POLICY "workspace_docs_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'workspace-docs'
    AND (owner = auth.uid() OR public.is_platform_admin())
  );
