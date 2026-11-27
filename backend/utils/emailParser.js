/**
 * Decode Gmail API base64url encoded strings safely.
 */
function decodeBase64Url(data) {
  if (!data || typeof data !== 'string') return '';
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  const padding = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padding);
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Extract a header value case-insensitively from Gmail headers array.
 */
function getHeader(headers = [], targetName) {
  const lowerTarget = targetName.toLowerCase();
  const found = headers.find((h) => h?.name?.toLowerCase() === lowerTarget);
  return found?.value ? String(found.value).trim() : '';
}

/**
 * Parse a sender string like "Alice <alice@example.com>" into name and email.
 */
function parseSender(rawSender = '') {
  const trimmed = String(rawSender).trim();
  if (!trimmed) {
    return { sender: 'Unknown Sender', senderName: 'Unknown Sender', senderEmail: '' };
  }

  const match = trimmed.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    const senderName = (match[1] || '').trim() || match[2].trim();
    const senderEmail = match[2].trim().toLowerCase();
    return { sender: trimmed, senderName, senderEmail };
  }

  const emailOnly = trimmed.includes('@') ? trimmed.toLowerCase() : '';
  return { sender: trimmed, senderName: trimmed, senderEmail: emailOnly };
}

/**
 * Convert HTML-only email content into readable plain text.
 */
function htmlToPlainText(html = '') {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Recursively walk Gmail MIME parts to extract plain text, html, and attachments.
 */
function extractMimeParts(part, collector) {
  if (!part) return;

  const mimeType = (part.mimeType || '').toLowerCase();
  const filename = part.filename ? String(part.filename).trim() : '';
  const bodyData = part.body?.data || '';
  const attachmentId = part.body?.attachmentId || '';

  if (filename || attachmentId) {
    collector.attachments.push({
      filename: filename || 'attachment',
      mimeType: mimeType || 'application/octet-stream',
      size: Number(part.body?.size || 0),
      attachmentId,
    });
  } else if (mimeType === 'text/plain' && bodyData) {
    collector.plainParts.push(decodeBase64Url(bodyData));
  } else if (mimeType === 'text/html' && bodyData) {
    collector.htmlParts.push(decodeBase64Url(bodyData));
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      extractMimeParts(child, collector);
    }
  }
}

/**
 * Parse a full Gmail message resource into InboxPilot's normalized email shape.
 */
function parseGmailMessage(message) {
  const payload = message?.payload || {};
  const headers = payload.headers || [];

  const rawSender = getHeader(headers, 'From');
  const { sender, senderName, senderEmail } = parseSender(rawSender);
  const recipient = getHeader(headers, 'To');
  const subject = getHeader(headers, 'Subject') || '(No Subject)';
  const dateHeader = getHeader(headers, 'Date');

  let receivedAt = new Date();
  if (message?.internalDate) {
    const ms = Number(message.internalDate);
    if (!Number.isNaN(ms)) receivedAt = new Date(ms);
  } else if (dateHeader) {
    const parsedDate = new Date(dateHeader);
    if (!Number.isNaN(parsedDate.getTime())) receivedAt = parsedDate;
  }

  const collector = {
    plainParts: [],
    htmlParts: [],
    attachments: [],
  };

  extractMimeParts(payload, collector);

  // Fallback for single-part messages without explicit mimeType match
  if (collector.plainParts.length === 0 && collector.htmlParts.length === 0 && payload.body?.data) {
    const decoded = decodeBase64Url(payload.body.data);
    if ((payload.mimeType || '').toLowerCase().includes('html')) {
      collector.htmlParts.push(decoded);
    } else {
      collector.plainParts.push(decoded);
    }
  }

  const htmlBody = collector.htmlParts.join('\n').trim();
  const rawPlain = collector.plainParts.join('\n').trim();
  const snippet = message?.snippet ? String(message.snippet).trim() : '';

  let body = rawPlain;
  if (!body && htmlBody) {
    body = htmlToPlainText(htmlBody);
  }
  if (!body) {
    body = snippet || '(Empty email body)';
  }

  return {
    gmailMessageId: String(message.id),
    threadId: message.threadId ? String(message.threadId) : '',
    sender,
    senderName,
    senderEmail,
    recipient,
    subject,
    snippet,
    body,
    htmlBody,
    hasAttachments: collector.attachments.length > 0,
    attachments: collector.attachments,
    labels: Array.isArray(message.labelIds) ? message.labelIds : [],
    receivedAt,
  };
}

module.exports = {
  decodeBase64Url,
  getHeader,
  parseSender,
  htmlToPlainText,
  parseGmailMessage,
};
