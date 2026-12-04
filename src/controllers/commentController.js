import { getTaskById } from '../services/taskService.js';

import {getTaskComments, createTaskComment, deleteTaskComment } from '../services/commentService.js';

// Valida identificadores positivos en formato decimal.
const isValidId = (value) => typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));

const respondError = (res, status, message) =>
  res.status(status).json({
    success: false,
    message,
  });

/**
 * GET /api/tareas/:id/comentarios
 * Lista los comentarios de una tarea accesible.
 */
export const listTaskComments = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return respondError(res, 400, 'ID de tarea inválido.');
    }

    const taskId = Number(req.params.id);

    const task = await getTaskById(taskId, req.user.id, req.user.rol);

    if (!task) {
      return respondError(res, 404, 'Tarea no encontrada.');
    }

    const comments = await getTaskComments(taskId, req.user.id, req.user.rol);

    return res.status(200).json({
      success: true,
      message: 'Comentarios obtenidos correctamente.',
      data: comments,
    });
  } catch (error) {
    console.error('Error al consultar comentarios:', error);

    return respondError(res, 500, 'No se pudieron consultar los comentarios.');
  }
};

/**
 * POST /api/tareas/:id/comentarios
 * Permite comentar a miembros del proyecto.
 */
export const storeTaskComment = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return respondError(res, 400, 'ID de tarea inválido.');
    }

    const { contenido } = req.body ?? {};

    if (typeof contenido !== 'string' || contenido.trim().length < 1 || contenido.trim().length > 2000) {
      return respondError(res, 400, 'El comentario debe tener entre 1 y 2000 caracteres.');
    }

    const comment = await createTaskComment(
      Number(req.params.id),
      req.user.id,
      req.user.rol,
      contenido.trim()
    );

    if (!comment) {
      return respondError(res, 404, 'Tarea no encontrada o sin acceso.');
    }

    return res.status(201).json({
      success: true,
      message: 'Comentario publicado correctamente.',
      data: comment,
    });
  } catch (error) {
    console.error('Error al publicar comentario:', error);

    return respondError(res, 500, 'No se pudo publicar el comentario.');
  }
};

/**
 * DELETE /api/tareas/:id/comentarios/:comentarioId
 * Cada usuario elimina únicamente sus comentarios.
 */
export const removeTaskComment = async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.comentarioId)) {
      return respondError(res, 400, 'Identificador inválido.');
    }

    const taskId = Number(req.params.id);
    const commentId = Number(req.params.comentarioId);

    const task = await getTaskById(taskId, req.user.id, req.user.rol);

    if (!task) {
      return respondError(res, 404, 'Tarea no encontrada.');
    }

    const removed = await deleteTaskComment(
      taskId,
      commentId,
      req.user.id,
      req.user.rol
    );

    if (!removed) {
      return respondError(res, 404, 'Comentario no encontrado o sin permiso para eliminarlo.');
    }

    return res.status(200).json({
      success: true,
      message: 'Comentario eliminado correctamente.',
      data: removed,
    });
  } catch (error) {
    console.error('Error al eliminar comentario:', error);

    return respondError(res, 500, 'No se pudo eliminar el comentario.');
  }
};