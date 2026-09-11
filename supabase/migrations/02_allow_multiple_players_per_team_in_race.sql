-- Migración para permitir múltiples pilotos de la misma escudería en una carrera
-- (por ejemplo, 2 pilotos por equipo en carreras de 8 coches)

ALTER TABLE race_participants DROP CONSTRAINT IF EXISTS race_participants_race_id_team_id_key;
