// A small Markdown reader for bounty descriptions and rules: headings, paragraphs, lists, quotes, fenced code, and
// inline code, bold, italics and links. Text is escaped first, so the API can never inject markup.
import { esc } from './ui.js';

const LIST = /^\s*([-*]|\d+\.) /;

function inline(text) {
  return esc(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|\W)\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, (_, label, href) =>
      `<a class="link" href="${href.startsWith('/') ? 'https://make.fun' + href : href}" target="_blank" rel="noopener">${label}</a>`);
}

export function markdown(source) {
  const out = [];
  const lines = String(source ?? '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const code = [];
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
    } else if (/^#{1,6} /.test(line)) {
      const level = Math.min(line.indexOf(' ') + 1, 4);
      out.push(`<h${level}>${inline(line.replace(/^#+ /, ''))}</h${level}>`);
    } else if (LIST.test(line)) {
      const tag = /^\s*\d/.test(line) ? 'ol' : 'ul';
      const items = [];
      for (; i < lines.length && LIST.test(lines[i]); i++) items.push(`<li>${inline(lines[i].replace(LIST, ''))}</li>`);
      i--;
      out.push(`<${tag}>${items.join('')}</${tag}>`);
    } else if (line.startsWith('>')) {
      out.push(`<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`);
    } else if (line.trim()) {
      const para = [line];
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#|```|>)/.test(lines[i + 1]) && !LIST.test(lines[i + 1])) para.push(lines[++i]);
      out.push(`<p>${inline(para.join(' '))}</p>`);
    }
  }
  return out.join('');
}
