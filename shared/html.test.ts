import { expect, test } from 'vitest';
import { htmlToText } from './html.ts';

test('keeps the text, line breaks and links of an HTML note', () => {
  const html = '<html>\r\n<head><meta a="b"><style><!-- p {x:y} --></style></head>\r\n<body><div><font><span>1) A &amp; B&nbsp;</span></font></div>\r\n<div><br></div><div>&lt;2&gt; <a href="https://e.test/x">site</a></div>&#27;&#26684;</body></html>';
  expect(htmlToText(html)).toBe('1) A & B\n\n<2> site (https://e.test/x)\n格');
});

test('leaves plain text alone and empties a blank note', () => {
  expect(htmlToText('a < b\nc')).toBe('a < b\nc');
  expect(htmlToText('<html><body><div><br></div></body></html>')).toBe('');
});
