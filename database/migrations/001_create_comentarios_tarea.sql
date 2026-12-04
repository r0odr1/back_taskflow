-- ============================================================
-- TASKFLOW - MIGRACIÓN 001
-- Comentarios asociados a tareas.
-- ============================================================

BEGIN;

CREATE TABLE comentarios_tarea (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    tarea_id INTEGER NOT NULL
        REFERENCES tareas(id) ON DELETE CASCADE,

    usuario_id INTEGER NOT NULL
        REFERENCES usuarios(id),

    contenido TEXT NOT NULL
        CHECK (char_length(btrim(contenido)) BETWEEN 1 AND 2000),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Optimiza la consulta del historial de una tarea.
CREATE INDEX idx_comentarios_tarea_tarea_fecha
    ON comentarios_tarea (tarea_id, created_at, id);

COMMIT