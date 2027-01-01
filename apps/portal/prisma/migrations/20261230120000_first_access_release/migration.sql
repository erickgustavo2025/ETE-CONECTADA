BEGIN;
-- A secretaria libera ou suspende o primeiro acesso do aluno importado. A
-- decisão entra no mesmo histórico dos bloqueios, com autoria e motivo.
ALTER TABLE public.student_access_changes
  DROP CONSTRAINT student_access_changes_kind_check,
  ADD CONSTRAINT student_access_changes_kind_check
    CHECK (kind::text = ANY (ARRAY['LOGIN'::text, 'ISSUANCE'::text, 'REGISTRATION'::text]));
COMMIT;
