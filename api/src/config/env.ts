import path from 'path'
import { z } from 'zod'

// Único lugar da API que lê process.env (regra G5). Vazio conta como ausente.
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((v) => (v === '' ? undefined : v), schema)

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: optional(z.enum(['development', 'test', 'production']).default('development')),
  PORT: optional(z.coerce.number().int().positive().default(4000)),
  JWT_SECRET: optional(z.string().default('dev-secret')),
  AI_MODE: optional(z.string().default('fake')),
  OPENAI_API_KEY: optional(z.string().optional()),
  UPLOAD_DIR: optional(z.string().default('/tmp/balcao/uploads')),
  TRIAGE_INTERVAL_MS: optional(z.coerce.number().int().positive().default(2000)),
  WEB_ORIGIN: optional(z.string().default('http://localhost:5173')),
})

const parsed = schema.parse(process.env)

export const env = { ...parsed, UPLOAD_DIR: path.resolve(parsed.UPLOAD_DIR) }
