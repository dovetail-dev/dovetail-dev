export function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : '请求失败，请稍后重试'
}
