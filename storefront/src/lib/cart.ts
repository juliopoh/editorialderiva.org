export type CartItem = {id:string;quantity:number};
const key='deriva-selection-v1';
export function readCart():CartItem[]{try {const data=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(data)?data.filter(i=>typeof i?.id==='string'&&Number.isInteger(i.quantity)&&i.quantity>0&&i.quantity<=99):[]}catch{return []}}
export function saveCart(items:CartItem[]){try{localStorage.setItem(key,JSON.stringify(items));window.dispatchEvent(new Event('cart:change'));return true}catch{return false}}
export function addBook(id:string){const items=readCart();const existing=items.find(i=>i.id===id);if(existing)existing.quantity=Math.min(99,existing.quantity+1);else items.push({id,quantity:1});return saveCart(items)}
