import { Router } from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireAdmin } from '../middlewares/roleMiddleware.js';
import { changeProjectOwner } from '../controllers/adminProjectController.js';

const router = Router();

// Todas las rutas administrativas requieren JWT y privilegios de administrador.
router.use(authenticate);
router.use(requireAdmin);

// Transfiere la propiedad de un proyecto.
router.patch('/proyectos/:id/propietario', changeProjectOwner);

export default router;