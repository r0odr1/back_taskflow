import bcrypt from 'bcryptjs';
import { registerUser, loginUser } from '../services/authService.js';

import { pool } from '../config/db.js';

/**
 * Valida la solicitud y registra un nuevo usuario.
 *
 * @route POST /api/auth/register
 */
export const register = async (req, res) => {
  try {
    const { nombre, email, password } = req.body ?? {};

    // Verifica los campos obligatorios.
    if (typeof nombre !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Nombre, correo y contraseña son obligatorios.',
      });
    }

    const cleanName = nombre.trim();
    const cleanEmail = email.trim().toLowerCase();

    // Valida las longitudes permitidas.
    if (!cleanName || cleanName.length > 100 || !cleanEmail || cleanEmail.length > 150) {
      return res.status(400).json({
        success: false,
        message: 'El nombre o correo no tiene una longitud válida.',
      });
    }

    // Valida el formato básico del correo.
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'El correo electrónico no es válido.',
      });
    }

    // Valida la longitud de la contraseña.
    if (password.length < 8 || bcrypt.truncates(password)) {
      return res.status(400).json({
        success: false,
        message: 'La contraseña debe tener minimo 8 caracteres.',
      });
    }

    const user = await registerUser({
      nombre: cleanName,
      email: cleanEmail,
      password,
    });

    return res.status(201).json({
      success: true,
      message: 'Usuario registrado correctamente.',
      data: user,
    });

  } catch (error) {
    // PostgreSQL utiliza 23505 para valores duplicados.
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'El correo electrónico ya está registrado.',
      });
    }

    console.error('Error al registrar usuario:', error);

    return res.status(500).json({
      success: false,
      message: 'No se pudo registrar el usuario.',
    });
  }
};

/**
 * Autentica un usuario registrado.
 *
 * @route POST /api/auth/login
 */
export const login = async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Correo y contraseña son obligatorios.',
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || cleanEmail.length > 150 || !password || bcrypt.truncates(password)) {
      return res.status(400).json({
        success: false,
        message: 'Credenciales inválidas.',
      });
    }

    const result = await loginUser(cleanEmail, password);

    if (!result) {
      return res.status(401).json({
        success: false,
        message: 'Correo o contraseña incorrectos.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Inicio de sesión exitoso.',
      data: result,
    });
  } catch (error) {
    console.error('Error al iniciar sesión:', error);

    return res.status(500).json({
      success: false,
      message: 'No se pudo iniciar sesión.',
    });
  }
};

/**
 * Devuelve el perfil del usuario autenticado.
 *
 * @route GET /api/auth/me
 */
export const getProfile = (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Perfil obtenido correctamente.',
    data: req.user,
  });
};

/**
 * Actualiza el nombre del usuario autenticado.
 *
 * @route PUT /api/auth/me
 * @access Privado
 */
export const updateProfile = async (req, res) => {
  try {
    const { nombre } = req.body ?? {};

    if (typeof nombre !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'El nombre es obligatorio.',
      });
    }

    const cleanName = nombre.trim();

    if (!cleanName || cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'El nombre debe tener entre 1 y 100 caracteres.',
      });
    }

    const result = await pool.query(
      `UPDATE usuarios
       SET nombre = $1
       WHERE id = $2
       RETURNING id, nombre, email, rol`,
      [cleanName, req.user.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Perfil actualizado correctamente.',
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Error al actualizar perfil:', error);

    return res.status(500).json({
      success: false,
      message: 'No se pudo actualizar el perfil.',
    });
  }
};