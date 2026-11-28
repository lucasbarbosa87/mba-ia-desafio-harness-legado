import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { AppError } from '../../domain/errors'
import { CurrentUser } from '../../domain/ticket'

declare module 'express-serve-static-core' {
  interface Request {
    user?: CurrentUser
  }
}

export function createAuth(secret: string) {
  function signToken(user: { id: string; role: string }) {
    return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '8h' })
  }

  function requireAuth(req: Request, res: Response, next: NextFunction) {
    const header = req.headers.authorization
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
    }
    try {
      const payload = jwt.verify(header.slice(7), secret) as { sub: string; role: CurrentUser['role'] }
      req.user = { id: payload.sub, role: payload.role }
      next()
    } catch {
      return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
    }
  }

  function requireRole(...roles: string[]) {
    return (req: Request, res: Response, next: NextFunction) => {
      const user = req.user
      if (!user || !roles.includes(user.role)) {
        return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
      }
      next()
    }
  }

  return { signToken, requireAuth, requireRole }
}

export type Auth = ReturnType<typeof createAuth>

// Usuário colocado por requireAuth; só chamar em rota protegida.
export function currentUser(req: Request): CurrentUser {
  if (!req.user) throw new AppError(401, 'unauthorized', 'Token ausente')
  return req.user
}
