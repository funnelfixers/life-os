export const key=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam'}).format(d)
export const clock=d=>new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d)
export const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5))
export const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
export const uid=()=>crypto.randomUUID()
export const initial=()=>({tasks:[],list:[],prefs:{},defaultShop:'Nog kiezen',checks:{},recipes:[
 {name:'Zalm teriyaki',portions:2,items:['300 g zalmfilet','150 g rijst','400 g broccoli','2 el teriyakisaus']},
 {name:'Rijst met kip',portions:2,items:['300 g kippendijen','150 g rijst','1 paprika','200 g broccoli']},
 {name:'Orzo met garnalen',portions:2,items:['160 g orzo','250 g garnalen','200 g spinazie','1 citroen','2 tenen knoflook']}],
 routine:[['07:30','09:00','Ochtendroutine'],['09:00','12:00','Deep work'],['12:00','12:30','Lunch'],['12:30','13:00','Vrij'],['13:00','14:30','Training & douchen'],['14:30','16:30','Lichte taken'],['16:30','17:00','Dag afsluiten'],['17:00','20:00','Gezin & koken'],['20:00','21:30','Vrije tijd']],
 chat:[],weekend:false})
export function plan(s,date){
 const weekend=[0,6].includes(new Date(date+'T12:00Z').getUTCDay())&&!s.weekend
 const ordered=s.tasks.filter(t=>t.date<=date&&(!t.done||t.done===date)).sort((a,b)=>Number(b.priority)-Number(a.priority)||a.date.localeCompare(b.date))
 let pool=ordered.filter(t=>!t.done||t.scheduled===date),blocks=[],used=0
 s.routine.forEach(([a,b,label],i)=>{
 let start=minutes(a),end=minutes(b)
 const add=(title,finish,id,task)=>{if(start<finish)blocks.push({title,start,end:finish,id,task,done:task?!!task.done:!!s.checks[date+id]});start=finish}
 if([1,5].includes(i)){
 if(weekend)label='Vrije tijd'
 else while(used<3){
 const earliest=t=>Math.max(start,t.created===date?t.after||0:0)
 const n=pool.findIndex(t=>t.min<=end-earliest(t))
 if(n<0)break
 const t=pool.splice(n,1)[0];if(earliest(t)>start)add(label,earliest(t),'p'+i+t.id);used++;add(t.name,start+t.min,t.id,t)
 }}
 add(label,end,'r'+i)
 })
 return {blocks,rest:pool.filter(t=>!t.done)}
}
export function normalize(x){return x.toLowerCase().trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ')}
const nums={een:1,twee:2,drie:3,vier:4,vijf:5,zes:6,zeven:7,acht:8,negen:9,tien:10}
export function parse(raw){
 let x=normalize(raw).replace(/^(de|het) /,'').replace(/^(een|twee|drie|vier|vijf|zes|zeven|acht|negen|tien) /,(_,n)=>nums[n]+' ')
 const m=x.match(/^(?:(\d+(?:[.,]\d+)?)\s*(kg|kilogram|kilo|gram|g|ml|liter|l|el|tl|stuks?|pakken|pak|flessen|fles|tenen|teen|zakken|zak)?\s+|([0-9]+)(kg|ml|g|l)\s+)?(.+)$/)
 if(!m)return null
 let name=m[5].trim(),unit=m[2]||m[4]||'',qty=parseFloat((m[1]||m[3]||'1').replace(',','.'))
 if(['kg','kilo','kilogram','l','liter'].includes(unit)){qty*=1000;unit=['l','liter'].includes(unit)?'ml':'g'}
 unit=({gram:'g',stuks:'',stuk:'',pakken:'pak',flessen:'fles',tenen:'teen',zakken:'zak'})[unit]??unit
 let id=({'bananen':'banaan','appels':'appel','paprikas':'paprika',"paprika’s":'paprika','eieren':'ei','tomaten':'tomaat','citroenen':'citroen','komkommers':'komkommer'})[name]||name
 return {name,unit,qty,id}
}
export const display=x=>[+x.qty.toFixed(2),x.unit,x.name].filter(Boolean).join(' ')
export function remember(s,id,shop){s.prefs[id]=shop;s.list.filter(x=>x.id===id&&!x.done).forEach(x=>x.shop=shop)}
export function grocery(s,raw,shop='',factor=1){
 const p=parse(raw);if(!p||!p.qty||!Number.isFinite(p.qty))return
 if(shop)remember(s,p.id,shop)
 const store=shop||s.prefs[p.id]||s.defaultShop
 const x=s.list.find(x=>!x.done&&p.id===x.id&&p.unit===x.unit&&store===x.shop)
 if(x)x.qty+=p.qty*factor
 else s.list.push({...p,qty:p.qty*factor,shop:store,uid:uid()})
 return store
}
export function command(raw){
 let text=normalize(raw).replace(/^(hey |hé )?(coach|vytl)[, ]+/,'')
 const pref=text.match(/^(?:ik (?:koop|haal) |onthoud (?:dat ik )?)(.+?) (?:koop |haal )?(?:altijd )?bij (.+?)(?: koop| haal)?$/)
 if(pref)return {pref:pref[1],shop:pref[2].replace(/^de /,'')}
 if(/^(?:zet|voeg) .*(?:agenda|planning|takenlijst)/.test(text))return null
 if(!/boodschappen|boodschap|lijst|^(?:haal|koop|voeg|zet) /.test(text))return null
 if(/^(wat|welke|lees|toon|hoeveel)/.test(text))return null
 const remove=/^(verwijder|schrap|haal .* van )/.test(text)
 let a=text.replace(/^(?:wil je |kan je |kun je )?/,'').replace(/^(?:voeg|zet|haal|koop|verwijder|schrap|boodschappen|boodschap)[:, ]+/,'').replace(/(?:op|van|aan) (?:mijn |de |het |m'n )?(?:boodschappen\s*)?lijst(?:je)?/g,'').replace(/\b(?:toe|alsjeblieft|graag|zetten|toevoegen)\b/g,'').replace(/\s+/g,' ').trim()
 let shop=''
 a=a.replace(/^(?:bij|voor) (?:de )?(albert heijn|jumbo|lidl|aldi|plus|ah|markt|slager|bakker) /,(_,v)=>{shop=v;return ''})
 a=a.replace(/ bij (?:de )?(.+)$/,(_,v)=>{shop=v;return ''})
 return {items:a.split(/\s+en\s+|,(?!\d)/).map(v=>v.trim()).filter(Boolean),shop,remove}
}

export function cents(value) {
 const clean=value.trim().replace(/^€\s*/, '')
 if(!clean)return null
 if(!/^-?(?:\d{1,10}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$|^-?\d{1,10}\.\d{1,2}$/.test(clean))
   throw Error('Vul een bedrag in zoals 1.250,50.')
 const n=/\.\d{1,2}$/.test(clean)?clean:clean.replaceAll('.','').replace(',','.')
 return Math.round(Number(n)*100)
}
export function accountQuestion(q) {
 q=normalize(q)
 if(!/saldo|hoeveel|wat staat|wat heb|kan ik.*besteden/.test(q))return ''
 if(/spaarrekening|spaargeld|gespaard|spaardoel/.test(q))return 'save'
 if(/gezamenlijk|huishoudgeld|huishoudrekening|onze rekening/.test(q))return 'shared'
 if(/vrij te besteden|kan ik.*besteden|bestedingsruimte|persoonlijk|privérekening|priverekening|eigen rekening/.test(q))return 'own'
 return ''
}
