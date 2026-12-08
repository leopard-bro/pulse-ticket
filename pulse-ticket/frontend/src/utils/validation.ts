const ID_CARD_REGEX = /^[0-9]{17}[0-9Xx]$/
const PHONE_REGEX = /^1[3-9]\d{9}$/

export function validateRealName(realName: string): string | null {
  const trimmed = realName.trim()
  if (!trimmed) return '请填写真实姓名'
  if (trimmed.length < 2 || trimmed.length > 32) return '姓名长度需在 2-32 位之间'
  return null
}

export function validateIdCard(idCard: string, required = true): string | null {
  const trimmed = idCard.trim()
  if (!trimmed) return required ? '请填写 18 位身份证号' : null
  if (!ID_CARD_REGEX.test(trimmed)) return '身份证号需为 18 位有效格式（末位可为 X）'
  return null
}

export function validatePhone(phone?: string | null, required = false): string | null {
  const trimmed = (phone || '').trim()
  if (!trimmed) return required ? '请填写 11 位联系手机号' : null
  if (!PHONE_REGEX.test(trimmed)) return '请输入有效的 11 位中国大陆手机号'
  return null
}

export function validateVisitorInput(input: {
  realName: string
  idCard?: string
  phone?: string
  requireIdCard?: boolean
}): string | null {
  return (
    validateRealName(input.realName) ||
    validateIdCard(input.idCard || '', input.requireIdCard ?? true) ||
    validatePhone(input.phone, false)
  )
}
