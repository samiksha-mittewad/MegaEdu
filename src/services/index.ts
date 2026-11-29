import { env } from '@/config/env'
import { mockAdapter } from '@/mocks/mock-adapter'
import { httpAdapter } from './http-adapter'

export const dataService = env.useMockApi ? mockAdapter : httpAdapter
