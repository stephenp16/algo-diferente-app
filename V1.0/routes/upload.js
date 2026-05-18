const express = require('express');
const router = express.Router();
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { authenticate } = require('../middleware/auth');
const upload = require('../middleware/upload');
const storage = require('../services/storage');

// Construye un object key unico preservando la extension del archivo original
function buildKey(originalName) {
  const ext = path.extname(originalName || '').toLowerCase().slice(0, 8);
  return `${uuidv4()}${ext}`;
}

function absoluteUrl(req, relativeUrl) {
  // En S3 mode preferimos URL relativa porque el servidor redirige a signed URL,
  // pero algunos clientes esperan absoluto. Mantenemos compat con la API previa.
  if (/^https?:\/\//i.test(relativeUrl)) return relativeUrl;
  return `${req.protocol}://${req.get('host')}${relativeUrl}`;
}

// All routes require authentication
router.use(authenticate);

// POST /image - Upload single image
router.post('/image', (req, res) => {
  upload.single('image')(req, res, async (err) => {
    try {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'El archivo excede el tamano maximo permitido' });
        }
        return res.status(400).json({ error: err.message || 'Error al subir imagen' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No se proporciono ninguna imagen' });
      }

      const allowedImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
      if (!allowedImageTypes.includes(req.file.mimetype)) {
        return res.status(400).json({ error: 'Solo se permiten archivos de imagen (JPEG, PNG, GIF, WebP)' });
      }

      const key = buildKey(req.file.originalname);
      const { url } = await storage.putBuffer(key, req.file.buffer, req.file.mimetype);

      res.status(201).json({
        message: 'Imagen subida exitosamente',
        data: {
          filename: key,
          originalName: req.file.originalname,
          path: url,
          url: absoluteUrl(req, url),
          size: req.file.size,
          mimetype: req.file.mimetype
        }
      });
    } catch (error) {
      console.error('Error al subir imagen:', error);
      res.status(500).json({ error: 'Error al subir imagen' });
    }
  });
});

// POST /images - Upload multiple images (max 10)
router.post('/images', (req, res) => {
  upload.array('images', 10)(req, res, async (err) => {
    try {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'Uno o mas archivos exceden el tamano maximo permitido' });
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return res.status(400).json({ error: 'Maximo 10 imagenes permitidas' });
        }
        return res.status(400).json({ error: err.message || 'Error al subir imagenes' });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: 'No se proporcionaron imagenes' });
      }

      const allowedImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
      const validFiles = [];
      const invalidFiles = [];

      for (const file of req.files) {
        if (allowedImageTypes.includes(file.mimetype)) {
          validFiles.push(file);
        } else {
          invalidFiles.push(file.originalname);
        }
      }

      if (validFiles.length === 0) {
        return res.status(400).json({ error: 'Ninguno de los archivos es una imagen valida' });
      }

      const files = [];
      for (const file of validFiles) {
        const key = buildKey(file.originalname);
        const { url } = await storage.putBuffer(key, file.buffer, file.mimetype);
        files.push({
          filename: key,
          originalName: file.originalname,
          path: url,
          url: absoluteUrl(req, url),
          size: file.size,
          mimetype: file.mimetype
        });
      }

      const response = {
        message: `${files.length} imagen(es) subida(s) exitosamente`,
        data: files
      };
      if (invalidFiles.length > 0) {
        response.warnings = `Archivos no validos descartados: ${invalidFiles.join(', ')}`;
      }

      res.status(201).json(response);
    } catch (error) {
      console.error('Error al subir imagenes:', error);
      res.status(500).json({ error: 'Error al subir imagenes' });
    }
  });
});

// POST /document - Upload single document (PDF, Excel, CSV)
router.post('/document', (req, res) => {
  upload.single('document')(req, res, async (err) => {
    try {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'El archivo excede el tamano maximo permitido' });
        }
        return res.status(400).json({ error: err.message || 'Error al subir documento' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No se proporciono ningun documento' });
      }

      const allowedDocTypes = [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel',
        'text/csv'
      ];

      if (!allowedDocTypes.includes(req.file.mimetype)) {
        return res.status(400).json({ error: 'Solo se permiten documentos PDF, Excel o CSV' });
      }

      const key = buildKey(req.file.originalname);
      const { url } = await storage.putBuffer(key, req.file.buffer, req.file.mimetype);

      res.status(201).json({
        message: 'Documento subido exitosamente',
        data: {
          filename: key,
          originalName: req.file.originalname,
          path: url,
          url: absoluteUrl(req, url),
          size: req.file.size,
          mimetype: req.file.mimetype
        }
      });
    } catch (error) {
      console.error('Error al subir documento:', error);
      res.status(500).json({ error: 'Error al subir documento' });
    }
  });
});

// GET /file/:filename - Obtiene una URL servible (redirect a signed URL en S3, o stream local)
router.get('/file/:filename', async (req, res) => {
  try {
    const filename = req.params.filename;
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({ error: 'Nombre de archivo no valido' });
    }
    const url = await storage.getServeUrl(filename);
    if (/^https?:\/\//i.test(url)) {
      return res.redirect(302, url);
    }
    // Local mode: servir desde disco
    const fs = require('fs');
    const filePath = storage.localPath(filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Archivo no encontrado' });
    }
    res.sendFile(filePath);
  } catch (err) {
    console.error('Error al servir archivo:', err);
    res.status(500).json({ error: 'Error al servir archivo' });
  }
});

// DELETE /file/:filename
router.delete('/file/:filename', async (req, res) => {
  try {
    const filename = req.params.filename;
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({ error: 'Nombre de archivo no valido' });
    }
    await storage.deleteObject(filename);
    res.json({ message: 'Archivo eliminado exitosamente' });
  } catch (err) {
    console.error('Error al eliminar archivo:', err);
    res.status(500).json({ error: 'Error al eliminar archivo' });
  }
});

module.exports = router;
