const NAMED: Record<string, string> = { nbsp: ' ', lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function decode(entity: string, body: string): string {
  if (body[0] !== '#') return NAMED[body.toLowerCase()] ?? entity;
  const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
  if (code < 32 && code !== 9 && code !== 10) return '';
  return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
}

/** Turns the HTML the source stores for notes into the plain text a reader saw. */
export function htmlToText(value: string): string {
  if (!/<(html|body|div|br|p)\b/i.test(value)) return value;
  return value
    .replace(/<!--[\s\S]*?-->|<(head|style|script)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/<a\b[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, text: string) =>
      text.includes(href) ? text : `${text} (${href})`)
    .replace(/<br\s*\/?>\s*<\/(div|p)>/gi, '</$1>')
    .replace(/<br\s*\/?>|<\/(div|p|li|tr|h\d)>/gi, '\n')
    .replace(/<\/?[a-z!][^>]*>/gi, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, decode)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .replace(/^ +(?=\n|$)/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
