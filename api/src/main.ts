import { env } from './config/env'
import { createApp } from './http/app'
import { pingDatabase } from './repositories/prisma'
import { ticketRepository } from './repositories/ticket-repository'
import { replyRepository } from './repositories/reply-repository'
import { attachmentRepository } from './repositories/attachment-repository'
import { userRepository } from './repositories/user-repository'
import { AuthService } from './services/auth-service'
import { TicketService } from './services/ticket-service'
import { AttachmentService } from './services/attachment-service'
import { SuggestionService } from './services/suggestion-service'
import { StatsService } from './services/stats-service'
import { suggestReply } from './integrations/ai-client'

// Raiz de composição: único lugar que liga config, repositórios, serviços e HTTP.
const tickets = new TicketService(ticketRepository, replyRepository)
const ai = { mode: env.AI_MODE, apiKey: env.OPENAI_API_KEY }

const app = createApp({
  webOrigin: env.WEB_ORIGIN,
  jwtSecret: env.JWT_SECRET,
  checkDatabase: pingDatabase,
  auth: new AuthService(userRepository),
  tickets,
  attachments: new AttachmentService(attachmentRepository, tickets, env.UPLOAD_DIR),
  suggestions: new SuggestionService(tickets, userRepository, (input) => suggestReply(input, ai)),
  stats: new StatsService(ticketRepository),
})

app.listen(env.PORT, () => {
  console.log(`API rodando na porta ${env.PORT}`)
})
