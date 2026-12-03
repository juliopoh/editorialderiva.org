import source from '../data/generated-content.json';
import media from '../data/media.json';
import slugify from 'slugify';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
const files = new Map(media.map(m => [m.source, ('displayPath' in m ? m.displayPath : m.path) as string]));
export function localMedia(url: string) { return files.get(url.startsWith('//') ? `https:${url}` : url) || url; }
export function markdown(value: string) {
  const localized = value.replace(/(?:https?:)?\/\/(?:images|assets|downloads)\.ctfassets\.net\/[^\s)"<>]+/g, localMedia);
  return sanitizeHtml(marked.parse(localized, {async:false}) as string, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img']),
    allowedAttributes: {...sanitizeHtml.defaults.allowedAttributes, img:['src','alt','width','height','loading'], a:['href','title','rel']},
    allowedSchemes:['http','https','mailto'],
    transformTags: {img: (_tag, attrs) => ({tagName:'img',attribs:{...attrs,loading:'lazy'}})},
  });
}
export const money = (n: number) => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
export const date = (s: string) => new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Santiago'}).format(new Date(s));
export const books = source.books.map(b => ({...b, categories:b.categories.map(c=>c === 'Poesia' ? 'Poesía' : c), slug:('slug' in b && typeof b.slug === 'string' && b.slug) ? b.slug : slugify(b.title.toLowerCase()), image:localMedia(b.image)}));
export const posts = source.posts.map(p => ({...p, slug:slugify(p.title,{lower:true}), image:localMedia(p.image)})).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
export const categories = [...new Set(books.flatMap(b=>b.categories))].sort();
