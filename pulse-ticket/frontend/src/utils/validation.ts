const PHONE_REGEX = /^1[3-9]\d{9}$/

export function validatePhone(phone?: string | null, required = false): string | null {
  const trimmed = (phone || '').trim()
  if (!trimmed) return required ? '请填写 11 位联系手机号' : null
  if (!PHONE_REGEX.test(trimmed)) return '请输入有效的 11 位中国大陆手机号'
  return null
}
