BEGIN;
-- EC-142: biblioteca de imagens e vídeos do site. Tudo é acrescentado: arquivos,
-- itens e versões não são alterados nem apagados. Remover e restaurar criam
-- uma nova versão do item.

-- Arquivos de imagem, guardados uma vez por conteúdo (sha256).
CREATE TABLE public.media_files (
  sha256 char(64) PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  mime varchar(16) NOT NULL CHECK (mime::text IN ('image/jpeg'::text,'image/png'::text,'image/webp'::text)),
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 100 AND 2097152),
  width integer NOT NULL CHECK (width BETWEEN 1 AND 10000),
  height integer NOT NULL CHECK (height BETWEEN 1 AND 10000),
  created_at timestamptz(6) NOT NULL DEFAULT now()
);

-- Vídeos ficam em arquivo no volume da VPS (MEDIA_STORAGE_DIR/videos/<sha256>);
-- aqui fica o registro conferido no envio.
CREATE TABLE public.media_video_files (
  sha256 char(64) PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  mime varchar(16) NOT NULL CHECK (mime::text IN ('video/mp4'::text,'video/webm'::text)),
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1024 AND 209715200),
  created_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX media_video_files_created_by_idx ON public.media_video_files(created_by_id);

-- Identidade de cada item. request_key evita item duplicado num reenvio.
CREATE TABLE public.media_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(8) NOT NULL CHECK (kind::text IN ('IMAGE'::text,'VIDEO'::text)),
  request_key uuid NOT NULL UNIQUE,
  created_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX media_items_created_by_idx ON public.media_items(created_by_id);

-- Estado do item a cada mudança. O atual é o de maior número.
CREATE TABLE public.media_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media_items(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  number integer NOT NULL CHECK (number > 0),
  action varchar(8) NOT NULL CHECK (action::text IN ('CREATE'::text,'EDIT'::text,'REMOVE'::text,'RESTORE'::text)),
  restored_from integer,
  file_sha256 char(64) REFERENCES public.media_files(sha256) ON DELETE RESTRICT ON UPDATE NO ACTION,
  video_sha256 char(64) REFERENCES public.media_video_files(sha256) ON DELETE RESTRICT ON UPDATE NO ACTION,
  poster_sha256 char(64) REFERENCES public.media_files(sha256) ON DELETE RESTRICT ON UPDATE NO ACTION,
  title varchar(100) NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 100),
  alt_text varchar(250) NOT NULL CHECK (char_length(btrim(alt_text)) BETWEEN 5 AND 250),
  caption varchar(300) CHECK (caption IS NULL OR char_length(btrim(caption)) BETWEEN 1 AND 300),
  credit varchar(120) CHECK (credit IS NULL OR char_length(btrim(credit)) BETWEEN 1 AND 120),
  public boolean NOT NULL,
  removed boolean NOT NULL,
  created_by_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  UNIQUE (media_id, number),
  CHECK ((file_sha256 IS NULL) <> (video_sha256 IS NULL)),
  CHECK (poster_sha256 IS NULL OR video_sha256 IS NOT NULL),
  CHECK ((action::text = 'RESTORE'::text) = (restored_from IS NOT NULL)),
  CHECK (restored_from IS NULL OR (restored_from > 0 AND restored_from < number)),
  CHECK ((action::text = 'CREATE'::text) = (number = 1)),
  CHECK ((action::text = 'REMOVE'::text) = removed)
);
CREATE INDEX media_versions_file_idx ON public.media_versions(file_sha256);
CREATE INDEX media_versions_video_idx ON public.media_versions(video_sha256);
CREATE INDEX media_versions_poster_idx ON public.media_versions(poster_sha256);
CREATE INDEX media_versions_created_by_idx ON public.media_versions(created_by_id);

CREATE TRIGGER media_files_immutable BEFORE UPDATE OR DELETE ON public.media_files
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER media_files_no_truncate BEFORE TRUNCATE ON public.media_files
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.media_files ENABLE ALWAYS TRIGGER media_files_immutable, ENABLE ALWAYS TRIGGER media_files_no_truncate;

CREATE TRIGGER media_video_files_immutable BEFORE UPDATE OR DELETE ON public.media_video_files
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER media_video_files_no_truncate BEFORE TRUNCATE ON public.media_video_files
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.media_video_files ENABLE ALWAYS TRIGGER media_video_files_immutable, ENABLE ALWAYS TRIGGER media_video_files_no_truncate;

CREATE TRIGGER media_items_immutable BEFORE UPDATE OR DELETE ON public.media_items
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER media_items_no_truncate BEFORE TRUNCATE ON public.media_items
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.media_items ENABLE ALWAYS TRIGGER media_items_immutable, ENABLE ALWAYS TRIGGER media_items_no_truncate;

CREATE TRIGGER media_versions_immutable BEFORE UPDATE OR DELETE ON public.media_versions
  FOR EACH ROW EXECUTE FUNCTION public.reject_audit_history_write();
CREATE TRIGGER media_versions_no_truncate BEFORE TRUNCATE ON public.media_versions
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_history_write();
ALTER TABLE public.media_versions ENABLE ALWAYS TRIGGER media_versions_immutable, ENABLE ALWAYS TRIGGER media_versions_no_truncate;
COMMIT;
