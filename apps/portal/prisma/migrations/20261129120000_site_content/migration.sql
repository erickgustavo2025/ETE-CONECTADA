BEGIN;
-- EC-139: rascunho único do site e versões publicadas imutáveis.
CREATE TABLE public.site_content_versions (
  number integer PRIMARY KEY CHECK (number > 0),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND content->>'schemaVersion' = '1'),
  kind varchar(8) NOT NULL CHECK (kind IN ('PUBLISH','RESTORE')),
  restored_from integer REFERENCES public.site_content_versions(number) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CHECK ((kind = 'RESTORE') = (restored_from IS NOT NULL)),
  CHECK (restored_from IS NULL OR restored_from < number)
);
CREATE INDEX site_content_versions_created_by_idx ON public.site_content_versions(created_by_id);
CREATE TRIGGER site_content_versions_immutable BEFORE UPDATE OR DELETE ON public.site_content_versions
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER site_content_versions_no_truncate BEFORE TRUNCATE ON public.site_content_versions
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.site_content_versions ENABLE ALWAYS TRIGGER site_content_versions_immutable, ENABLE ALWAYS TRIGGER site_content_versions_no_truncate;

CREATE TABLE public.site_content_drafts (
  id smallint PRIMARY KEY CHECK (id = 1),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND content->>'schemaVersion' = '1'),
  revision integer NOT NULL CHECK (revision > 0),
  based_on_version integer REFERENCES public.site_content_versions(number) ON DELETE RESTRICT ON UPDATE NO ACTION,
  updated_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX site_content_drafts_updated_by_idx ON public.site_content_drafts(updated_by_id);
COMMIT;
