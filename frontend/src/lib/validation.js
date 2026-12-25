export function normalizeIndianPhoneInput(raw = '') {
  const cleaned = String(raw).trim().replace(/[\s\-()]/g, '');
  const match = cleaned.match(/^(?:\+91|91|0)?([6-9]\d{9})$/);
  return match ? `+91${match[1]}` : null;
}

export function evaluatePasswordStrength(password = '') {
  const checks = {
    length: password.length >= 10,
    lower: /[a-z]/.test(password),
    upper: /[A-Z]/.test(password),
    digit: /\d/.test(password)
  };
  const score = Object.values(checks).filter(Boolean).length;
  return {
    checks,
    score,
    valid: score === 4
  };
}
