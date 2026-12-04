import { Router } from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireAdmin } from '../middlewares/roleMiddleware.js';
import { changeProjectOwner } from '../controllers/adminProjectController.js';
import { listAdminUsers, changeUserRole } from '../controllers/adminUserController.js';


const router = Router();

// Todas las rutas administrativas requieren JWT y privilegios de administrador.
router.use(authenticate);
router.use(requireAdmin);

// Gestión administrativa de proyectos.
router.patch('/proyectos/:id/propietario', changeProjectOwner);

// Gestión administrativa de usuarios.
router.get('/usuarios', listAdminUsers);

// Transfiere la propiedad de un proyecto.
router.patch('/usuarios/:id/rol', changeUserRole);

export default router;