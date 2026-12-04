import { pool } from '../config/db.js';

/**
 * Consulta los usuarios registrados.
 * Nunca devuelve contraseñas ni sus hashes.
 */
export const getAllUsers = async () => {
  const result = await pool.query(`
    SELECT
      id,
      nombre,
      email,
      rol,
      created_at
    FROM usuarios
    ORDER BY created_at DESC, id DESC
  `);

  return result.rows;
};

/**
 * Modifica el rol global de un usuario.
 *
 * Reglas:
 * - No permite modificar el propio rol.
 * - Nunca permite dejar el sistema sin administradores.
 * - Serializa los cambios de roles administrativos.
 */
export const updateUserRole = async (
  targetUserId,
  newRole,
  adminId
) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Serializa las solicitudes de cambio de rol
    // que utilizan este servicio.
    await client.query('SELECT pg_advisory_xact_lock(82018, 1)');

    // Verifica que quien ejecuta la operación
    // todavía tenga privilegios administrativos.
    const adminResult = await client.query(
      `SELECT id
       FROM usuarios
       WHERE id = $1
         AND rol = 'ADMIN'`,
      [adminId]
    );

    if (adminResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return { status: 'NOT_ALLOWED' };
    }

    if (targetUserId === adminId) {
      await client.query('ROLLBACK');
      return { status: 'SELF_CHANGE' };
    }

    // Bloquea el usuario cuyo rol será modificado.
    const userResult = await client.query(
      `SELECT id, nombre, email, rol
       FROM usuarios
       WHERE id = $1
       FOR UPDATE`,
      [targetUserId]
    );

    if (userResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return { status: 'USER_NOT_FOUND' };
    }

    const user = userResult.rows[0];

    if (user.rol === newRole) {
      await client.query('ROLLBACK');
      return { status: 'SAME_ROLE' };
    }

    // Evita retirar los privilegios al último ADMIN.
    if (user.rol === 'ADMIN' && newRole === 'USER') {
      const countResult = await client.query(
        `SELECT COUNT(*)::integer AS total
         FROM usuarios
         WHERE rol = 'ADMIN'`
      );

      if (countResult.rows[0].total <= 1) {
        await client.query('ROLLBACK');
        return { status: 'LAST_ADMIN' };
      }
    }

    const result = await client.query(
      `UPDATE usuarios
       SET rol = $1
       WHERE id = $2
       RETURNING id, nombre, email, rol`,
      [newRole, targetUserId]
    );

    await client.query('COMMIT');

    return {
      status: 'UPDATED',
      user: result.rows[0],
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};