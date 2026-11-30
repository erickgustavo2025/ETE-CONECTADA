BEGIN;
-- EC-151: manutenção do portal para os alunos. Igual à do site (EC-154):
-- cada mudança é um evento imutável com autoria; o estado é o último.
CREATE TABLE public.portal_maintenance_events (
  revision integer PRIMARY KEY CHECK (revision > 0),
  enabled boolean NOT NULL,
  message varchar(400) NOT NULL,
  created_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CHECK ((enabled AND char_length(btrim(message)) >= 3) OR (NOT enabled AND message = ''))
);
CREATE INDEX portal_maintenance_events_created_by_idx ON public.portal_maintenance_events(created_by_id);
CREATE TRIGGER portal_maintenance_events_immutable BEFORE UPDATE OR DELETE ON public.portal_maintenance_events
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER portal_maintenance_events_no_truncate BEFORE TRUNCATE ON public.portal_maintenance_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.portal_maintenance_events
  ENABLE ALWAYS TRIGGER portal_maintenance_events_immutable,
  ENABLE ALWAYS TRIGGER portal_maintenance_events_no_truncate;
COMMIT;
