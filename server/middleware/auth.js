const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config');
const { db } = require('../data');

async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    // JWT revocation: reject tokens issued before the last password change.
    // Truncate password_changed_at to whole seconds so that tokens created
    // during the same second as a password change are not incorrectly rejected.
    if (decoded.iat) {
      try {
        const user = await db.get('SELECT password_changed_at FROM users WHERE id = ?', [
          decoded.id,
        ]);
        if (user?.password_changed_at) {
          const changedAtSec = Math.floor(new Date(user.password_changed_at).getTime() / 1000);
          if (changedAtSec > decoded.iat) {
            return res.status(401).json({ error: 'Session expired, please log in again.' });
          }
        }
      } catch (dbErr) {
        console.error('[AUTH] password_changed_at check failed:', dbErr.message);
      }
    }

    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token.' });
  }
}

function roleMiddleware(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Access denied.' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions.' });
    }

    next();
  };
}

module.exports = { authMiddleware, roleMiddleware };
