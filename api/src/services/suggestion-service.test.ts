import { describe, expect, it } from 'vitest'
import { SuggestionService } from './suggestion-service'
import { Ticket } from '../domain/ticket'

const ticket = { id: 't1', customerId: 'c1', title: 'Erro', description: 'Detalhes' } as Ticket

describe('SuggestionService', () => {
  const service = new SuggestionService(
    { getById: async () => ticket },
    { findById: async () => null },
    async (input) => `${input.customerName}|${input.title}`,
  )

  it('recusa cliente com 403', async () => {
    await expect(service.suggest({ id: 'c1', role: 'customer' }, 't1')).rejects.toMatchObject({ status: 403, code: 'forbidden' })
  })

  it('usa "cliente" quando o cliente não existe mais', async () => {
    expect(await service.suggest({ id: 'a1', role: 'agent' }, 't1')).toBe('cliente|Erro')
  })
})
