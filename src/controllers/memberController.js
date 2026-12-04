import {
  getProjectAccess,
  getProjectMembers,
  addProjectMember,
  removeProjectMember,
} from '../services/memberService.js';

const isValidId = (id) => typeof id === 'string' &&  /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));

const respondError = (res, status, message) =>
  res.status(status).json({
    success: false,
    message,
  });

/**
 * GET /api/proyectos/:id/miembros
 * Lista los integrantes de un proyecto accesible.
 */
export const listMembers = async (req, res) => {
  try {
    const projectId = Number(req.params.id);

    if (!isValidId(req.params.id)) {
      return respondError(res, 400, 'ID de proyecto inválido.');
    }

    const access = await getProjectAccess(
      projectId,
      req.user.id,
      req.user.rol
    );

    if (!access) {
      return respondError(res, 404, 'Proyecto no encontrado.');
    }

    const members = await getProjectMembers(projectId);

    return res.status(200).json({
      success: true,
      message: 'Colaboradores obtenidos correctamente.',
      data: members,
    });
  } catch (error) {
    console.error('Error al consultar colaboradores:', error);

    return respondError(
      res,
      500,
      'No se pudieron consultar los colaboradores.'
    );
  }
};

/**
 * POST /api/proyectos/:id/miembros
 * Solo el propietario puede agregar colaboradores.
 */
export const storeMember = async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const { email } = req.body ?? {};

    if (!isValidId(req.params.id)) {
      return respondError(res, 400, 'ID de proyecto inválido.');
    }

    const access = await getProjectAccess(
      projectId,
      req.user.id,
      req.user.rol
    );

    if (!access) {
      return respondError(res, 404, 'Proyecto no encontrado.');
    }

    if (!access.es_propietario && req.user.rol !== 'ADMIN') {
      return respondError(
        res,
        403,
        'Solo el propietario puede agregar colaboradores.'
      );
    }

    if (typeof email !== 'string' || !email.trim() || email.trim().length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return respondError(res, 400, 'Correo electrónico inválido.');
    }

    const result = await addProjectMember(
      projectId,
      req.user.id,
      req.user.rol,
      email.trim().toLowerCase()
    );

    if (result.status === 'NOT_ALLOWED') {
      return respondError(
        res,
        403,
        'No tienes permiso para agregar colaboradores.'
      );
    }

    if (result.status === 'USER_NOT_FOUND') {
      return respondError(
        res,
        404,
        'No existe un usuario registrado con ese correo.'
      );
    }

    if (result.status === 'OWNER') {
      return respondError(
        res,
        409,
        'El propietario ya pertenece al proyecto.'
      );
    }

    if (result.status === 'NOT_INSERTED') {
      return respondError(
        res,
        409,
        'El usuario ya pertenece al proyecto o no se pudo agregar.'
      );
    }

    return res.status(201).json({
      success: true,
      message: 'Colaborador agregado correctamente.',
      data: result.member,
    });
  } catch (error) {
    console.error('Error al agregar colaborador:', error);

    return respondError(
      res,
      500,
      'No se pudo agregar el colaborador.'
    );
  }
};

/**
 * DELETE /api/proyectos/:id/miembros/:usuarioId
 * Solo el propietario puede retirar colaboradores.
 */
export const deleteMember = async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.usuarioId)) {
      return respondError(res, 400, 'Identificador inválido.');
    }

    const projectId = Number(req.params.id);
    const memberId = Number(req.params.usuarioId);

    const access = await getProjectAccess(
      projectId,
      req.user.id,
      req.user.rol
    );

    if (!access) {
      return respondError(res, 404, 'Proyecto no encontrado.');
    }

    if (!access.es_propietario && req.user.rol !== 'ADMIN') {
      return respondError(
        res,
        403,
        'No tienes permiso para retirar colaboradores.'
      );
    }

    if (memberId === access.propietario_id) {
      return respondError(
        res,
        403,
        'No se puede retirar al propietario del proyecto.'
      );
    }

    const removed = await removeProjectMember(
      projectId,
      req.user.id,
      req.user.rol,
      memberId
    );

    if (removed.status === 'NOT_ALLOWED') {
      return respondError(
        res,
        403,
        'No tienes permiso para retirar colaboradores.'
      );
    }

    if (removed.status === 'OWNER') {
      return respondError(
        res,
        403,
        'No se puede retirar al propietario del proyecto.'
      );
    }

    if (removed.status === 'MEMBER_NOT_FOUND') {
      return respondError(
        res,
        404,
        'El colaborador no pertenece al proyecto.'
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Colaborador retirado correctamente.',
      data: {
        usuario_id: removed.usuario_id,
        tareas_desasignadas: removed.tareas_desasignadas,
      },
    });
  } catch (error) {
    console.error('Error al retirar colaborador:', error);

    return respondError(
      res,
      500,
      'No se pudo retirar el colaborador.'
    );
  }
};