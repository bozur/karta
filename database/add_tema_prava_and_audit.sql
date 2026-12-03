-- Role & per-theme permission system + approval audit columns
-- Created: 2026-11-30

CREATE TABLE IF NOT EXISTS korisnik_tema_prava (
    korisnik_id INTEGER NOT NULL,
    tema_id INTEGER NOT NULL,
    nivo VARCHAR(20) NOT NULL CHECK (nivo IN ('direktan_unos', 'urednik')),
    PRIMARY KEY (korisnik_id, tema_id)
);

CREATE INDEX IF NOT EXISTS idx_ktp_korisnik ON korisnik_tema_prava (korisnik_id);
CREATE INDEX IF NOT EXISTS idx_ktp_tema ON korisnik_tema_prava (tema_id);

-- Approval audit trail on dogadjaji and zapisi (table_1..table_N already have odobrio & odobrio_vrijeme)
ALTER TABLE dogadjaji ADD COLUMN IF NOT EXISTS odobrio INTEGER;
ALTER TABLE dogadjaji ADD COLUMN IF NOT EXISTS odobrio_vrijeme TIMESTAMP WITH TIME ZONE;

ALTER TABLE zapisi ADD COLUMN IF NOT EXISTS odobrio INTEGER;
ALTER TABLE zapisi ADD COLUMN IF NOT EXISTS odobrio_vrijeme TIMESTAMP WITH TIME ZONE;
