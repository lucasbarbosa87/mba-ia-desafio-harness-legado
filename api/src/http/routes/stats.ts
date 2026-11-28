import { Router } from 'express'
import { Auth } from '../middlewares/auth'
import { StatsService } from '../../services/stats-service'

export function statsRoutes(auth: Auth, stats: StatsService) {
  const router = Router()

  router.get('/', auth.requireAuth, auth.requireRole('admin'), async (_req, res, next) => {
    try {
      res.json(await stats.summary())
    } catch (err) {
      next(err)
    }
  })

  return router
}
