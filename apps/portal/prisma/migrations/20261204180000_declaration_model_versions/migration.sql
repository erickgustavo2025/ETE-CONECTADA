BEGIN;
CREATE TABLE public.declaration_model_versions (
  mode "EducationMode" NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  layout jsonb NOT NULL CHECK (jsonb_typeof(layout) = 'object'),
  secretary_png bytea CHECK (octet_length(secretary_png) BETWEEN 1 AND 350000),
  director_png bytea CHECK (octet_length(director_png) BETWEEN 1 AND 350000),
  created_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY (mode, version)
);
CREATE INDEX declaration_model_versions_created_by_idx ON public.declaration_model_versions(created_by_id);
CREATE TRIGGER declaration_model_versions_immutable BEFORE UPDATE OR DELETE ON public.declaration_model_versions
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER declaration_model_versions_no_truncate BEFORE TRUNCATE ON public.declaration_model_versions
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.declaration_model_versions ENABLE ALWAYS TRIGGER declaration_model_versions_immutable, ENABLE ALWAYS TRIGGER declaration_model_versions_no_truncate;
COMMIT;
