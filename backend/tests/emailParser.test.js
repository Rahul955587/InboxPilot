const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  parseGmailMessage,
  parseSender,
  htmlToPlainText,
} = require('../utils/emailParser');

function encodeBase64Url(str) {
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

describe('emailParser', () => {
  it('parses sender variants accurately', () => {
    assert.deepEqual(parseSender('"Alice Johnson" <alice@example.com>'), {
      sender: '"Alice Johnson" <alice@example.com>',
      senderName: 'Alice Johnson',
      senderEmail: 'alice@example.com',
    });

    assert.deepEqual(parseSender('bob@example.com'), {
      sender: 'bob@example.com',
      senderName: 'bob@example.com',
      senderEmail: 'bob@example.com',
    });
  });

  it('parses HTML-only email content into readable plain text', () => {
    const html =
      '<html><head><style>.x{color:red}</style></head><body><p>Hello &amp; Welcome!</p><p>Deadline is <strong>Monday</strong>.</p></body></html>';

    const parsed = parseGmailMessage({
      id: 'msg-html-1',
      threadId: 'thr-1',
      snippet: 'Hello & Welcome!',
      internalDate: '1730000000000',
      labelIds: ['INBOX', 'UNREAD'],
      payload: {
        mimeType: 'text/html',
        headers: [
          { name: 'From', value: 'Admissions <admissions@uni.edu>' },
          { name: 'To', value: 'student@example.com' },
          { name: 'Subject', value: 'Orientation Schedule' },
        ],
        body: { data: encodeBase64Url(html) },
      },
    });

    assert.equal(parsed.gmailMessageId, 'msg-html-1');
    assert.equal(parsed.senderName, 'Admissions');
    assert.equal(parsed.senderEmail, 'admissions@uni.edu');
    assert.equal(parsed.subject, 'Orientation Schedule');
    assert.ok(parsed.body.includes('Hello & Welcome!'));
    assert.ok(parsed.body.includes('Deadline is Monday .') || parsed.body.includes('Deadline is'));
    assert.ok(!parsed.body.includes('.x{color:red}'));
    assert.equal(parsed.hasAttachments, false);
  });

  it('handles multipart emails with attachments and plain text', () => {
    const parsed = parseGmailMessage({
      id: 'msg-attach-1',
      threadId: 'thr-2',
      snippet: 'Please see attached invoice.',
      payload: {
        mimeType: 'multipart/mixed',
        headers: [
          { name: 'From', value: 'Billing <billing@vendor.com>' },
          { name: 'Subject', value: 'Invoice #1042' },
        ],
        parts: [
          {
            mimeType: 'text/plain',
            body: { data: encodeBase64Url('Please see attached invoice.') },
          },
          {
            filename: 'invoice-1042.pdf',
            mimeType: 'application/pdf',
            body: { size: 42100, attachmentId: 'att-xyz' },
          },
        ],
      },
    });

    assert.equal(parsed.body, 'Please see attached invoice.');
    assert.equal(parsed.hasAttachments, true);
    assert.equal(parsed.attachments.length, 1);
    assert.equal(parsed.attachments[0].filename, 'invoice-1042.pdf');
    assert.equal(parsed.attachments[0].attachmentId, 'att-xyz');
  });

  it('falls back gracefully on empty email bodies', () => {
    const parsed = parseGmailMessage({
      id: 'msg-empty-1',
      threadId: 'thr-3',
      snippet: '',
      payload: {
        mimeType: 'text/plain',
        headers: [{ name: 'From', value: 'noreply@example.com' }],
        body: {},
      },
    });

    assert.equal(parsed.subject, '(No Subject)');
    assert.equal(parsed.body, '(Empty email body)');
  });

  it('strips scripts and styles in htmlToPlainText', () => {
    const text = htmlToPlainText(
      '<script>alert(1)</script><div>Hi<br/>There &nbsp; Team</div>'
    );
    assert.equal(text, 'Hi\nThere Team');
  });
});
