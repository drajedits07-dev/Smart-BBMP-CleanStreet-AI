import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from './db.ts';

export type UserRole = 'citizen' | 'worker' | 'supervisor' | 'officer' | 'admin';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  ward_id: number | null;
  employee_code: string | null;
  avatar_initials: string;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

const JWT_SECRET = process.env.JWT_SECRET || 'smart-bbmp-cleanstreet-dev-secret-key';

export function signToken(user: AuthUser): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function extractUserFromRequest(req: Request): AuthUser | null {
  const authHeader = req.headers.authorization;
  let token: string | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.headers.cookie) {
    const match = req.headers.cookie
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith('cs_token='));
    if (match) {
      token = decodeURIComponent(match.slice('cs_token='.length));
    }
  }

  if (!token) return null;

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: number };
    const row = db
      .prepare('SELECT id, name, email, role, ward_id, employee_code, avatar_initials FROM users WHERE id = ?')
      .get(decoded.id) as unknown as AuthUser | undefined;
    return row || null;
  } catch {
    return null;
  }
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const user = extractUserFromRequest(req);
  if (user) {
    req.user = user;
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = extractUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  req.user = user;
  next();
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const user = extractUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(', ')}.`,
      });
      return;
    }
    req.user = user;
    next();
  };
}
