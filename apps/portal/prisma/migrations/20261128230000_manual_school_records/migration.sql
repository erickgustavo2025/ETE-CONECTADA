BEGIN;
CREATE TABLE public.manual_school_records (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  enrollment_id uuid REFERENCES public.enrollments(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  mode "EducationMode" NOT NULL,
  course_label varchar(3) NOT NULL CHECK (course_label IN ('ADM','DS','ENF')),
  class_name varchar(100) NOT NULL CHECK (length(btrim(class_name)) > 0),
  stage smallint NOT NULL CHECK (stage BETWEEN 1 AND 3 OR (stage = 4 AND course_label = 'ENF')),
  period_label varchar(6) NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CHECK ((mode='INTEGRADO' AND course_label <> 'ENF' AND period_label ~ '^20[0-9]{2}$')
      OR (mode='SUBSEQUENTE' AND period_label ~ '^20[0-9]{2}[.][12]$'))
);
CREATE INDEX manual_school_records_class_idx ON public.manual_school_records(mode,class_name,period_label,course_label);
CREATE TRIGGER manual_school_records_immutable BEFORE UPDATE OR DELETE ON public.manual_school_records
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER manual_school_records_no_truncate BEFORE TRUNCATE ON public.manual_school_records
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.manual_school_records ENABLE ALWAYS TRIGGER manual_school_records_immutable, ENABLE ALWAYS TRIGGER manual_school_records_no_truncate;
COMMIT;
