import { pool } from '../config/db.js';

/**
 * Comprueba el acceso del usuario al proyecto.
 * No devuelve información de proyectos ajenos.
 */
export const getProjectAccess = async (projectId, userId) => {
  const result = await pool.query(
    `SELECT p.id, p.propietario_id,
            (p.propietario_id = $2) AS es_propietario
     FROM proyectos p
     WHERE p.id = $1
       AND (
         p.propietario_id = $2
         OR EXISTS (
           SELECT 1
           FROM miembros_proyecto mp
           WHERE mp.proyecto_id = p.id
             AND mp.usuario_id = $2
         )
       )`,
    [projectId, userId]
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
 * Incorpora una cuenta registrada al proyecto.
 * El INSERT comprueba nuevamente la propiedad.
 */
export const addProjectMember = async (
  projectId,
  ownerId,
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

  if (user.id === ownerId) {
    return { status: 'OWNER' };
  }

  const result = await pool.query(
    `INSERT INTO miembros_proyecto (proyecto_id, usuario_id)
     SELECT p.id, $3
     FROM proyectos p
     WHERE p.id = $1
       AND p.propietario_id = $2
     ON CONFLICT (proyecto_id, usuario_id) DO NOTHING
     RETURNING proyecto_id, usuario_id`,
    [projectId, ownerId, user.id]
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
 * Retira a un colaborador y desasigna sus tareas.
 *
 * Ambas operaciones se realizan en una transacción para evitar cambios parciales en la base de datos.
 *
 * Solo el propietario puede ejecutar esta operación.
 */
export const removeProjectMember = async (
  projectId,
  ownerId,
  memberId
) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Comprueba la propiedad y bloquea el proyecto
    // mientras se realiza la operación.
    const projectResult = await client.query(
      `SELECT id, propietario_id
       FROM proyectos
       WHERE id = $1
         AND propietario_id = $2
       FOR UPDATE`,
      [projectId, ownerId]
    );

    if (projectResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    // Nunca se permite retirar al propietario.
    if (memberId === ownerId) {
      await client.query('ROLLBACK');
      return null;
    }

    // Comprueba que el colaborador pertenece al proyecto.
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
      return null;
    }

    // Retira la asignación de las tareas del colaborador.
    const tasksResult = await client.query(
      `UPDATE tareas
       SET asignado_id = NULL
       WHERE proyecto_id = $1
         AND asignado_id = $2
       RETURNING id`,
      [projectId, memberId]
    );

    // Elimina la membresía.
    const result = await client.query(
      `DELETE FROM miembros_proyecto
       WHERE proyecto_id = $1
         AND usuario_id = $2
       RETURNING usuario_id`,
      [projectId, memberId]
    );

    await client.query('COMMIT');

    return {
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