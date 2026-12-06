'use strict';

// ============================================================
// smsParser.js
// Extracts payment data from Mpesa / Ecocash SMS bodies
// Add more regex patterns here as you observe real SMS formats
// ============================================================

/**
 * Normalise a phone number to plain digits after +266 prefix.
 * Accepts:  +26656123456  /  26656123456  /  56123456
 * Returns:  56123456  (8 digits, no country code)
 */
function normalisePhone(raw) {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('266') && digits.length === 11) return digits.slice(3);
  if (digits.length === 8) return digits;
  return digits; // return whatever we have
}

/**
 * Add +266 prefix to a stored payer_phone for comparison.
 * Input:  56123456  →  Output: +26656123456
 */
function addCountryCode(phone) {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('266')) return `+${digits}`;
  return `+266${digits}`;
}

/**
 * Parse an incoming SMS body into structured payment data.
 *
 * Returns:
 * {
 *   senderPhone: string | null,  -- normalised (e.g. 56123456)
 *   amount:      number | null,
 *   reference:   string | null,
 *   method:      'mpesa' | 'ecocash' | 'unknown',
 *   paidAt:      Date | null,
 * }
 */
function parseSms(body) {
  if (!body || typeof body !== 'string') {
    return { senderPhone: null, amount: null, reference: null, method: 'unknown', paidAt: null };
  }

  const text = body.trim();
  const lower = text.toLowerCase();

  // ── Detect method ────────────────────────────────────────
  let method = 'unknown';
  if (lower.includes('m-pesa') || lower.includes('mpesa') || lower.includes('safaricom')) {
    method = 'mpesa';
  } else if (lower.includes('ecocash') || lower.includes('econet')) {
    method = 'ecocash';
  }

  // ── Extract amount ───────────────────────────────────────
  // Patterns: "M50.00", "LSL 50.00", "50.00 LSL", "M50", "M 50.00"
  let amount = null;
  const amountPatterns = [
    /M\s*([\d,]+\.?\d*)/i,
    /LSL\s*([\d,]+\.?\d*)/i,
    /([\d,]+\.?\d*)\s*LSL/i,
    /amount[:\s]+([\d,]+\.?\d*)/i,
    /received\s+([\d,]+\.?\d*)/i,
    /paid\s+([\d,]+\.?\d*)/i,
  ];
  for (const pat of amountPatterns) {
    const m = text.match(pat);
    if (m) {
      amount = parseFloat(m[1].replace(/,/g, ''));
      break;
    }
  }

  // ── Extract sender phone ─────────────────────────────────
  // Patterns: "from +26656123456", "from 56123456", "from 26656123456"
  let senderPhone = null;
  const phonePatterns = [
    /from\s+(\+?2665\d{7})/i,
    /from\s+(\+?2666\d{7})/i,
    /from\s+(5\d{7})/i,
    /from\s+(6\d{7})/i,
    /sender[:\s]+(\+?266\d{8})/i,
    /(\+?2665\d{7})/,
    /(\+?2666\d{7})/,
  ];
  for (const pat of phonePatterns) {
    const m = text.match(pat);
    if (m) {
      senderPhone = normalisePhone(m[1]);
      break;
    }
  }

  // ── Extract reference / reason ───────────────────────────
  // Patterns: "Reason: John Doe", "Ref: John Doe", "Reference: John Doe"
  let reference = null;
  const refPatterns = [
    /reason[:\s]+([^\n.]+)/i,
    /reference[:\s]+([^\n.]+)/i,
    /ref[:\s]+([^\n.]+)/i,
    /account[:\s]+([^\n.]+)/i,
    /for[:\s]+([^\n.]+)/i,
  ];
  for (const pat of refPatterns) {
    const m = text.match(pat);
    if (m) {
      reference = m[1].trim();
      break;
    }
  }

  // ── Extract timestamp ────────────────────────────────────
  // Patterns: "on 25/04/2026 at 14:30", "2026-04-25 14:30:00"
  let paidAt = null;
  const datePatterns = [
    /(\d{2}\/\d{2}\/\d{4})\s+at\s+(\d{2}:\d{2})/i,
    /(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/i,
    /(\d{2}-\d{2}-\d{4})\s+(\d{2}:\d{2})/i,
  ];
  for (const pat of datePatterns) {
    const m = text.match(pat);
    if (m) {
      try {
        paidAt = new Date(`${m[1]} ${m[2]}`);
        if (isNaN(paidAt.getTime())) paidAt = null;
      } catch (_) {
        paidAt = null;
      }
      break;
    }
  }

  return { senderPhone, amount, reference, method, paidAt };
}

/**
 * Compare a stored payer_phone (56XXXXXX) against an SMS sender phone.
 * Handles:  +26656XXXXXX  /  26656XXXXXX  /  56XXXXXX
 */
function phonesMatch(storedPhone, smsPhone) {
  const a = normalisePhone(storedPhone);
  const b = normalisePhone(smsPhone);
  if (!a || !b) return false;
  return a === b;
}

/**
 * Fuzzy name match — checks if reference contains the student's full name
 * or significant parts of it (both first AND last name present).
 */
function nameMatch(reference, fullName) {
  if (!reference || !fullName) return false;
  const ref  = reference.toLowerCase().trim();
  const name = fullName.toLowerCase().trim();

  // Exact match
  if (ref.includes(name)) return true;

  // Both first and last name appear anywhere in reference
  const parts = name.split(/\s+/).filter(p => p.length > 2);
  if (parts.length >= 2) {
    const allPresent = parts.every(part => ref.includes(part));
    if (allPresent) return true;
  }

  // Single-name match (for students who go by one name)
  if (parts.length === 1 && ref.includes(parts[0])) return true;

  return false;
}

module.exports = { parseSms, phonesMatch, nameMatch, normalisePhone, addCountryCode };