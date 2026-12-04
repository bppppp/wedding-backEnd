/** 展示层格式化工具。 */

export function formatDate(value?: string | null): string {
  if (!value) {
    return '待定'
  }
  return value.slice(0, 10)
}

export function formatDateTime(value?: string | null): string {
  if (!value) {
    return '—'
  }
  return value.replace('T', ' ').slice(0, 16)
}

export function coupleName(input: {
  groomName?: string | null
  brideName?: string | null
  name?: string
}): string {
  const groom = input.groomName?.trim()
  const bride = input.brideName?.trim()
  if (groom && bride) {
    return `${groom} & ${bride}`
  }
  return groom || bride || '新人信息待完善'
}
