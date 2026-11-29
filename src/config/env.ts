import { z } from 'zod'

const schema = z.object({
  VITE_USE_MOCK_API: z.enum(['true', 'false']).default('true'),
  VITE_API_BASE_URL: z.string().trim().min(1).default('/api'),
})

const values = schema.parse(import.meta.env)

export const env = {
  useMockApi: values.VITE_USE_MOCK_API === 'true',
  apiBaseUrl: values.VITE_API_BASE_URL,
}
