import { transferProjectOwnership } from '../services/adminProjectService.js';

const isValidId = (value) => typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));

/**
 * PATCH /api/admin/proyectos/:id/propietario
 *
 * Transfiere un proyecto a otro usuario registrado.
 * Solo disponible para administradores globales.
 */
export const changeProjectOwner = async (req, res) => {
  try {
    const rawProjectId = req.params.id;
    const { nuevo_propietario_id } = req.body ?? {};

    if (!isValidId(rawProjectId)) {
      return res.status(400).json({
        success: false,
        message: 'ID de proyecto inválido.',
      });
    }

    if (typeof nuevo_propietario_id !== 'number' || !Number.isSafeInteger(nuevo_propietario_id) || nuevo_propietario_id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID del nuevo propietario inválido.',
      });
    }

    const result = await transferProjectOwnership(Number(rawProjectId), nuevo_propietario_id);

    if (result.status === 'PROJECT_NOT_FOUND') {
      return res.status(404).json({
        success: false,
        message: 'Proyecto no encontrado.',
      });
    }

    if (result.status === 'USER_NOT_FOUND') {
      return res.status(404).json({
        success: false,
        message: 'El nuevo propietario no existe.',
      });
    }

    if (result.status === 'ALREADY_OWNER') {
      return res.status(409).json({
        success: false,
        message: 'El usuario ya es propietario del proyecto.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Propietario actualizado correctamente.',
      data: {
        proyecto: result.project,
        propietario_anterior_id: result.previous_owner_id,
        nuevo_propietario: result.new_owner,
      },
    });
  } catch (error) {
    console.error(
      'Error al transferir propietario del proyecto:',
      error
    );

    return res.status(500).json({
      success: false,
      message: 'No se pudo transferir el proyecto.',
    });
  }
};