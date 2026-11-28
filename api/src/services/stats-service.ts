import { TicketCountField } from '../repositories/ticket-repository'

type CountRows = { key: string | null; count: number }[]

export interface StatsSource {
  countBy(field: TicketCountField): Promise<CountRows>
}

function fill(base: Record<string, number>, rows: CountRows) {
  for (const row of rows) base[row.key || 'untriaged'] = row.count
  return base
}

export class StatsService {
  constructor(private tickets: StatsSource) {}

  async summary() {
    const [statusRows, categoryRows, priorityRows] = await Promise.all([
      this.tickets.countBy('status'),
      this.tickets.countBy('category'),
      this.tickets.countBy('priority'),
    ])
    return {
      byStatus: fill({ open: 0, in_progress: 0, resolved: 0 }, statusRows),
      byCategory: fill({ billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }, categoryRows),
      byPriority: fill({ low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }, priorityRows),
    }
  }
}
