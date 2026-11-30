BEGIN;
-- Imagem de cada turma. Cada troca ou remoção é uma nova versão imutável; a
-- imagem atual é a versão mais recente da turma (scope_id).
CREATE TABLE public.class_image_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_id uuid NOT NULL,
  mode "EducationMode" NOT NULL,
  course_label varchar(10) NOT NULL,
  class_name varchar(100) NOT NULL,
  period_label varchar(10) NOT NULL,
  mime varchar(16) CHECK (mime::text IN ('image/jpeg'::text,'image/png'::text,'image/webp'::text)),
  bytes bytea,
  sha256 char(64),
  created_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CHECK ((bytes IS NULL) = (mime IS NULL) AND (bytes IS NULL) = (sha256 IS NULL)),
  CHECK (bytes IS NULL OR octet_length(bytes) BETWEEN 100 AND 2097152)
);
CREATE INDEX class_image_versions_scope_idx ON public.class_image_versions(scope_id, created_at DESC);
CREATE INDEX class_image_versions_created_by_idx ON public.class_image_versions(created_by_id);
CREATE TRIGGER class_image_versions_immutable BEFORE UPDATE OR DELETE ON public.class_image_versions
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER class_image_versions_no_truncate BEFORE TRUNCATE ON public.class_image_versions
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.class_image_versions ENABLE ALWAYS TRIGGER class_image_versions_immutable, ENABLE ALWAYS TRIGGER class_image_versions_no_truncate;
COMMIT;
