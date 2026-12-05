import source from '../data/generated-content.json';
import slugify from 'slugify';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
export function markdown(value: string) {
  return sanitizeHtml(marked.parse(value, {async:false}) as string, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img']),
    allowedAttributes: {...sanitizeHtml.defaults.allowedAttributes, img:['src','alt','width','height','loading'], a:['href','title','rel']},
    allowedSchemes:['http','https','mailto'],
    transformTags: {img: (_tag, attrs) => ({tagName:'img',attribs:{...attrs,loading:'lazy'}})},
  });
}
export const money = (n: number) => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
export const date = (s: string) => new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Santiago'}).format(new Date(s));
export const books = source.books.map(b => ({...b, categories:b.categories.map(c=>c === 'Poesia' ? 'Poesía' : c), slug:('slug' in b && typeof b.slug === 'string' && b.slug) ? b.slug : slugify(b.title.toLowerCase())}));
export const newestBooks = [...books].sort((a,b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.title.localeCompare(b.title, 'es'));
export const posts = source.posts.map(p => ({...p, slug:slugify(p.title,{lower:true})})).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
export const categories = [...new Set(books.flatMap(b=>b.categories))].sort();
