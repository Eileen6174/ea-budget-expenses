const Work=(()=>{
const root=byId('work'), uid=()=>crypto.randomUUID()
const pad=n=>String(n).padStart(2,'0')
const iso=d=>d.toISOString().slice(0,10)
const today=()=>{const d=new Date();return iso(new Date(+d-d.getTimezoneOffset()*60000))}
const shift=(date,n)=>iso(new Date(Date.parse(date)+86400000*n))
const weekday=date=>new Date(date).getUTCDay()
const move=(ym,n)=>{const d=new Date(ym+'-01');d.setUTCMonth(d.getUTCMonth()+n);return iso(d).slice(0,7)}
const last=ym=>shift(move(ym,1)+'-01',-1)
const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const months='January February March April May June July August September October November December'.split(' ')
const tabs=['Monthly Calendar','Task Settings','PIC Settings','Public Holiday Settings']
const themes=[
 ['Fresh beginnings','#fff2cd','#80581c','✧ ✦ ✧'],
 ['Festive rose','#ffe1e6','#a03750','❀'],
 ['Spring','#eee6ff','#705591','✿'],
 ['Easter garden','#f5e7fa','#80518d','🌷'],
 ['Kaamatan','#e3edda','#865828','🌾'],
 ['Tropical','#dcf4e6','#286750','🌿'],
 ['Sunshine','#fff6c2','#855b18','☀'],
 ['Merdeka','#daeaff','#ac3746','🇲🇾'],
 ['Malaysia Day','#e1edff','#72519e','🌺'],
 ['Autumn leaves','#ffead9','#984a32','🍂'],
 ['Quiet blue','#e2eaf0','#496680','◇'],
 ['Christmas','#dfefdf','#9d3740','🎄'],
 ['Plain','#edf1f5','#28435e','']
]
const art={'None':'','New Year':'🎆 ✨','Chinese New Year':'🏮 🍊','Hari Raya Aidilfitri':'🌙 ◈','Good Friday':'✝ ✧',Easter:'🥚 🌷','Labour Day':'💼',Kaamatan:'🌾','Hari Raya Haji':'☪ ✧',Merdeka:'🇲🇾','Malaysia Day':'🇲🇾 🌺',Deepavali:'🪔 ✨',Christmas:'🎄 🎁 ❄'}
let db,rev=0,busy=false,tab=0,ym=today().slice(0,7),person='',category='',status='',list=false
const monthTitle=()=>months[+ym.slice(5)-1]+' '+ym.slice(0,4)
const theme=()=>themes[db.preferences.theme==='Auto'?+ym.slice(5)-1:+db.preferences.theme]
function seed(){
 const pics=[{id:'EA',short:'EA',color:'#116594'},{id:'MM',short:'MM',color:'#a23e6d'}].map(p=>({...p,name:p.short,active:true}))
 const tasks=[],rules=[]
 WorkSeed.forEach(([day,name,pic,freq='Monthly'],seq)=>{
  const id=uid()
  tasks.push({id,name,pics:[pic],category:'General',seq,remarks:''})
  rules.push({id,series:id,day,freq,from:'2027-01-01',until:'',direction:-1,active:true})
 })
 return {pics,tasks,rules,occurrences:{},holidays:[],preferences:{theme:'Auto',animate:true,paper:'A4'}}
}
const holidays=d=>db.holidays.filter(h=>h.date===d||(h.yearly&&d>=h.date&&h.date.slice(5)===d.slice(5)))
const off=d=>!weekday(d)||holidays(d).some(h=>h.off)
function adjusted(d,n){
 for(let i=0;off(d);i++){
  if(i>3660)throw Error('No working day found. Check holidays.')
  d=shift(d,n)
 }
 return d
}
function matches(r,d){
 if(!r.active||d<r.from||r.until&&d>r.until)return false
 if(r.freq==='Once')return d===r.from
 if(r.freq==='Weekly')return weekday(d)===r.day
 if(r.freq==='Yearly'&&+d.slice(5,7)!==r.month)return false
 return +d.slice(8)===r.day||(+d.slice(8)<r.day&&shift(d,1).endsWith('-01'))
}
// Identity follows the nominal date even across a month boundary.
function generate(m){
 const begin=m+'-01',end=last(m)
 const a=shift(adjusted(shift(begin,-1),-1),1),b=shift(adjusted(shift(end,1),1),-1)
 for(let d=a;d<=b;d=shift(d,1)){
  for(const r of db.rules){
   if(!matches(r,d))continue
   const key=r.series+'_'+d
   if(db.occurrences[key])continue
   const t=db.tasks.find(t=>t.id===r.id)
   db.occurrences[key]={...t,key,source:d,date:adjusted(d,r.direction),direction:r.direction,done:false}
  }
 }
}
function revise(old,task,rule){
 if(old){
  const cutoff=old.freq==='Once'?old.from:rule.from
  if(cutoff<old.from||old.until&&cutoff>old.until)throw Error('Choose an effective date within this version.')
  for(const [key,o] of Object.entries(db.occurrences)){
   if(o.id===old.id&&o.source>=cutoff&&!o.custom&&!o.done&&!o.removed)delete db.occurrences[key]
  }
  if(cutoff===old.from)old.active=false
  else old.until=shift(cutoff,-1)
  old.archived=true
 }
 db.tasks.push(task)
 db.rules.push(rule)
}
const rpc=async records=>{
 if(session.expires_at<Date.now()/1000+90)await database('&select=revision','GET',undefined,'work_tasks')
 return api('/rest/v1/rpc/work_schedule','POST',{expected:rev,records},session.access_token)
}
async function load(){
 const row=await rpc(null)
 rev=row.revision||0
 if(!rev)return seed()
 const data={}
 for(const [k,v] of Object.entries(row)){
  if(k==='revision')continue
  const [iv,bytes]=v.split('.').map(unpack)
  data[k]=await openRecord({iv,data:bytes})
 }
 return data
}
async function transact(change,reload=false){
 if(busy)return
 busy=root.inert=true
 pending++
 const before=db,previous=ym
 try{
  if(reload)db=await load()
  else db=structuredClone(db)
  const original=JSON.stringify(db)
  change?.()
  generate(ym)
  if(!rev||JSON.stringify(db)!==original){
   const records={}
   for(const [k,v] of Object.entries(db)){
    const {iv,data}=await seal(v)
    records[k]=pack(iv)+'.'+pack(data)
   }
   rev=(await rpc(records)).revision
  }
  render()
 }catch(e){
  ym=previous
  db=reload?null:before
  if(db)render()
  else root.innerHTML='<button data-action="retry">Retry opening schedule</button>'
  alert('Work Schedule • '+e.message)
 }finally{pending--;busy=root.inert=false}
}
function start(){
 if(!db&&!busy){root.textContent='Opening work schedule…';return transact(null,true)}
 if(!busy)render()
}
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const options=(pairs,value)=>pairs.map(([k,label])=>'<option value="'+esc(k)+'" '+(String(k)===String(value)?'selected':'')+'>'+esc(label)+'</option>').join('')
const choices=arr=>arr.map(v=>[v,v])
const btn=(action,label,id='',active=false)=>'<button type="button" data-action="'+action+'" data-key="'+esc(id)+'" aria-pressed="'+active+'">'+label+'</button>'
const pick=(name,label,pairs,value)=>'<label>'+label+'<select name="'+name+'">'+options(pairs,value)+'</select></label>'
const pic=id=>db.pics.find(p=>p.id===id)
const initials=o=>o.pics.map(id=>'<b style="color:'+pic(id).color+'">'+esc(pic(id).short)+'</b>').join(', ')
const overdue=o=>!o.done&&o.date<today()
function monthly(){
 return Object.values(db.occurrences).filter(o=>!o.removed&&o.date.startsWith(ym)).sort((a,b)=>a.date.localeCompare(b.date)||a.seq-b.seq||a.name.localeCompare(b.name))
}
function calendar(){
 const all=monthly()
 if(!all.some(o=>o.category===category))category=''
 const group=all.filter(o=>(!person||o.pics.includes(person))&&(!category||o.category===category))
 const filters={'Total tasks':()=>true,Completed:o=>o.done,Pending:o=>!o.done,Overdue:overdue}
 const visible=group.filter(filters[status]||filters['Total tasks'])
 const pct=group.length?Math.round(group.filter(filters.Completed).length*100/group.length):0
 const pref=db.preferences
 let html='<div class="wbar">'+btn('prev','‹ Previous Month')+btn('today','Today')+btn('next','Next Month')+
 '<input aria-label="Month and year" name="month" type="month" min="1001-01" max="9998-12" value="'+ym+'">'+
 pick('view','View',[[0,'Monthly calendar'],[1,'Daily task list']],+list)+
 pick('person','PIC',[['','All PICs'],...db.pics.map(p=>[p.id,p.short])],person)+
 pick('category','Category',[['','All categories'],...choices([...new Set(all.map(o=>o.category))])],category)+
 pick('theme','Theme',[['Auto','Automatic'],...themes.map(([n],i)=>[i,n])],pref.theme)+
 pick('paper','Landscape',choices(['A4','A3']),pref.paper)+
 btn('print','Print Calendar')+btn('pdf','Download PDF')+'</div>'+
 '<div class="wstats">'+Object.entries(filters).map(([k,f])=>btn('filter',k+'<strong>'+group.filter(f).length+'</strong>',k,(status||'Total tasks')===k)).join('')+
 btn('filter',pct+'% complete<progress max="100" value="'+pct+'"></progress>','Completed')+'</div>'
 const [,bg,ink,motif]=theme()
 html+='<section class="wsheet '+(list?'wlist':'')+'" style="--wash:'+bg+';--ink:'+ink+'"><h2>'+monthTitle()+' <span>'+motif+'</span></h2><div class="wgrid">'
 if(!list)html+=days.map(d=>'<strong>'+d.slice(0,3)+'<span>'+d.slice(3)+'</span></strong>').join('')+'<i></i>'.repeat(weekday(ym+'-01'))
 const end=last(ym)
 for(let d=ym+'-01';d<=end;d=shift(d,1)){
  const day=weekday(d)
  html+='<div class="wday '+(!day?'wsun':'')+(d===today()?' wnow':'')+'"><strong>'+Number(d.slice(8))+(list?' '+days[day]:'')+'</strong>'+
   (off(d)?'<small>OFF DAY</small>':'')+
   holidays(d).map(h=>'<div class="whol"><span class="'+(pref.animate?'wspark':'')+'">'+art[h.art]+'</span> '+esc(h.name)+(h.replacement?' (replacement)':'')+'</div>').join('')+
   visible.filter(o=>o.date===d).map(o=>btn('item',(o.done?'✓ ':'• ')+esc(o.name)+' ('+initials(o)+')',o.key)).join('')+'</div>'
 }
 return html+'</div></section>'
}
function settings(){
 let html='<div class="wbar">'+btn('new',['','Add task','Add PIC','Add holiday'][tab])+
 (tab===3?btn('animate','Holiday animations '+(db.preferences.animate?'on':'off'),'',db.preferences.animate):'')+'</div>'
 const rows=tab===1?db.rules.filter(r=>!r.archived&&!r.deleted):tab===2?db.pics:[...db.holidays].sort((a,b)=>a.date.localeCompare(b.date))
 for(const r of rows){
  const t=db.tasks.find(t=>t.id===r.id)
  const when=r.freq==='Weekly'?days[r.day]:r.freq==='Once'?'':(r.freq==='Yearly'?months[r.month-1]+' ':'')+r.day
  const content=tab===1?esc(t.name)+' ('+initials(t)+')<small>'+esc(t.category)+' · '+r.freq+' '+when+' · '+r.from+(r.until?' to '+r.until:'')+'</small>':
   tab===2?'<b style="color:'+r.color+'">'+esc(r.short)+'</b> · '+esc(r.name):
   art[r.art]+' '+esc(r.name)+' · '+r.date+' · '+r.region+(r.yearly?' · Yearly':'')+(r.replacement?' · Replacement':'')+(r.off?' · Off day':' · Working')
  html+='<div class="wrow"><div>'+content+(r.active===false?' · Inactive':'')+'</div>'+btn('edit','Edit',r.id)+(tab!==2?btn('delete','Delete',r.id):'')+'</div>'
 }
 return html
}
function render(){
 root.innerHTML='<nav class="wbar">'+tabs.map((t,i)=>btn('tab',t,i,i===tab)).join('')+'</nav>'+(tab?settings():calendar())
}
const field=(name,label,value='',type='text',extra='required')=>'<label>'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+extra+'></label>'
const tick=(name,label,on)=>'<label class="wtick"><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'>'+label+'</label>'
function form(title,html,apply,extra=''){
 const dialog=document.createElement('dialog')
 dialog.className='wform'
 dialog.innerHTML='<form><h2>'+esc(title)+'</h2>'+html+'<footer><button>Confirm</button>'+extra+btn('cancel','Cancel')+'</footer></form>'
 root.append(dialog)
 dialog.onclose=()=>dialog.remove()
 dialog.querySelector('[data-action=cancel]').onclick=()=>dialog.close()
 const f=dialog.querySelector('form')
 f.onsubmit=e=>{
  e.preventDefault()
  const data=new FormData(f)
  const v=Object.fromEntries(data)
  for(const k in v)v[k]=v[k].trim()
  if(v.name===''||v.short==='')return alert('Enter a name or initials.')
  if(f.querySelector('fieldset')&&!data.has('pics'))return alert('Choose at least one PIC.')
  dialog.close()
  transact(()=>apply(v,data))
 }
 dialog.showModal()
 return f
}
function details(t){
 return field('name','Task name',t.name)+field('category','Category',t.category||'General')+
 '<fieldset><legend>Person in charge</legend>'+db.pics.filter(p=>p.active||t.pics?.includes(p.id)).map(p=>
 '<label class="wtick"><input type="checkbox" name="pics" value="'+p.id+'" '+(t.pics?.includes(p.id)?'checked':'')+'>'+esc(p.short)+'</label>').join('')+'</fieldset>'+
 field('seq','Display sequence',t.seq??db.tasks.length,'number')+field('remarks','Remarks',t.remarks,'text','')
}
const taskValues=(v,data)=>({name:v.name,pics:data.getAll('pics'),category:v.category,seq:+v.seq,remarks:v.remarks})
function taskForm(id,effective){
 const old=db.rules.find(r=>r.id===id)
 const r=old||{active:true,freq:'Monthly',day:1,direction:-1,from:ym+'-01'}
 const t=db.tasks.find(t=>t.id===id)||{}
 const start=effective||(!old||r.freq==='Once'||r.from>today()||r.until&&r.until<today()?r.from:today())
 const f=form(old?'Edit recurring settings':'Add task',details(t)+
 pick('freq','Frequency',choices(['Monthly','Weekly','Once','Yearly']),r.freq)+
 pick('weekday','Weekday',days.map((d,i)=>[i,d]),r.day)+
 pick('annual','Month',months.map((d,i)=>[i+1,d]),r.month||1)+
 field('day','Day of month',r.day||1,'number','required min="1" max="31"')+
 field('from','Effective from / one-time date',start,'date')+
 field('until','End date',r.until,'date','')+
 pick('direction','Off-day adjustment',[[-1,'Previous working day'],[1,'Next working day']],r.direction)+tick('active','Active',r.active),
 (v,data)=>{
  const next=uid()
  if(v.freq!=='Once'&&v.until&&v.until<v.from)throw Error('End precedes start.')
  revise(old,{id:next,...taskValues(v,data)},{id:next,series:r.series||next,active:!!v.active,freq:v.freq,
   from:v.from,until:v.freq==='Once'?'':v.until,month:+v.annual,day:+(v.freq==='Weekly'?v.weekday:v.day),direction:+v.direction})
 })
 function toggle(){
  const x=f.elements,freq=x.freq.value
  x.weekday.parentNode.hidden=freq!=='Weekly'
  x.day.parentNode.hidden=['Weekly','Once'].includes(freq)
  x.annual.parentNode.hidden=freq!=='Yearly'
  x.until.parentNode.hidden=freq==='Once'
 }
 f.elements.freq.onchange=toggle
 toggle()
}
function occurrence(key){
 const o=db.occurrences[key]
 const r=db.rules.find(r=>r.id===o.id)
 const f=form('This occurrence only',field('date','Scheduled date',o.date,'date')+details(o)+tick('done','Completed',o.done),
 (v,data)=>{
  Object.assign(db.occurrences[key],taskValues(v,data),{date:adjusted(v.date,o.direction),manual:v.date!==o.date?v.date:o.manual,custom:true,done:!!v.done})
 },btn('remove','Remove occurrence')+(r&&!r.archived&&r.freq!=='Once'?btn('future','Edit this and future occurrences'):''))
 f.querySelector('[data-action=remove]').onclick=()=>{
  if(confirm('Remove this occurrence only?')){
   f.closest('dialog').close()
   transact(()=>db.occurrences[key].removed=true)
  }
 }
 const future=f.querySelector('[data-action=future]')
 if(future)future.onclick=()=>{f.closest('dialog').close();taskForm(o.id,o.source)}
}
function picForm(id){
 const p=db.pics.find(p=>p.id===id)||{active:true,color:'#236687'}
 form('PIC profile',field('name','Full name',p.name)+field('short','Initials',p.short)+field('color','Display colour',p.color,'color')+tick('active','Active',p.active),v=>{
  if(db.pics.some(q=>q.id!==id&&q.short.toLowerCase()===v.short.toLowerCase()))throw Error('Initials already registered.')
  const entry={...v,id:id||uid(),active:!!v.active}
  if(id)Object.assign(pic(id),entry)
  else db.pics.push(entry)
 })
}
function realign(){
 for(const o of Object.values(db.occurrences)){
  if(!o.removed)o.date=adjusted(o.manual||o.source,o.direction)
 }
}
function holidayForm(id){
 const h=db.holidays.find(h=>h.id===id)||{}
 const f=form('Public holiday',field('name','Holiday name',h.name)+pick('region','Region',choices(['Malaysia','Sabah']),h.region)+
 field('date','Date / first day',h.date||ym+'-01','date')+field('end','Through (optional)',null,'date','')+
 '<div class="wmore"></div>'+btn('another','Add another date')+
 pick('art','Illustration',Object.keys(art).map(k=>[k,k+' '+art[k]]),h.art)+
 tick('yearly','Repeat yearly',h.yearly)+tick('replacement','Replacement holiday',h.replacement)+tick('off','Company non-working day',h.off),
 (v,data)=>{
  if(v.end&&v.end<v.date)throw Error('Invalid range.')
  const dates=new Set([v.date,...data.getAll('more')])
  for(let d=v.date;d<v.end;){
   if(dates.size>366)throw Error('Select up to one year.')
   d=shift(d,1);dates.add(d)
  }
  db.holidays=db.holidays.filter(x=>x.id!==id)
  for(const date of dates)db.holidays.push({id:uid(),date,name:v.name,region:v.region,art:v.art,off:!!v.off,yearly:!!v.yearly,replacement:!!v.replacement})
  realign()
 })
 f.querySelector('[data-action=another]').onclick=()=>f.querySelector('.wmore').insertAdjacentHTML('beforeend',field('more','Additional date','','date'))
}
root.onchange=e=>{
 if(e.target.closest('dialog'))return
 const {name,value}=e.target
 if(name==='month'){
  if(value&&e.target.validity.valid)transact(()=>ym=value)
  return
 }
 if(['theme','paper'].includes(name))return transact(()=>db.preferences[name]=value)
 if(name==='person')person=value
 if(name==='category')category=value
 if(name==='view')list=!!+value
 render()
}
root.onclick=e=>{
 const b=e.target.closest('button')
 if(!b||b.closest('dialog')||busy)return
 const {action,key}=b.dataset
 if(action==='retry')return start()
 if(action==='tab'){tab=+key;render()}
 if(['prev','today','next'].includes(action))transact(()=>{
  ym=action==='today'?today().slice(0,7):move(ym,action==='next'?1:-1)
 })
 if(action==='filter'){status=key;render()}
 if(action==='item')occurrence(key)
 if(action==='animate')transact(()=>db.preferences.animate=!db.preferences.animate)
 if(['new','edit'].includes(action))[null,taskForm,picForm,holidayForm][tab](key)
 if(action==='delete'&&tab===3&&confirm('Delete holiday?'))transact(()=>{db.holidays=db.holidays.filter(h=>h.id!==key);realign()})
 if(action==='delete'&&tab===1){
  const r=db.rules.find(r=>r.id===key)
  form('Delete task',field('from','Remove from this date onward',r.from>today()||r.freq==='Once'?r.from:today(),'date'),v=>{
   const id=uid()
   revise(r,{...db.tasks.find(t=>t.id===key),id},{...r,id,active:false,deleted:true,from:v.from})
  })
 }
 if(['print','pdf'].includes(action))output(action)
}
// Lay out wrapped lines before pagination. Split exceptionally tall weeks across sheets.
function pages(){
 const large=db.preferences.paper==='A3',W=large?1660:1160,H=large?1140:790
 const [,wash,ink,motif]=theme(),all=monthly(),result=[]
 const first=weekday(ym+'-01'),count=+last(ym).slice(8)
 const width=(W-92)/6
 let c,y
 function page(){
  const canvas=document.createElement('canvas')
  canvas.width=W*3;canvas.height=H*3
  c=canvas.getContext('2d');c.scale(3,3)
  c.fillStyle='white';c.fillRect(0,0,W,H)
  c.fillStyle=wash;c.fillRect(0,0,W,78)
  c.fillStyle=ink;c.font='bold 28px Georgia';c.textAlign='center'
  c.fillText(monthTitle()+'   '+motif,W/2,36)
  c.font='bold 14px Arial'
  days.forEach((d,i)=>c.fillText(d,i?92+(i-.5)*width:46,69))
  c.textAlign='left';y=78
  result.push(canvas)
 }
 page()
 const weeks=[]
 for(let n=1-first;n<=count;n+=7){
  const week=days.map((_,i)=>{
   const lines=[]
   if(n+i<1||n+i>count)return lines
   const d=ym+'-'+pad(n+i)
   function line(s,color='#233848',bold=false){
    const font=(bold?'bold ':'')+'13px Arial'
    c.font=font
    let text=''
    for(const word of s.split(' ')){
     if(text&&c.measureText(text+' '+word).width>(i?width:92)-12){
      lines.push({text,color,font});text=''
     }
     if(text)text+=' '
     for(const ch of word){
      if(c.measureText(text+ch).width>(i?width:92)-12){lines.push({text,color,font});text=''}
      text+=ch
     }
    }
    lines.push({text,color,font})
   }
   line(String(n+i),ink,true)
   if(off(d))line('OFF DAY','#ac3e48',true)
   for(const h of holidays(d))line(art[h.art]+' '+h.name+(h.replacement?' (replacement)':''),ink,true)
   for(const o of all.filter(o=>o.date===d))line((o.done?'✓ ':'• ')+o.name+' ('+o.pics.map(id=>pic(id).short).join(', ')+')')
   return lines
  })
  weeks.push({week,height:Math.max(...week.map(l=>l.length))*16+12})
 }
 const lines=weeks.reduce((sum,w)=>sum+(w.height-12)/16,0)
 const step=Math.min(16,Math.floor((H-y-weeks.length*8)/lines))
 const spacing=step>=14?step:16
 for(const w of weeks)w.height=(w.height-12)/16*spacing+8
 const spare=Math.max(0,(H-y-weeks.reduce((s,w)=>s+w.height,0))/weeks.length)
 for(const {week,height} of weeks){
  if(y+height>H+.01&&y>78)page()
  let remaining=height+spare
  while(remaining>.01){
   const h=Math.min(remaining,H-y),capacity=Math.floor((h-7.99)/spacing)
   week.forEach((lines,i)=>{
    const x=i?92+(i-1)*width:0,w=i?width:92
    if(!i){c.fillStyle='#ffe7e7';c.fillRect(x,y,w,h)}
    c.strokeStyle='#bbc6cc';c.strokeRect(x,y,w,h)
    lines.splice(0,capacity).forEach(({text,color,font},j)=>{
     c.font=font;c.fillStyle=color;c.fillText(text,x+6,y+15+j*spacing)
    })
   })
   y+=h;remaining-=h
   if(remaining>.01){remaining=Math.max(remaining,8+spacing*Math.max(...week.map(l=>l.length)));page()}
  }
 }
 return result
}
function documentPDF(sheets){
 const size=db.preferences.paper==='A3'?[1191,842]:[842,595]
 const parts=['%PDF-1.4\n'],offsets=[0]
 function object(...body){
  offsets.push(new Blob(parts).size)
  parts.push((offsets.length-1)+' 0 obj\n',...body,'\nendobj\n')
 }
 object('<< /Type /Catalog /Pages 2 0 R >>')
 object('<< /Type /Pages /Kids ['+sheets.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] /Count '+sheets.length+' >>')
 sheets.forEach((canvas,i)=>{
  const jpeg=unpack(canvas.toDataURL('image/jpeg',.97).split(',')[1])
  const draw='q '+(size[0]-36)+' 0 0 '+(size[1]-36)+' 18 18 cm /Pic Do Q\n'
  object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+size.join(' ')+'] /Resources << /XObject << /Pic '+(4+i*3)+' 0 R >> >> /Contents '+(5+i*3)+' 0 R >>')
  object('<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n',jpeg,'\nendstream')
  object('<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream')
 })
 const start=new Blob(parts).size
 parts.push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n',...offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n'),'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF')
 return new Blob(parts,{type:'application/pdf'})
}
function output(action){
 const sheets=pages()
 if(action==='pdf')return downloadFile(documentPDF(sheets),'Work Schedule '+ym+'.pdf')
 const box=document.createElement('div'),style=document.createElement('style')
 box.id='printout'
 style.textContent='@page{size:'+db.preferences.paper+' landscape;margin:7mm}@media print{#printout{max-height:none!important}#printout canvas{display:block;width:100%;break-after:page}#printout canvas:last-child{break-after:auto}}'
 box.append(...sheets);document.body.append(box,style)
 try{window.print()}finally{box.remove();style.remove()}
}
return {start,refresh:()=>db&&transact(null,true)}
})()
