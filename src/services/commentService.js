import { pool } from '../config/db.js';

/**
 * Consulta los comentarios de una tarea.
 *
 * ADMIN: cualquier tarea.
 * USER: tareas de proyectos accesibles.
 */
export const getTaskComments = async (
  taskId,
  userId,
  userRole = 'USER'
) => {
  const result = await pool.query(
    `SELECT
       c.id,
       c.tarea_id,
       c.usuario_id,
       u.nombre AS autor,
       c.contenido,
       c.created_at
     FROM comentarios_tarea c
     INNER JOIN tareas t ON t.id = c.tarea_id
     INNER JOIN proyectos p ON p.id = t.proyecto_id
     INNER JOIN usuarios u ON u.id = c.usuario_id
     WHERE t.id = $1
       AND (
         $3 = 'ADMIN'
         OR p.propietario_id = $2
         OR EXISTS (
           SELECT 1
           FROM miembros_proyecto mp
           WHERE mp.proyecto_id = p.id
             AND mp.usuario_id = $2
         )
       )
     ORDER BY c.created_at ASC, c.id ASC`,
    [taskId, userId, userRole]
  );

  return result.rows;
};

/**
 * Publica un comentario.
 *
 * ADMIN puede comentar cualquier tarea.
 * USER debe tener acceso al proyecto.
 */
export const createTaskComment = async (
  taskId,
  userId,
  userRole,
  contenido
) => {
  const result = await pool.query(
    `WITH nuevo_comentario AS (
       INSERT INTO comentarios_tarea (
         tarea_id,
         usuario_id,
         contenido
       )
       SELECT t.id, $2, $4
       FROM tareas t
       INNER JOIN proyectos p
         ON p.id = t.proyecto_id
       WHERE t.id = $1
         AND (
           $3 = 'ADMIN'
           OR p.propietario_id = $2
           OR EXISTS (
             SELECT 1
             FROM miembros_proyecto mp
             WHERE mp.proyecto_id = p.id
               AND mp.usuario_id = $2
           )
         )
       RETURNING *
     )
     SELECT
       c.id,
       c.tarea_id,
       c.usuario_id,
       u.nombre AS autor,
       c.contenido,
       c.created_at
     FROM nuevo_comentario c
     INNER JOIN usuarios u
       ON u.id = c.usuario_id`,
    [taskId, userId, userRole, contenido]
  );

  return result.rows[0] ?? null;
};

/**
 * Elimina un comentario.
 *
 * ADMIN puede moderar cualquier comentario.
 * USER solo puede eliminar comentarios propios
 * en proyectos a los que conserva acceso.
 */
export const deleteTaskComment = async (
  taskId,
  commentId,
  userId,
  userRole = 'USER'
) => {
  const result = await pool.query(
    `DELETE FROM comentarios_tarea c
     USING tareas t, proyectos p
     WHERE c.id = $2
       AND c.tarea_id = $1
       AND t.id = c.tarea_id
       AND p.id = t.proyecto_id
       AND (
         $4 = 'ADMIN'
         OR (
           c.usuario_id = $3
           AND (
             p.propietario_id = $3
             OR EXISTS (
               SELECT 1
               FROM miembros_proyecto mp
               WHERE mp.proyecto_id = p.id
                 AND mp.usuario_id = $3
             )
           )
         )
       )
     RETURNING
       c.id,
       c.tarea_id,
       c.usuario_id`,
    [taskId, commentId, userId, userRole]
  );

  return result.rows[0] ?? null;
};