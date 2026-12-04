import { pool } from '../config/db.js';

/**
 * Transfiere la propiedad de un proyecto.
 *
 * La operación:
 * - Comprueba que el proyecto existe.
 * - Comprueba que el nuevo propietario existe.
 * - Registra al nuevo propietario como miembro.
 * - Actualiza propietario_id.
 * - Conserva al anterior propietario como miembro.
 *
 * Debe invocarse exclusivamente desde una ruta ADMIN.
 */
export const transferProjectOwnership = async (
  projectId,
  newOwnerId
) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Bloquea el proyecto durante la transferencia.
    const projectResult = await client.query(
      `SELECT id, propietario_id
       FROM proyectos
       WHERE id = $1
       FOR UPDATE`,
      [projectId]
    );

    if (projectResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return { status: 'PROJECT_NOT_FOUND' };
    }

    const project = projectResult.rows[0];

    if (project.propietario_id === newOwnerId) {
      await client.query('ROLLBACK');
      return { status: 'ALREADY_OWNER' };
    }

    // Verifica que la cuenta de destino existe.
    const userResult = await client.query(
      `SELECT id, nombre, email
       FROM usuarios
       WHERE id = $1`,
      [newOwnerId]
    );

    if (userResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return { status: 'USER_NOT_FOUND' };
    }

    // Conserva la membresía del propietario anterior.
    await client.query(
      `INSERT INTO miembros_proyecto (
         proyecto_id,
         usuario_id
       )
       VALUES ($1, $2)
       ON CONFLICT (proyecto_id, usuario_id)
       DO NOTHING`,
      [projectId, project.propietario_id]
    );

    // Garantiza que el nuevo propietario también
    // pertenece al proyecto.
    await client.query(
      `INSERT INTO miembros_proyecto (
         proyecto_id,
         usuario_id
       )
       VALUES ($1, $2)
       ON CONFLICT (proyecto_id, usuario_id)
       DO NOTHING`,
      [projectId, newOwnerId]
    );

    // Transfiere la propiedad.
    const result = await client.query(
      `UPDATE proyectos
       SET propietario_id = $1
       WHERE id = $2
       RETURNING id, nombre, propietario_id`,
      [newOwnerId, projectId]
    );

    await client.query('COMMIT');

    return {
      status: 'SUCCESS',
      project: result.rows[0],
      previous_owner_id: project.propietario_id,
      new_owner: userResult.rows[0],
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};