import {cents,accountQuestion,key,clock,minutes,hh,uid,initial,plan,normalize,parse,display,remember,grocery,command} from './core.js'

const $=q=>document.querySelector(q),e=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let token=localStorage.vytlKey||'',s,rev,ai,mb,page=0,date=key(),offset=0,now,blocks,rest,saveChain=Promise.resolve(),blocked=false
const dialog=$('#modal'),voices=window.SpeechRecognition||window.webkitSpeechRecognition
let handlers=[],notice
const on=f=>{handlers.push(f);return handlers.length-1}
const btn=(label,f,c='',title='')=>`<button type="button" class="${c}" data-act="${on(f)}" ${title?`aria-label="${e(title)}"`:''}>${label}</button>`
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-act]');if(b)handlers[b.dataset.act]?.()})
function toast(t){clearTimeout(notice);$('#notice').textContent=t;notice=setTimeout(()=>$('#notice').textContent='',3800)}
async function api(url,data){
 const r=await fetch(url,{headers:{'X-Key':token,'Content-Type':'application/json'},method:data?'POST':'GET',body:data?JSON.stringify(data):undefined})
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}
const field=(name,title,v='',type='text',extra='required')=>`<label>${title}<input type="${type}" value="${e(v)}" name="${name}" ${extra}></label>`
function modal(title,h,submit,label='Opslaan',lock=false){
 dialog.innerHTML=`<div class="line"><h2>${title}</h2>${lock?'':btn('✕',()=>dialog.close(),'','Sluiten')}</div><form>${h}<p id="err"></p>${submit?`<button class="solid">${label}</button>`:''}</form>`
 dialog.oncancel=ev=>{if(lock)ev.preventDefault()}
 if(!dialog.open)dialog.showModal()
 dialog.querySelector('form').onsubmit=async ev=>{ev.preventDefault();if(!submit)return;const b=ev.target.querySelector('.solid');try{if(b)b.disabled=true;const res=await submit(Object.fromEntries(new FormData(ev.target)));if(res!==false)dialog.close()}catch(err){$('#err').textContent=err.message}finally{if(b)b.disabled=false}}
}
async function load(){
 const r=await api('/state');s=r.data||initial();rev=r.rev;ai=r.ai;mb=r.mb
 localStorage.vytlKey=token;status("Praat met me")
 $('main').hidden=false;render();$('#reply').textContent=s.chat.at(-1)?.text||'Vraag wat je nu kunt doen of vertel me wat je in huis wilt halen.'
 $('#suggest').innerHTML=['Wat nu?','Ik zit vast','Mijn lijst'].map((l,i)=>btn(l,()=>talk([l,l,'Wat staat er op mijn lijst?'][i]))).join('')
 if(!r.data)save()
}
function save(){
 if(blocked)return
 const data=structuredClone(s)
 saveChain=saveChain.then(async()=>{
 if(blocked)return
 try{rev=(await api('/state',{rev,data})).rev}catch(err){
 blocked=true;stop();modal('Synchronisatie gepauzeerd',`<p>${err.message==='409'?'Een ander apparaat heeft de planning gewijzigd.':'Opslaan mislukt.'} Vernieuw om de serverversie op te halen. Lokale wijzigingen gaan dan verloren.</p>${btn('Lokale kopie downloaden',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(s)]));a.download='vytl-kopie.json';a.click()})}`,()=>location.reload(),'Vernieuwen',true)}
 })
}
function change(){save();render()}
function login(){modal('VYTL · Testomgeving',`<p>Voer je persoonlijke testcode in op een eigen apparaat. Je testgegevens staan los van je bestaande VYTL.</p>${field('code','Toegangscode','','password','required autocomplete="current-password"')}<small>Spraak gebruikt de spraakdienst van je browser. Je kunt ook typen.</small>`,async v=>{token=v.code.trim();try{await load()}catch{throw Error('Controleer je code en verbinding.')}},'Open VYTL',true)}
function dateShift(n){const d=new Date(key()+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return key(d)}
function render(){
 date=dateShift(offset);({blocks,rest}=plan(s,date));const m=minutes(clock(new Date()));now=blocks.find(b=>b.start<=m&&b.end>m&&!b.done)||blocks.find(b=>b.start>m&&!b.done)
 $('main').className=page?'compact':''
 $('#nav').innerHTML=['Vandaag','Taken','Boodschappen','Geld'].map((l,i)=>btn(l,()=>{page=i;offset=0;render();window.scrollTo(0,0)},page===i?'active':'')).join('')
 $('#view').innerHTML=[today,tasks,shopping,finance][page]()
}
const card=html=>html?`<div class="card">${html}</div>`:''
const check=(done,f)=>btn(done?'✓':'',f,'check',done?'Heropenen':'Afvinken')
const row=(title,sub,f,end='',first='',done=false)=>`<div class="row ${done?'done':''}">${first}${f?btn(e(title)+`<small>${e(sub)}</small>`,f,'grow'):`<div class="grow">${e(title)}<small>${e(sub)}</small></div>`}${end}</div>`
function finish(b){if(b.task){b.task.done=b.done?'':date;b.task.scheduled=date}else s.checks[date+b.id]=!b.done;change()}
function blockRow(b){return row(b.title,b.task?.project||'',b.task?()=>task(b.task):null,`<span class="time">${hh(b.start)} – ${hh(b.end)}</span>`,check(b.done,()=>finish(b)),b.done)}
function today(){
 const fmt=new Date(date+'T12:00Z').toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long'})
 const past=offset?[]:blocks.filter(b=>b.end<=minutes(clock(new Date()))||b.done)
 const next=offset?blocks:blocks.filter(b=>!past.includes(b)&&b!==now)
 return `<div class="line"><div class="eyebrow">${fmt}</div>${btn(offset?'Vandaag':'Morgen →',()=>{offset=1-offset;render()},'chip')}</div><h1>${offset?'Morgen':'Jouw dag'}</h1>${!offset&&now?`<div class="now"><div class="eyebrow">${now.start>minutes(clock(new Date()))?'Straks':'Nu'} · ${hh(now.start)} – ${hh(now.end)}</div><h2>${e(now.title)}</h2><div class="line">${btn('✓ Afgerond',()=>finish(now),'solid')}${btn('Ik zit vast',()=>talk('Ik zit vast'))}</div></div>`:!offset?'<p>Je dag zit erop. Morgen staat al klaar.</p>':''}
 <div class="line"><b>${offset?'Planning':'Hierna'}</b>${btn('＋ Taak',()=>task(), 'chip')}</div>${card(next.map(blockRow).join(''))}
 ${past.length?`<details><summary>Eerder en afgerond · ${past.length}</summary>${card(past.map(blockRow).join(''))}</details>`:''}
 ${rest.length?`<details><summary>Buiten de planning · ${rest.length}</summary><p>Maximaal drie taken per werkdag. Open taken blijven beschikbaar.</p>${card(rest.map(t=>row(t.name,t.min+' min',()=>task(t))).join(''))}</details>`:''}
 ${btn('Dagritme aanpassen',routine,'chip')}`
}
function routine(){
 modal('Dagritme',`<p>Elk blok loopt tot de volgende starttijd. Je open taken vullen de twee werkblokken.</p>`+s.routine.map(([a,b,label],i)=>field('a'+i,e(label),a,'time')).join('')+field('end','Einde dag',s.routine.at(-1)[1],'time')+`<label><input type="checkbox" name="weekend" ${s.weekend?'checked':''}>Ook werken in het weekend</label>`,v=>{
 const times=[...s.routine.map((_,i)=>v['a'+i]),v.end];if(times.some((t,i)=>i&&t<=times[i-1]))throw Error('Controleer de volgorde van de tijden.')
 s.routine=s.routine.map((r,i)=>[times[i],times[i+1],r[2]]);s.weekend=!!v.weekend;change()})
}
function stamp(){return {created:key(),after:Math.ceil(minutes(clock(new Date()))/5)*5}}
function task(t){
 modal(t?'Taak wijzigen':'Taak toevoegen',field('name','Wat wil je doen?',t?.name)+field('project','Project of bedrijf',t?.project||'Persoonlijk')+field('date','Vanaf',t?.date||date,'date')+field('min','Minuten',t?.min||30,'number','min="1" max="180" required')+`<label><input type="checkbox" name="priority" ${t?.priority?'checked':''}>Voorrang geven</label>`+(t?btn('Verwijderen',()=>{s.tasks=s.tasks.filter(o=>o!==t);dialog.close();change()},'remove'):''),v=>{
 if(!v.name.trim())throw Error('Geef je taak een naam.')
 let x={...v,priority:!!v.priority,min:+v.min};if(t)Object.assign(t,x);else s.tasks.push({...x,...stamp(),id:uid()});change()})
}
function tasks(){
 return `<div class="line"><h1>Taken</h1>${btn('＋ Taak',()=>task(),'solid')}</div><p>Per werkdag plan ik maximaal drie taken. Taken met voorrang gaan eerst.</p>`+(Object.entries(Object.groupBy(s.tasks,t=>t.project)).map(([g,arr])=>`<h3>${e(g)}</h3>`+card(arr.map(t=>row((t.priority?'★ ':'')+t.name,t.min+' min · '+t.date,()=>task(t),'',check(t.done,()=>{t.done=t.done?'':key();change()}),!!t.done)).join(''))).join('')||'<div class="now">Zeg “Plan offerte schrijven voor morgen, 30 minuten”.</div>')
}


function editItem(x){
 modal(x?'Boodschap wijzigen':'Boodschappen toevoegen',field('name',x?'Hoeveelheid en product':'Producten, gescheiden door komma’s',x?display(x):'')+field('shop','Winkel · leeg voor automatische keuze',x?.shop==='Nog kiezen'?'':x?.shop||'','text','')+(x?btn('Verwijderen',()=>{s.list=s.list.filter(o=>o!==x);dialog.close();change()},'remove'):''),
 v=>{if(!v.name.trim())throw Error('Vul een product in.');if(x)s.list=s.list.filter(o=>o!==x);for(let n of v.name.split(/,(?!\d)/))grocery(s,n,normalize(v.shop));change()})
}
function recipe(r){
 modal('Recept',field('name','Gerecht',r?.name)+field('portions','Aantal personen',r?.portions||2,'number','min="1" max="30" required')+`<label>Ingrediënten · één per regel<textarea name="items" rows="7" required>${e(r?.items.join('\n'))}</textarea></label>`+(r?btn('Verwijderen',()=>{s.recipes=s.recipes.filter(o=>o!==r);dialog.close();change()},'remove'):''),v=>{
 const entry={name:v.name.trim(),portions:+v.portions,items:v.items.split('\n').map(l=>l.trim()).filter(Boolean)}
 if(!entry.items.length||!entry.name)throw Error('Vul het recept in.')
 if(r)Object.assign(r,entry);else s.recipes.push(entry);change()})
}
function addRecipe(r){
 modal(e(r.name),field('people','Personen',r.portions,'number','min="1" max="30" required')+`<p>Vink uit wat je al hebt. Controleer zelf ingrediënten en allergenen.</p>`+r.items.map((x,i)=>`<label><input type="checkbox" checked name="i${i}">${e(x)}</label>`).join(''),v=>{
 r.items.forEach((x,i)=>{if(v['i'+i])grocery(s,x,'',+v.people/r.portions)});page=2;change();toast('Boodschappen bijgewerkt')},'Op mijn lijst')
}
const shops=()=>Object.entries(Object.groupBy(s.list.filter(x=>!x.done),x=>x.shop))
function shopping(){
 const bought=s.list.filter(x=>x.done)
 const item=x=>row(display(x),'',()=>editItem(x),'',check(x.done,()=>{x.done=!x.done;change()}),x.done)
 return `<div class="line"><h1>Boodschappen</h1>${btn('＋ Product',()=>editItem(),'solid')}</div><p>Zeg “Zet melk en twee bananen op mijn lijst bij Jumbo”. Ik onthoud je winkel per product.</p>`+
 shops().map(([shop,items])=>`<div class="line"><h3 style="text-transform:capitalize">${e(shop)}</h3>${btn('Kopieer lijst',async()=>{try{await navigator.clipboard.writeText(items.map(display).join('\n'));toast('Lijst gekopieerd')}catch{toast('Kopiëren lukt hier niet.')}},'chip')}</div>`+card(items.map(item).join(''))).join('')+
 (bought.length?`<details><summary>Gekocht · ${bought.length}</summary>${card(bought.map(item).join(''))}</details>`:'')+`<div class="line"><h3>Recepten</h3>${btn('＋ Recept',()=>recipe(),'chip')}</div>`+card(s.recipes.map(r=>row(r.name,r.portions+' personen · '+r.items.length+' ingrediënten',()=>recipe(r),btn('Op lijst',()=>addRecipe(r),'chip'))).join(''))
}
let moneyData
const euro=n=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(n/100)
const accounts={
 own:['Persoonlijke rekening','Nog te betalen deze maand','Eigen bestedingsruimte'],
 shared:['Gezamenlijke rekening','Nog te betalen voor het huishouden','Huishoudgeld over'],
 save:['Spaarrekening','Spaardoel','Nog te sparen']
}
const balances={}
function detail(k){
 const a=balances[k]
 if(!a)return 'Nog geen testsaldo'
 if(a.reserve==null)return 'Handmatig ingevuld'
 const diff=a.balance-a.reserve
 if(k==='save')return diff>=0?'Spaardoel bereikt':accounts[k][2]+' · '+euro(-diff)
 return (diff<0?'Tekort':accounts[k][2])+' · '+euro(Math.abs(diff))
}
function editAccount(k){
 const a=balances[k],fmt=n=>n==null?'':(n/100).toFixed(2).replace('.',',')
 const input=(key,title,val)=>field(key,title,fmt(val),'text','inputmode="decimal" placeholder="0,00" autocomplete="off"')
 modal(accounts[k][0],'<p>Gebruik testbedragen. Deze invoer blijft alleen op dit scherm tot je de pagina vernieuwt.</p>'+input('balance','Saldo in euro',a?.balance)+input('reserve',accounts[k][1]+' (optioneel)',a?.reserve)+(a?btn('Bedragen wissen',()=>{delete balances[k];clearMoney();dialog.close()},'remove'):''),v=>{
 const balance=cents(v.balance),reserve=cents(v.reserve)
 if(balance==null)throw Error('Vul een saldo in.')
 if(reserve!=null&&reserve<0)throw Error('Vul een positief bedrag in of laat het tweede veld leeg.')
 balances[k]={balance,reserve};clearMoney()
 },'Toepassen')
}
function clearMoney(){
 stop();$('#reply').textContent='Vraag me naar je persoonlijke rekening, huishoudgeld of spaargeld.';$('#follow').innerHTML='';render()
}
function financeReply(k){
 const x=balances[k]
 if(!x)return 'Er is nog geen testsaldo voor je '+accounts[k][0].toLowerCase()+'. Vul dit in bij Geld.'
 return accounts[k][0]+', testsaldo '+euro(x.balance)+'. '+(x.reserve==null?'':detail(k)+'.')
}
function finance(){
 const personal=Object.keys(accounts).map(k=>row(accounts[k][0],detail(k),()=>editAccount(k),btn(balances[k]?euro(balances[k].balance):'Invullen',()=>editAccount(k),'chip','Bewerk '+accounts[k][0]))).join('')
 return '<h1>Geld</h1><div class="line"><h2>ING · Privé</h2><small>Niet gekoppeld</small></div>'+card(personal)+
 '<p>Alleen testbedragen. Je eigen bestedingsruimte is je persoonlijke saldo min de opgegeven kosten. Gezamenlijk geld en spaargeld blijven apart.</p><h3>Zakelijk</h3>'+
 `<div class="now"><h2>Moneybird</h2>${mb?`<p>Alleen lezen. Bekijk de rekeningen uit je administratie en het aantal mutaties van deze maand.</p>${btn('Vernieuwen',async()=>{try{moneyData=await api('/money',{});render()}catch{toast('Controleer je Moneybird-toegang.')}},'solid')}`:'<p>Nog niet gekoppeld. Hier komen je zakelijke rekeningen en het aantal mutaties per maand.</p>'}</div>`+(moneyData?card(moneyData.accounts.map(([n,c])=>row(n,c)).join(''))+`<p>${moneyData.count} mutaties deze maand in de API-respons.</p>`:'')
}
function options(){
 modal('Instellingen',`<p>Testomgeving · ${ai?'AI-coach beschikbaar':'Basiscoach met vaste opdrachten. Voor vrije gesprekken is OPENAI_API_KEY nodig in Railway.'}</p>`+field('shop','Standaardwinkel',s.defaultShop==='Nog kiezen'?'':s.defaultShop,'text','placeholder="Vraag per product"')+`<label><input name="listen" type="checkbox" ${s.single?'':'checked'}>Na antwoord weer luisteren</label><p>Bij live gesprekken gaan je audio en opgevraagde VYTL-gegevens naar OpenAI. ${ai?'Bij vrije vragen gaan de laatste berichten en huidige taak naar OpenAI.':''}</p>${btn('Gesprek wissen',()=>{s.chat=[];$('#reply').textContent='';$('#follow').innerHTML='';change();dialog.close()})}${btn('Uitloggen',()=>{delete localStorage.vytlKey;location.reload()})}`,v=>{s.single=!v.listen;s.defaultShop=normalize(v.shop)||'Nog kiezen';change()})
}
$('#options').onclick=options
let proposed
function answer(input){
 let q=normalize(input)
 if(/^(wat nu|wat (moet|kan) ik|wat is (nu|mijn volgende)|waar begin)/.test(q))return now?`Je volgende stap is ${now.title}. Je hebt tot ${hh(now.end)}.`:'Je planning is klaar voor vandaag.'
 if(/(dagplanning|planning van|plan mijn dag|hoe ziet .*dag)/.test(q))return blocks.filter(b=>!b.done&&b.end>minutes(clock(new Date()))).slice(0,4).map(b=>hh(b.start)+' '+b.title).join('. ')||'Je dag is afgerond.'
 if(/^(klaar|afgerond|taak klaar|ik ben klaar|vink dit af)$/.test(q)&&now){let name=now.title;finish(now);return name+' is afgerond. '+answer('wat nu')}
 if(/^(ik zit vast|ik heb geen zin)/.test(q)&&!ai)return now?`Maak ${now.title} kleiner. Kies één stap die binnen twee minuten kan. Wat is het eerste dat je nodig hebt?`:'Neem nu even rust. Je dag is klaar.'
 if(/^(wat|welke|lees|toon|hoeveel)/.test(q)&&/(lijst|boodschappen)/.test(q)){page=2;return shops().map(([k,a])=>k+' — '+a.map(display).join(', ')).join('. ')||'Je lijst is leeg.'}
 if(proposed&&/^(ja|doe maar|akkoord)/.test(q)){proposed.forEach(x=>grocery(s,x));proposed=null;page=2;return 'De ingrediënten staan op je lijst.'}
 proposed=null
 const rec=s.recipes.find(r=>q.includes(normalize(r.name)))
 if(rec&&/lijst|boodschappen|recept|koken|ingrediënten/.test(q)){
 let people=Number(q.match(/(\d+) personen/)?.[1]||rec.portions)
 if(people<1||people>30)return 'Kies tussen 1 en 30 personen.'
 rec.items.forEach(x=>grocery(s,x,'',people/rec.portions));page=2;return `Ingrediënten voor ${rec.name} voor ${people} personen toegevoegd.`
 }
 if(/^(plan |taak |maak een taak |herinner me )/.test(q)&&!q.includes('boodschappen')){
 const min=Number(q.match(/(\d+)\s*min/)?.[1]||30),name=q.replace(/^(plan |taak |maak een taak |herinner me )/,'').replace(/(voor )?(morgen|vandaag)|\d+\s*min(uten)?|,| in$/g,'').trim()
 if(!name||min>180||min<1)return 'Noem de taak en een duur van 1 tot 180 minuten.'
 let t={...stamp(),name,id:uid(),date:dateShift(q.includes('morgen')?1:0),min,priority:false,project:'Inbox'};s.tasks.push(t)
 const b=plan(s,t.date).blocks.find(b=>b.task===t)
 return b&&(t.date!==key()||b.start>=minutes(clock(new Date())))?`${name} staat ${q.includes('morgen')?'morgen':'vandaag'} om ${hh(b.start)} gepland.`:`${name} staat op je takenlijst. Ik neem hem mee in de volgende dagplanning.`
 }
 const cmd=command(input)
 if(cmd?.pref){const p=parse(cmd.pref);if(p){remember(s,p.id,cmd.shop);return `Ik onthoud ${cmd.shop} voor ${p.name}.`}}
 if(cmd?.items?.length){
 page=2
 if(cmd.remove){let n=s.list.length,ids=cmd.items.map(i=>parse(i)?.id);s.list=s.list.filter(x=>x.done||!ids.includes(x.id));return n===s.list.length?'Dat artikel stond niet op de lijst.':'Van je lijst gehaald.'}
 const added=cmd.items.map(x=>[x,grocery(s,x,cmd.shop)]).filter(x=>x[1])
 return added.length?added.map(([x,store])=>x+(store==='Nog kiezen'?'':' bij '+store)).join(', ')+' toegevoegd.'+(added.some(x=>x[1]==='Nog kiezen')?' Waar koop je '+added.find(x=>x[1]==='Nog kiezen')[0]+'?':''):'Welk product bedoel je?'
 }
 let unknown=s.list.find(x=>!x.done&&x.shop==='Nog kiezen')
 if(unknown&&(/^(bij |jumbo|lidl|aldi|plus|albert heijn|ah$)/.test(q))){let shop=q.replace(/^bij (de )?/,'');remember(s,unknown.id,shop);let next=s.list.find(x=>!x.done&&x.shop==='Nog kiezen');return `Ik onthoud ${shop} voor ${unknown.name}.`+(next?' En waar koop je '+next.name+'?':'')}
}


let active=false,recognition,busy=false,turn=0
let live=null
async function startRealtime(){
 const call=live={audio:new Audio(),abort:new AbortController()}
 const current=()=>live===call
 active=true;turn++;proposed=null
 $('#follow').innerHTML=''
 $('#reply').textContent='Je praat met de AI-coach van OpenAI. Tik nogmaals om te stoppen.'
 status('Microfoon starten…')
 function fail(message){
  if(!current())return
  stop();status('Opnieuw proberen?');$('#reply').textContent=message
 }
 function timeout(ms,message){
  clearTimeout(call.timer)
  call.timer=setTimeout(()=>fail(message),ms)
 }
 const idle=()=>timeout(90000,'Het gesprek is na 90 seconden stilte gestopt.')
 try{
  if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return fail('Deze browser ondersteunt geen live audio. Gebruik het tekstvak.')
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
  if(!current()){stream.getTracks().forEach(t=>t.stop());return}
  call.stream=stream
  status('Verbinden…')
  timeout(25000,'Verbinding met de coach duurt te lang. Probeer opnieuw.')
  const pc=call.pc=new RTCPeerConnection()
  const track=stream.getAudioTracks()[0]
  track.onended=()=>fail('De microfoon is losgekoppeld.')
  pc.addTrack(track,stream)
  pc.ontrack=ev=>{
   if(!current())return
   call.audio.srcObject=ev.streams[0]||new MediaStream([ev.track])
   call.audio.play().catch(()=>fail('Sta geluidsweergave toe in Arc en probeer opnieuw.'))
  }
  pc.onconnectionstatechange=()=>{
   if(['failed','disconnected','closed'].includes(pc.connectionState))fail('De audioverbinding is verbroken. Tik om opnieuw te verbinden.')
  }
  const dc=pc.createDataChannel('oai-events')
  dc.onclose=dc.onerror=()=>fail('De verbinding met de coach is gesloten.')
  const send=data=>dc.send(JSON.stringify(data))
  const handled=new Set()
  dc.onmessage=async({data})=>{
   if(!current())return
   try{
    const event=JSON.parse(data)
    idle()
    switch(event.type){
     case 'session.created':status('Ik luister…');break
     case 'input_audio_buffer.speech_started':status('Ik luister…');break
     case 'input_audio_buffer.speech_stopped':status('Even denken…');break
     case 'output_audio_buffer.started':status('Ik antwoord…');break
     case 'response.output_audio_transcript.delta':
      if(call.item!==event.item_id){call.item=event.item_id;$('#reply').textContent=''}
      $('#reply').textContent+=event.delta
      $('#reply').scrollTop=$('#reply').scrollHeight
      break
     case 'output_audio_buffer.stopped':
      if(s.single)stop();else status('Ik luister…')
      break
     case 'error':return fail('OpenAI kon het gesprek niet voortzetten. Probeer opnieuw.')
     case 'response.done':{
      const response=event.response
      if(response.status==='failed')return fail('OpenAI kon geen antwoord geven. Controleer je API-tegoed en toegang tot Realtime.')
      if(response.status!=='completed')return
      const calls=response.output.filter(x=>x.type==='function_call'&&!handled.has(x.call_id))
      if(!calls.length)return
      for(const action of calls){
       if(!current()||blocked)return
       handled.add(action.call_id)
       let result='Opdracht niet herkend. Vraag om verduidelijking.'
       const input=JSON.parse(action.arguments).opdracht
       if(action.name==='vytl'&&typeof input==='string'&&input.length<=700&&!accountQuestion(input)){
        offset=0;render()
        result=answer(input)||result
        change();await saveChain
       }
       if(!current()||blocked)return
       send({type:'conversation.item.create',item:{type:'function_call_output',call_id:action.call_id,output:result}})
      }
      send({type:'response.create'})
     }
    }
   }catch{fail('De coach kon je opdracht niet verwerken. Controleer je lijst of planning.')}
  }
  await pc.setLocalDescription(await pc.createOffer())
  if(!current())return
  const r=await fetch('/realtime',{method:'POST',headers:{'X-Key':token,'Content-Type':'application/json'},body:JSON.stringify({sdp:pc.localDescription.sdp}),signal:call.abort.signal})
  const result=await r.json()
  if(!current())return
  if(!r.ok)return fail(result.reason==='quota'?'Controleer je OpenAI API-tegoed.':r.status===429?'Te veel aanvragen. Probeer het over een minuut opnieuw.':result.reason==='openai'?'OpenAI weigerde de verbinding. Controleer de API-sleutel en toegang tot Realtime.':r.status===401?'Log opnieuw in bij VYTL.':'De coach is tijdelijk niet bereikbaar.')
  await pc.setRemoteDescription({type:'answer',sdp:result.sdp})
 }catch(err){
  fail(({NotAllowedError:'Geef deze site in Arc toegang tot de microfoon. Controleer ook Systeeminstellingen → Privacy en beveiliging → Microfoon → Arc.',NotFoundError:'Geen microfoon gevonden.',NotReadableError:'De microfoon is niet beschikbaar. Controleer je invoerapparaat.'})[err.name]||'Live audio kon niet starten. Controleer je verbinding en probeer opnieuw.')
 }
}
function closeRealtime(){
 const call=live
 live=null
 if(!call)return
 clearTimeout(call.timer);call.abort.abort()
 call.stream?.getTracks().forEach(t=>t.stop())
 call.pc?.close();call.audio.pause();call.audio.srcObject=null
}
window.addEventListener('pagehide',stop)
function voiceHelp(reason,followup=false){
 stop()
 if(followup&&['no-speech','end','aborted'].includes(reason)){status('Verder praten?');return}
 const hints={
 'not-allowed':'Geef VYTL toegang tot de microfoon in je browser en controleer de microfoonrechten van je apparaat.',
 'service-not-allowed':'Je browser staat de spraakdienst niet toe. Probeer dicteren via je toetsenbord.',
 'audio-capture':'Geen microfoonsignaal. Controleer je invoerapparaat en sluit andere opname-apps.',
 'network':'De spraakdienst van je browser is niet bereikbaar. Controleer je verbinding of gebruik toetsenborddicteren.',
 'language-not-supported':'Deze browser ondersteunt geen Nederlandse spraakherkenning. Gebruik toetsenborddicteren.',
 'no-speech':'Geen spraak gehoord. Wacht tot je “Ik luister” ziet en spreek dan.',
 'unsupported':'Deze browser heeft geen spraakherkenning. Dicteer via je toetsenbord in het tekstvak.',
 'end':'De spraakdienst stopte zonder tekst. Probeer opnieuw of dicteer in het tekstvak.'
 }
 status('Spraak gepauzeerd')
 $('#reply').textContent=hints[reason]||'Spraak gestopt ('+reason+'). Tik om opnieuw te beginnen.'
 $('#follow').innerHTML=btn('Opnieuw',()=>$('#speak').click(),'chip')+btn('Tekst invoeren',()=>$('#say input').focus(),'chip')
}
function status(msg){$('#prompt').textContent=msg;$('#status').textContent=active?'TIK OM TE STOPPEN':ai?'OPENAI · REALTIME':'BASISCOACH';$('#speak').classList.toggle('live',active);$('#speak').ariaLabel=active?'Stop gesprek':'Praat met je coach'}
function stop(){closeRealtime();turn++;active=false;recognition?.abort();recognition=null;window.speechSynthesis?.cancel();status('Praat met me')}
function listen(followup=false){
 if(!active)return
 const id=turn
 try{
 const r=recognition=new voices();r.lang='nl-NL';r.continuous=false;r.interimResults=false
 let heard=false
 r.onstart=()=>{if(turn===id)status('Ik luister…')}
 r.onresult=ev=>{if(turn!==id||heard)return;heard=true;r.stop();talk(ev.results[0][0].transcript)}
 r.onerror=ev=>{if(turn!==id||heard)return;voiceHelp(ev.error,followup)}
 r.onend=()=>{if(!heard&&turn===id)voiceHelp('end',followup)}
 r.start()
 }catch(err){voiceHelp(err.name,followup)}
}
function speak(text,id){
 if(!active||id!==turn)return
 if(!window.speechSynthesis){stop();return}
 status('Ik antwoord…')
 const u=new SpeechSynthesisUtterance(text);u.lang='nl-NL';u.rate=1.07
 u.onend=()=>{if(id===turn){if(s.single||dialog.open)stop();else setTimeout(()=>{if(turn===id)listen(true)},600)}}
 u.onerror=()=>{if(id===turn)stop()}
 speechSynthesis.speak(u)
}
async function talk(input){
 if(live)stop()
 if(busy||!input.trim()||blocked)return
 if(/^(stop|stop gesprek|dank je wel)$/.test(normalize(input))){stop();return}
 busy=true;const id=turn;offset=0;render();status('Even denken…')
 $('#reply').textContent=input;$('#follow').innerHTML=''
 const account=accountQuestion(input)
 if(account){
  proposed=null;page=3;render();busy=false
  const result=financeReply(account)
  $('#reply').textContent=result;status('Praat met me');speak(result,id);return
 }
 s.chat.push({role:'user',text:input});s.chat=s.chat.slice(-12)
 let reply
 try{
 reply=answer(input)
 if(!reply&&ai){
 const r=await api('/coach',{chat:s.chat,nu:now?.title,planning:blocks.filter(b=>!b.done).map(b=>[hh(b.start),b.title])})
 reply=r.answer
 if(r.items.length){proposed=r.items;reply+='\n'+proposed.join(', ')+'. Toevoegen?';$('#follow').innerHTML=btn('Ja, toevoegen',()=>talk('ja'),'chip')}
 }
 if(!reply)reply='Ik kan je dag voorlezen, taken plannen en boodschappen bijhouden. Probeer “Zet rijst op mijn lijst bij Lidl”. Voor vrije gesprekken is de AI-koppeling nodig.'
 }catch{reply='De coach is even niet bereikbaar. Probeer “Wat nu?” of een opdracht voor je boodschappen.'}
 s.chat.push({role:'assistant',text:reply});change();busy=false
 $('#reply').textContent=reply;$('#reply').scrollTop=0;status('Praat met me');speak(reply,id)
}
$('#say').onsubmit=ev=>{ev.preventDefault();if(busy)return;stop();const el=$('#say input');talk(el.value);el.value=''}
$('#speak').onclick=()=>{if(active)return stop();if(busy||blocked)return;if(ai)return startRealtime();if(!voices)return voiceHelp('unsupported');if(!busy){active=true;turn++;listen()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else if(s&&!busy&&!dialog.open)render()})
setInterval(()=>{if(s&&!dialog.open&&!document.hidden&&!busy)render()},60000)
if(token)load().catch(login);else login()

