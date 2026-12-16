export type Account = { id: string; username: string; role: 'ADMIN' | 'TESTER' }
export type Tester = Account & { isActive: boolean }
export type Option = 'A' | 'B' | 'C' | 'D'
export type Questionnaire = { id: string; title: string; status: 'DRAFT' | 'PUBLISHED' | 'CLOSED'; _count: { questions: number } }
export type Managed = Questionnaire & { assignments: { userId: string }[] }
export type Assigned = Questionnaire & { submissions: { submittedAt: string }[] }
export type QuestionnaireDetail = { id: string; title: string; questions: { id: string; position: number; requiredChoices: number }[]; draft: Partial<Record<string, string>> }
export type Counts = { correct: number; incorrect: number; total: number; accuracy: number | null }
export type Statistics = { id: string; title: string; summary: Counts; rows: (Counts & { position: number })[] }
export type StatisticsReport = { overall: Counts; questionnaires: Statistics[] }
export const statusLabel = { DRAFT: '草稿', PUBLISHED: '已发布', CLOSED: '已关闭' }
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : '请求失败，请稍后重试'

export class ApiError extends Error {
  readonly status: number
  readonly missing: number[]
  constructor(status: number, message: string, missing: number[] = []) {
    super(message)
    this.status = status
    this.missing = missing
  }
}

async function request(path: string, init: RequestInit) {
  const response = await fetch('/api' + path, { ...init, credentials: 'same-origin' })
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    const message = Array.isArray(result.message) ? result.message.join('；') : result.message
    throw new ApiError(response.status, message || '请求失败，请稍后重试', result.missing)
  }
  return response
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await request(path, init)
  return response.status === 204 ? undefined as T : response.json()
}

export async function downloadCsv(path: string, init: RequestInit, filename: string) {
  const response = await request(path, init)
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function json(method: string, value: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }
}
