import express from 'express'
import cors from 'cors'
import { healthRoutes } from './routes/health'
import { authRoutes } from './routes/auth'
import { ticketRoutes } from './routes/tickets'
import { attachmentRoutes } from './routes/attachments'
import { statsRoutes } from './routes/stats'
import { errorHandler, notFoundHandler } from './errors'
import { createAuth } from './middlewares/auth'
import { AuthService } from '../services/auth-service'
import { TicketService } from '../services/ticket-service'
import { AttachmentService } from '../services/attachment-service'
import { SuggestionService } from '../services/suggestion-service'
import { StatsService } from '../services/stats-service'

// A camada HTTP recebe tudo pronto: quem monta serviços e repositórios é o main.ts.
type AppDeps = {
  webOrigin: string
  jwtSecret: string
  checkDatabase: () => Promise<void>
  auth: AuthService
  tickets: TicketService
  attachments: AttachmentService
  suggestions: SuggestionService
  stats: StatsService
}

export function createApp(deps: AppDeps) {
  const app = express()
  const auth = createAuth(deps.jwtSecret)

  app.use(cors({ origin: deps.webOrigin }))
  app.use(express.json())

  app.use('/api/health', healthRoutes(deps.checkDatabase))
  app.use('/api/auth', authRoutes(auth, deps.auth))
  app.use('/api/tickets', ticketRoutes(auth, deps))
  app.use('/api/attachments', attachmentRoutes(auth, deps.attachments))
  app.use('/api/stats', statsRoutes(auth, deps.stats))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
