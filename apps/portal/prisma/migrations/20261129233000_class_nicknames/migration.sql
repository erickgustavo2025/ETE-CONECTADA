BEGIN;
-- Nome próprio da turma (ex.: "Monarcas" para a 3A DS). O código continua o
-- da planilha; cada mudança de nome é uma versão imutável com autoria.
CREATE TABLE public.class_nickname_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_id uuid NOT NULL,
  mode "EducationMode" NOT NULL,
  course_label varchar(10) NOT NULL,
  class_name varchar(100) NOT NULL,
  period_label varchar(10) NOT NULL,
  nickname varchar(60) CHECK (nickname IS NULL OR char_length(btrim(nickname)) BETWEEN 2 AND 60),
  created_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX class_nickname_versions_scope_idx ON public.class_nickname_versions(scope_id, created_at DESC);
CREATE INDEX class_nickname_versions_created_by_idx ON public.class_nickname_versions(created_by_id);
CREATE TRIGGER class_nickname_versions_immutable BEFORE UPDATE OR DELETE ON public.class_nickname_versions
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER class_nickname_versions_no_truncate BEFORE TRUNCATE ON public.class_nickname_versions
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.class_nickname_versions ENABLE ALWAYS TRIGGER class_nickname_versions_immutable, ENABLE ALWAYS TRIGGER class_nickname_versions_no_truncate;
COMMIT;
