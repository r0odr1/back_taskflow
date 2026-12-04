import { getAllUsers, updateUserRole } from '../services/adminUserService.js';

const isValidId = (value) => typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));

/**
 * GET /api/admin/usuarios
 *
 * Consulta todos los usuarios registrados.
 * Solo ADMIN.
 */
export const listAdminUsers = async (req, res) => {
  try {
    const users = await getAllUsers();

    return res.status(200).json({
      success: true,
      message: 'Usuarios obtenidos correctamente.',
      data: users,
    });
  } catch (error) {
    console.error(
      'Error al consultar usuarios:',
      error
    );

    return res.status(500).json({
      success: false,
      message: 'No se pudieron consultar los usuarios.',
    });
  }
};

/**
 * PATCH /api/admin/usuarios/:id/rol
 *
 * Modifica el rol global de un usuario.
 * Solo ADMIN.
 */
export const changeUserRole = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'ID de usuario inválido.',
      });
    }

    const body = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || !['ADMIN', 'USER'].includes(body.rol)) {
      return res.status(400).json({
        success: false,
        message: 'Debes enviar un rol válido.',
      });
    }

    const result = await updateUserRole(
      Number(req.params.id),
      body.rol,
      req.user.id
    );

    switch (result.status) {
      case 'NOT_ALLOWED':
        return res.status(403).json({
          success: false,
          message: 'No tienes permisos de administrador.',
        });

      case 'SELF_CHANGE':
        return res.status(403).json({
          success: false,
          message: 'No puedes modificar tu propio rol.',
        });

      case 'USER_NOT_FOUND':
        return res.status(404).json({
          success: false,
          message: 'Usuario no encontrado.',
        });

      case 'SAME_ROLE':
        return res.status(409).json({
          success: false,
          message: 'El usuario ya tiene ese rol.',
        });

      case 'LAST_ADMIN':
        return res.status(409).json({
          success: false,
          message: 'No se puede retirar al último administrador.',
        });

      case 'UPDATED':
        return res.status(200).json({
          success: true,
          message: 'Rol actualizado correctamente.',
          data: result.user,
        });

      default:
        return res.status(500).json({
          success: false,
          message: 'No se pudo actualizar el rol.',
        });
    }
  } catch (error) {
    console.error('Error al modificar rol:', error);

    return res.status(500).json({
      success: false,
      message: 'No se pudo actualizar el rol.',
    });
  }
};