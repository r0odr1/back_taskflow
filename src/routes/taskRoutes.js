import { Router } from 'express';

import { authenticate } from '../middlewares/authMiddleware.js';
import { storeTask, listTasks, showTask, editTask, removeTask, changeTaskStatus } from '../controllers/taskController.js';

import { listTaskComments, storeTaskComment, removeTaskComment } from '../controllers/commentController.js';

const router = Router();

// Protege todos los endpoints de tareas.
router.use(authenticate);

// Actualiza exclusivamente el estado de una tarea.
router.patch('/:id/estado', changeTaskStatus);

// Comentarios de tareas accesibles.
router.get('/:id/comentarios', listTaskComments);

// Publica un comentario en una tarea.
router.post('/:id/comentarios', storeTaskComment);

// Elimina un comentario escrito por el usuario.
router.delete('/:id/comentarios/:comentarioId', removeTaskComment);

// Registra una tarea.
router.post('/', storeTask);

// Lista las tareas de los proyectos accesibles.
router.get('/', listTasks);

// Consulta una tarea específica.
router.get('/:id', showTask);

// Actualiza los datos de una tarea.
router.put('/:id', editTask);

// Elimina una tarea de un proyecto propio.
router.delete('/:id', removeTask);

export default router;