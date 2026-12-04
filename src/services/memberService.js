import { pool } from '../config/db.js';

/**
 * Consulta el acceso de un usuario a un proyecto.
 *
 * ADMIN: cualquier proyecto.
 * USER: proyectos propios o compartidos.
 *
 * es_propietario representa la propiedad real.
 */
export const getProjectAccess = async (
  projectId,
  userId,
  userRole = 'USER'
) => {
  const result = await pool.query(
    `SELECT
       p.id,
       p.propietario_id,
       (p.propietario_id = $2) AS es_propietario
     FROM proyectos p
     WHERE p.id = $1
       AND (
         $3 = 'ADMIN'
         OR p.propietario_id = $2
         OR EXISTS (
           SELECT 1
           FROM miembros_proyecto mp
           WHERE mp.proyecto_id = p.id
             AND mp.usuario_id = $2
         )
       )`,
    [projectId, userId, userRole]
  );

  return result.rows[0] ?? null;
};

/**
 * Consulta integrantes de un proyecto accesible.
 */
export const getProjectMembers = async (projectId) => {
  const result = await pool.query(
    `SELECT u.id, u.nombre, u.email,
            CASE
              WHEN u.id = p.propietario_id
              THEN 'PROPIETARIO'
              ELSE 'COLABORADOR'
            END AS rol_proyecto
     FROM miembros_proyecto mp
     JOIN usuarios u ON u.id = mp.usuario_id
     JOIN proyectos p ON p.id = mp.proyecto_id
     WHERE mp.proyecto_id = $1
     ORDER BY
       CASE WHEN u.id = p.propietario_id THEN 0 ELSE 1 END,
       u.nombre`,
    [projectId]
  );

  return result.rows;
};

/**
 * Agrega un colaborador a un proyecto.
 *
 * ADMIN: cualquier proyecto.
 * USER: únicamente proyectos propios.
 */
export const addProjectMember = async (
  projectId,
  userId,
  userRole,
  email
) => {
  const userResult = await pool.query(
    `SELECT id, nombre, email
     FROM usuarios
     WHERE LOWER(email) = $1`,
    [email]
  );

  const user = userResult.rows[0];

  if (!user) {
    return { status: 'USER_NOT_FOUND' };
  }

  const projectResult = await pool.query(
    `SELECT propietario_id
     FROM proyectos
     WHERE id = $1
       AND (
         propietario_id = $2
         OR $3 = 'ADMIN'
       )`,
    [projectId, userId, userRole]
  );

  if (projectResult.rowCount === 0) {
    return { status: 'NOT_ALLOWED' };
  }

  const ownerId = projectResult.rows[0].propietario_id;

  if (user.id === ownerId) {
    return { status: 'OWNER' };
  }

  const result = await pool.query(
    `INSERT INTO miembros_proyecto (
       proyecto_id,
       usuario_id
     )
     SELECT p.id, $4
     FROM proyectos p
     WHERE p.id = $1
       AND (
         p.propietario_id = $2
         OR $3 = 'ADMIN'
       )
     ON CONFLICT (proyecto_id, usuario_id)
     DO NOTHING
     RETURNING proyecto_id, usuario_id`,
    [projectId, userId, userRole, user.id]
  );

  if (result.rowCount === 0) {
    return { status: 'NOT_INSERTED' };
  }

  return {
    status: 'CREATED',
    member: {
      ...user,
      rol_proyecto: 'COLABORADOR',
    },
  };
};

/**
 * Retira un colaborador de un proyecto.
 *
 * ADMIN: cualquier proyecto.
 * USER: únicamente proyectos propios.
 *
 * Nunca permite retirar al propietario actual.
 * Las tareas asignadas al colaborador quedan sin responsable.
 */
export const removeProjectMember = async (
  projectId,
  userId,
  userRole,
  memberId
) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Bloquea el proyecto y verifica permisos.
    const projectResult = await client.query(
      `SELECT id, propietario_id
       FROM proyectos
       WHERE id = $1
         AND (
           propietario_id = $2
           OR $3 = 'ADMIN'
         )
       FOR UPDATE`,
      [projectId, userId, userRole]
    );

    if (projectResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return { status: 'NOT_ALLOWED' };
    }

    const ownerId = projectResult.rows[0].propietario_id;

    // El propietario no se retira mediante esta operación.
    if (memberId === ownerId) {
      await client.query('ROLLBACK');
      return { status: 'OWNER' };
    }

    // Comprueba que el usuario pertenece al proyecto.
    const memberResult = await client.query(
      `SELECT usuario_id
       FROM miembros_proyecto
       WHERE proyecto_id = $1
         AND usuario_id = $2
       FOR UPDATE`,
      [projectId, memberId]
    );

    if (memberResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return { status: 'MEMBER_NOT_FOUND' };
    }

    // Desasigna las tareas del colaborador.
    const tasksResult = await client.query(
      `UPDATE tareas
       SET asignado_id = NULL
       WHERE proyecto_id = $1
         AND asignado_id = $2
       RETURNING id`,
      [projectId, memberId]
    );

    // Elimina la relación con el proyecto.
    const result = await client.query(
      `DELETE FROM miembros_proyecto
       WHERE proyecto_id = $1
         AND usuario_id = $2
       RETURNING usuario_id`,
      [projectId, memberId]
    );

    await client.query('COMMIT');

    return {
      status: 'REMOVED',
      usuario_id: result.rows[0].usuario_id,
      tareas_desasignadas: tasksResult.rowCount,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};