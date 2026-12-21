/**
 * Patient RUT + Access Code normalization and cryptographic passKey derivation.
 * Produces a deterministic 40-char lowercase hex SHA-256 digest used as the
 * document ID in /patientAccessPasses/{passKey} so no PII is stored in the
 * access pass and callers must know both the patient's exact RUT and access code.
 */

export function normalizePatientDocumentId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function normalizePatientAccessCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export async function derivePatientAccessPassKey(
  documentId: string,
  accessCode: string,
): Promise<string> {
  const normDoc = normalizePatientDocumentId(documentId);
  const normCode = normalizePatientAccessCode(accessCode);
  if (normDoc.length < 3 || normCode.length < 4) {
    throw new Error('RUT o código de acceso inválido.');
  }
  const payload = `frl-kine-v1:${normDoc}:${normCode}`;
  const encoded = new TextEncoder().encode(payload);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return hex.slice(0, 40);
}

export function buildPatientDirectAccessUrl(documentId: string, accessCode: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const params = new URLSearchParams({
    rut: documentId.trim(),
    codigo: normalizePatientAccessCode(accessCode),
  });
  return `${origin}/?${params.toString()}`;
}
