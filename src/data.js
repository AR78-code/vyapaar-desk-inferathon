export const CATALOGUE = [
 {sku:'MAG-70-12',name:'Maggi Masala 70g · box of 12',family:'Maggi',pack:'70g',unit:'box',pricePaise:14400,stock:36,aliases:['Maggi 12 wala box','मैगी 12 वाला बॉक्स','maggi 12 pack','Maggi 70g 12 pack'],units:['box','carton','case','बॉक्स','कार्टन','पेटी']},
 {sku:'MAG-140-12',name:'Maggi Masala 140g · box of 12',family:'Maggi',pack:'140g',unit:'box',pricePaise:28800,stock:18,aliases:['Maggi big 140g box','मैगी बड़ा 140g बॉक्स'],units:['box','carton','case','बॉक्स','कार्टन','पेटी']},
 {sku:'PAR-100',name:'Parle-G 100g · packet',family:'Parle G',pack:'100g',unit:'packet',pricePaise:1000,stock:150,aliases:['Parle G 100g','पारले जी 100 ग्राम','parleg 100 gram'],units:['packet','pack','pkt','पैकेट','पैक']},
 {sku:'PAR-250',name:'Parle-G 250g · packet',family:'Parle G',pack:'250g',unit:'packet',pricePaise:2500,stock:40,aliases:['Parle G 250g','पारले जी बड़ा पैकेट'],units:['packet','pack','pkt','पैकेट','पैक']},
 {sku:'ASH-5KG',name:'Aashirvaad Atta 5kg · bag',family:'Aashirvaad',pack:'5kg',unit:'bag',pricePaise:24500,stock:8,aliases:['Aashirvaad atta 5kg','आशीर्वाद आटा 5 किलो','ashirwad 5 kg'],units:['bag','bags','pack','packet','बैग','थैला','पैकेट']},
 {sku:'TAT-1KG',name:'Tata Salt 1kg · packet',family:'Tata Salt',pack:'1kg',unit:'packet',pricePaise:2800,stock:80,aliases:['Tata namak 1kg','टाटा नमक 1 किलो','Tata salt 1 kg'],units:['packet','pack','pkt','bag','पैकेट','पैक']},
 {sku:'BRU-100',name:'Bru Instant Coffee 100g · jar',family:'Bru',pack:'100g',unit:'jar',pricePaise:26000,stock:12,aliases:['Bru coffee 100g','ब्रू कॉफी 100 ग्राम'],units:['jar','jars','जार']},
 {sku:'SUR-1KG',name:'Surf Excel Easy Wash 1kg · packet',family:'Surf Excel',pack:'1kg',unit:'packet',pricePaise:14500,stock:24,aliases:['Surf Excel 1kg','सर्फ एक्सेल 1 किलो'],units:['packet','pack','pkt','पैकेट','पैक']}
];
export const CUSTOMERS = [
 {id:'C001',name:'Sharma Kirana',city:'Pune',language:'hi',creditLimitPaise:500000,outstandingPaise:145000,overdueDays:0,history:'18 previous orders; pays within 14 days. Maggi usually means 70g box of 12, but confirm missing pack sizes.'},
 {id:'C002',name:'Patel Supermart',city:'Ahmedabad',language:'en',creditLimitPaise:1200000,outstandingPaise:300000,overdueDays:0,history:'32 previous orders; payment term 21 days.'},
 {id:'C003',name:'Gupta General Store',city:'Delhi',language:'hi',creditLimitPaise:300000,outstandingPaise:285000,overdueDays:24,history:'Last invoice unpaid for 24 days. Credit blocked when overdue more than 14 days.'}
];
export const DEMOS = [
 {id:'clean',title:'The everyday order',subtitle:'English text · approval',format:'text',language:'en',customerId:'C002',text:'Please send 3 boxes of Maggi Masala 70g box of 12 and 10 packets of Tata Salt 1kg. Delivery on 2026-12-09.',expected:'awaiting_approval',description:'A clean order becomes a priced draft. Stock changes only after approval.'},
 {id:'messy',title:'“Maggi 12 wala box”',subtitle:'Hindi / Hinglish text · messy match',format:'text',language:'hi',customerId:'C001',text:'भैया Maggi 12 वाला box 2 carton और Parle G 100g के 5 packet भेजना। डिलीवरी 2026-12-09 को।',expected:'awaiting_approval',description:'A colloquial reference resolves to the 70g SKU using SIE and a documented catalogue alias.'},
 {id:'unclear',title:'Which Parle-G?',subtitle:'Hindi order image · clarification',format:'image',language:'hi',customerId:'C001',file:'unclear-order.png',expected:'needs_clarification',description:'The order omits the pack size. The agent asks instead of guessing.'},
 {id:'credit',title:'A relationship, a credit rule',subtitle:'Hindi order image · policy hold',format:'image',language:'hi',customerId:'C003',file:'credit-order.png',expected:'held',description:'The agent extracts the order but holds it because an invoice is 24 days overdue.'},
 {id:'stock',title:'Only eight bags left',subtitle:'English PDF · partial fulfilment',format:'pdf',language:'en',customerId:'C002',file:'purchase-order.pdf',expected:'awaiting_approval',description:'A 12-bag request becomes an 8-bag proposal and a 4-bag backorder, requiring approval.'}
];
export function initialState(){return {catalogue:structuredClone(CATALOGUE),customers:structuredClone(CUSTOMERS)};}
export const RULES = {maxOverdueDays:14,minSimilarity:0.48,minMargin:0.055,currency:'INR',approvalRequired:true};
