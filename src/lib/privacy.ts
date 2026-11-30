export interface SensitiveDataWarning {
  detected: boolean;
  reasons: string[];
}

const SENSITIVE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "Password or PIN reference",
    regex: /\b(password|passcode|pin\s*(?:is|:|=)|otp\s*(?:is|:|=))\b/i,
  },
  {
    label: "13–19 digit card-like number",
    regex: /\b(?:\d[ -]*?){13,19}\b/,
  },
  {
    label: "12-digit national ID / Aadhaar-like number",
    regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/,
  },
  {
    label: "Bank account / IFSC / CVV details",
    regex: /\b(cvv|cvc|a\/c\s*no|account\s*number|ifsc\s*code)\b/i,
  },
];

export function detectSensitiveInput(text: string): SensitiveDataWarning {
  const reasons: string[] = [];
  for (const rule of SENSITIVE_PATTERNS) {
    if (rule.regex.test(text)) {
      reasons.push(rule.label);
    }
  }
  return {
    detected: reasons.length > 0,
    reasons,
  };
}

/**
 * Sanitizes untrusted user text before embedding it inside XML-delimited
 * prompt blocks so users cannot break out of delimiters or inject control chars.
 */
export function sanitizeUntrustedText(raw: string, maxLength = 3000): string {
  const cleaned = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/<\/?untrusted_student_complaint>/gi, "[redacted-tag]")
    .replace(/<\/?stored_complaints_context>/gi, "[redacted-tag]")
    .trim();

  return cleaned.slice(0, maxLength);
}
