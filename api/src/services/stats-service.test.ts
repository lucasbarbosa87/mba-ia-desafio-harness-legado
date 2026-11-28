import { describe, expect, it } from 'vitest'
import { StatsService } from './stats-service'

describe('StatsService', () => {
  it('preenche zeros e agrupa sem triagem em untriaged', async () => {
    const rows = {
      status: [{ key: 'open', count: 2 }],
      category: [
        { key: 'billing', count: 1 },
        { key: null, count: 1 },
      ],
      priority: [{ key: null, count: 2 }],
    }
    const service = new StatsService({ countBy: async (field) => rows[field] })
    expect(await service.summary()).toEqual({
      byStatus: { open: 2, in_progress: 0, resolved: 0 },
      byCategory: { billing: 1, technical: 0, account: 0, other: 0, untriaged: 1 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 2 },
    })
  })
})
