/**
 * Permite continuar únicamente a usuarios con el rol global ADMIN.
 * Debe ejecutarse después de authenticate.
 */
export const requireAdmin = (req, res, next) => {
  if (req.user?.rol !== 'ADMIN') {
    return res.status(403).json({
      success: false,
      message: 'No tienes permisos de administrador.',
    });
  }

  next();
};