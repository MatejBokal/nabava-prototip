import { describe, it, expect } from 'vitest';
import { mailLink, normalizeRecipients } from './mailLinks';

describe('normalizeRecipients', () => {
  it('joins multiple addresses with commas and no spaces', () => {
    expect(normalizeRecipients(' a@x.si; b@y.si , c@z.si ')).toBe('a@x.si,b@y.si,c@z.si');
  });
});

describe('mailLink', () => {
  const msg = { to: 'a@x.si; b@y.si', subject: 'Naročilo 1.12.', body: '- Mleko: 12 l\n- Jajca: 30 kos' };

  it('builds a mailto link', () => {
    expect(mailLink('default', msg)).toBe(
      'mailto:a@x.si,b@y.si?subject=Naro%C4%8Dilo%201.12.&body=-%20Mleko%3A%2012%20l%0A-%20Jajca%3A%2030%20kos',
    );
  });

  it('builds Gmail and Outlook links', () => {
    expect(mailLink('gmail', msg)).toMatch(/^googlegmail:\/\/\/co\?to=a%40x\.si%2Cb%40y\.si&subject=/);
    expect(mailLink('outlook', msg)).toMatch(/^ms-outlook:\/\/compose\?to=a%40x\.si%2Cb%40y\.si&subject=/);
  });
});
