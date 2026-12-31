const Bank=(()=>{
const root=byId('bank'), uid=()=>crypto.randomUUID()
const widths=[58,81,79,56,114,114,121,114,99]
const paperWidth=widths.reduce((a,b)=>a+b)
const titleHeight=29,headerHeight=41,rowHeight=27
const now=new Date()
let date=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
let settings,reports,tab=0,filter='',review=[],busy=false
let writes=Promise.resolve(),lastSaved,inlinePending=0
const rev={}, titles=['Bank Balance','Bank Settings','History']
const heads=['','Account','Branch','OD %','OD Limit','Current Bal','Available Bal','Total Avai. Bal','Monthly Repayment']
function alignment(j,value,header=false){
 if(header)return [1,2,4].includes(j)?'left':'center'
 if([0,3,7].includes(j))return 'center'
 return j<3||value==='Nil'?'left':'right'
}
const day=d=>d.split('-').reverse().join('/')
const shareCaption=()=> 'Group Bank Balance @ '+day(date)
async function copyCaption(button){
 const text=shareCaption()
 try{
  await navigator.clipboard.writeText(text)
  button.textContent='Caption copied'
  setTimeout(()=>{button.textContent='Copy caption'},2000)
 }catch{
  window.prompt('Copy this WhatsApp caption',text)
 }
}
const seed=()=>({
 companies:['KB','CMG'].map((name,seq)=>({id:name,name,short:name,seq,active:true})),
 accounts:[
 ['MBB7878','PR Svc'],['MBB2653','PR BP',540,232500],['MBB7613','VW Sales',540,759000],
 ['PBB2422','VW Svc',null,1534900],['RHB Sales','VW Sales'],['ABB 1151','VW Sales',842,833400],
 ['ABB 0344','VW Sales'],['MBB','PR Svc'],['PBB','PR Svc']
 ].map(([name,branch,rate=null,pay=null],seq)=>({name,branch,id:'a'+seq,seq,company:seq<7?'KB':'CMG',
 bank:name.slice(0,3),number:'',aliases:name.match(/\d{4}/)?.[0]||'',active:true,terms:[{from:'0001-01-01',rate,pay}]}))
})
async function read(table,fallback){
 const [row]=await database('&select=revision,payload','GET',undefined,table)
 rev[table]=row?.revision||0
 if(!row)return fallback
 const [iv,data]=row.payload.split('.').map(unpack)
 return openRecord({iv,data})
}
async function refresh(){
 await writes
 if(!settings)return
 if(busy||review.length)throw Error('Finish the bank operation or discard the screenshot review first.')
 settings=null
 await start()
}
async function start(){
 if(settings||busy)return
 busy=true
 root.textContent='Opening encrypted bank records…'
 try{
  const s=await read('bank_settings',seed())
  reports=await read('bank_reports',{})
  settings=s
  if(tab!==1)carryForward()
  render()
 }catch(e){root.textContent='Cannot open bank records. Reopen Bank Balance to retry. '+e.message}
 finally{busy=false}
}
async function uploadBank(table,value){
 const n=rev[table]
  const {iv,data}=await seal(value)
  const body={revision:n+1,payload:pack(iv)+'.'+pack(data)}
  const rows=await database('&select=revision'+(n?'&revision=eq.'+n:''),n?'PATCH':'POST',body,table)
  if(!rows.length)throw Error('Another device saved changes. Refresh with PA.')
  rev[table]++
}
async function save(table,value,learned){
 if(busy)return
 busy=root.inert=true
 pending++
 try{
  await writes
  if(learned){
   await uploadBank('bank_settings',learned)
   settings=learned
  }
  await uploadBank(table,value)
  if(table==='bank_settings')settings=value
  else {reports=value;review=[]}
  render()
 }catch(e){
  alert('Bank changes were not saved. '+e.message)
 }
 finally{pending--;busy=root.inert=false}
}
// Keep the next cell focused while earlier edits finish saving in order.
function saveDailyReport(g){
 if(!inlinePending)lastSaved=reports
 const next={...reports,[date]:g}
 reports=next
 pending++
 inlinePending++
 writes=writes.then(async()=>{
  await uploadBank('bank_reports',next)
  lastSaved=next
 }).catch(err=>{
  if(reports===next){
   reports=lastSaved
   render()
   alert('Bank changes were not saved. '+err.message)
  }
 }).finally(()=>{inlinePending--;pending--})
}
const ordered=list=>list.filter(x=>x.active).sort((a,b)=>a.seq-b.seq)
function snapshot(s,d){
 return ordered(s.companies).map(c=>({...c,rows:ordered(s.accounts).filter(a=>a.company===c.id)
 .map(a=>({...a,rate:null,pay:null,...a.terms.filter(t=>t.from<=d).at(-1),current:null,available:null}))})).filter(c=>c.rows.length)
}
const report=()=>structuredClone(reports[date]||snapshot(settings,date))
const rows=g=>g.flatMap(c=>c.rows)
function carryForward(){
 if(reports[date])return
 const earlier=Object.keys(reports).filter(d=>d<date).sort().reverse()
 if(!earlier.length)return
 const groups=snapshot(settings,date)
 // Match stable account IDs, even after a rename, reorder or inactive period.
 const remaining=new Map(rows(groups).map(a=>[a.id,a]))
 let copied=false
 for(const d of earlier){
  for(const old of rows(reports[d])){
   const account=remaining.get(old.id)
   if(!account)continue
   if(account.available==null&&old.available!=null){
    account.available=old.available
    copied=true
   }
   if(account.rate!=null&&account.current==null&&old.current!=null){
    account.current=old.current
    copied=true
   }
   if(!missing(account))remaining.delete(account.id)
  }
  if(!remaining.size)break
 }
 if(copied)saveDailyReport(groups)
}
function cents(raw){
 const s=String(raw).trim()
 if(!s)return null
 if(!/^(?:-?[\d,]+(?:\.\d{1,2})?|\([\d,]+(?:\.\d{1,2})?\))$/.test(s))throw Error('Enter a valid amount with up to two decimal places.')
 const [whole,part='']=s.replace(/[()-]/g,'').split('.')
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(whole))throw Error('Check comma positions.')
 const v=Number(whole.replaceAll(',','')+part.padEnd(2,'0'))
 if(!Number.isSafeInteger(v))throw Error('Amount too large.')
 return /^[-(]/.test(s)?-v:v
}
function decimal(v){
 const n=BigInt(v),a=n<0n?-n:n
 return (n<0n?'-':'')+a/100n+'.'+String(a%100n).padStart(2,'0')
}
function money(v){
 if(v==null)return 'Pending'
 if(!BigInt(v))return '-'
 const s=decimal(v).replace('-','').replace(/\B(?=(\d{3})+\.)/g,',')
 return v<0?'('+s+')':s
}
const missing=a=>a.available==null||(a.rate!=null&&a.current==null)
function total(list){
 const known=list.filter(a=>a.available!=null)
 return (known.length?money(known.reduce((n,a)=>n+BigInt(a.available),0n)):'Pending')+(list.some(missing)?' • Incomplete':'')
}
function cells(c,a){
 return [c.short,a.name,a.branch,a.rate==null?'-':decimal(a.rate)+'%',
 a.rate==null?'Nil':missing(a)?'Pending':money(BigInt(a.available)-BigInt(a.current)),
 a.rate==null?'Nil':money(a.current),money(a.available),total(c.rows),a.pay==null?'Nil':money(a.pay)]
}
const button=(action,label,id='')=>'<button type="button" data-do="'+action+'" data-id="'+html(id)+'">'+html(label)+'</button>'
const options=(list,id)=>list.map(c=>'<option value="'+html(c.id)+'" '+(id===c.id?'selected':'')+'>'+html(c.name)+'</option>').join('')
const line=s=>'<div class="bankline">'+s+'</div>'
const field=(name,label,value='',type='text',attrs='')=>'<label>'+html(label)+'<input name="'+name+'" type="'+type+'" value="'+html(value)+'" '+attrs+'></label>'
function config(){
 return ['companies','accounts'].map((k,i)=>'<h3>'+(i?'Accounts':'Companies')+'</h3>'+line(settings[k].map(a=>button(k,
 (i?settings.companies.find(c=>c.id===a.company).short+' · ':'')+a.name+(a.active?'':' (inactive)'),a.id)).join('')+
 button(k,i?'+ Account':'+ Company'))).join('')+'<section id="bankedit"></section>'
}
function edit(k,id){
 const a=settings[k].find(x=>x.id===id)||{active:true,seq:settings[k].length,terms:[{from:'0001-01-01'}]}
 const account=k==='accounts'
 const term=t=>line(field('from','Effective from',t.from,'date','required')+field('rate','OD % · blank for -',t.rate==null?'':decimal(t.rate))+field('pay','Monthly repayment · blank for Nil',t.pay==null?'':decimal(t.pay))+button('remove','Remove'))
 const pane=byId('bankedit')
 pane.innerHTML='<form autocomplete="off">'+line(field('name',account?'Account display name':'Company name',a.name,'text','required')+
 (account?'<label>Company<select name="company">'+options(settings.companies,a.company)+'</select></label>'+
 field('bank','Bank name',a.bank,'text','required')+field('number','Full account number',a.number,'text','inputmode="numeric" pattern="[0-9 ]*"')+
 field('aliases','Last four digits or aliases, comma separated',a.aliases)+field('branch','Branch',a.branch):field('short','Short name',a.short,'text','required')+field('aliases','Company aliases, comma separated',a.aliases))+
 field('seq','Display sequence',a.seq,'number','required')+'<label><input type="checkbox" name="active" '+(a.active?'checked':'')+'> Active</label>')+
 (account?'<p>Year 0001 sets the initial terms. Add a date to change either value, carrying over the other.</p><section>'+a.terms.map(term).join('')+'</section>'+button('term','+ Effective date'):'')+
 '<button>Save settings</button>'+button('cancel','Cancel')+'</form>'
 const form=pane.firstChild
 if(account)form.querySelector('[data-do=term]').onclick=()=>form.querySelector('section').insertAdjacentHTML('beforeend',term({...a.terms.at(-1),from:date}))
 form.onsubmit=e=>{
  e.preventDefault()
  try{
   const f=new FormData(form),next=structuredClone(settings)
   const item={id:id||uid(),active:f.has('active'),seq:+f.get('seq')}
   for(const key of account?['name','company','number','bank','aliases','branch']:['name','short','aliases'])item[key]=f.get(key).trim()
   if(account){
    item.number=item.number.replaceAll(' ','')
    item.terms=f.getAll('from').map((from,i)=>({from,rate:cents(f.getAll('rate')[i]),pay:cents(f.getAll('pay')[i])})).sort((a,b)=>a.from.localeCompare(b.from))
    if(new Set(item.terms.map(t=>t.from)).size!==item.terms.length)throw Error('Use distinct effective dates.')
   }
   if(id)next[k][next[k].findIndex(x=>x.id===id)]=item
   else next[k].push(item)
   save('bank_settings',next)
  }catch(err){alert(err.message)}
 }
 form.elements.name.focus()
}
function progress(g){
 const all=rows(g),left=all.filter(missing).length
 return '<strong>'+all.length+' registered</strong> '+(all.length-left)+' updated · '+left+' pending · '+review.length+' to verify'
}
function render(){
 const g=report()
 const list=g.filter(c=>!filter||filter===c.id)
 const nav=line(titles.map((t,i)=>button('tab',t,i).replace('<button','<button aria-pressed="'+(i===tab)+'"')).join(''))
 if(tab===1){root.innerHTML=nav+config();return}
 const history=Object.keys(reports).sort().reverse().filter(d=>!filter||reports[d].some(c=>c.id===filter))
 const companies=[...new Map([...Object.values(reports).flat(),...g].map(c=>[c.id,c])).values()]
 root.innerHTML=nav+line(field('date','Report date',date,'date')+(tab===2?
 '<label>Company<select name="filter"><option value="">All companies</option>'+options(companies,filter)+'</select></label><label>Saved reports<select name="history"><option value="">Choose date ('+history.length+')</option>'+options(history.map(id=>({id,name:day(id)})),reports[date]?date:'')+'</select></label>':'')+
 ['Print','Export PDF','Export Excel','Share to WhatsApp'].map((t,i)=>button('export',t,i)).join('')+button('caption','Copy caption'))+
 '<div id="bankdrop"><label>Choose screenshots <input type="file" accept="image/*" multiple></label> Drop images or paste with Ctrl + V · Processed on this device <output></output></div>'+
 '<div class="bankline" id="bankProgress">'+progress(g)+'</div>'+
 (review.length?'<form id="verify"><b>Check against the screenshot before confirming. Blank amounts keep existing values.</b>'+
 review.map((r,i)=>'<div class="candidate"><small>'+html(r.source)+' · '+html(r.bank)+'</small>'+
 (r.date&&r.date!==date?' <strong>Warning — screenshot dated '+day(r.date)+' differs from '+day(date)+'</strong>':'')+
 line('<b>'+html(r.company||'Unknown company')+'<br>'+html(r.ref)+'</b><label>Report account<select aria-label="Account"><option value="">Skip unmatched</option>'+options(g.flatMap(c=>c.rows.filter(a=>!r.allowed||r.allowed.includes(a.id)).map(a=>({id:a.id,name:c.short+' · '+a.name+(a.rate==null?' (non-OD)':'')}))),r.id)+'</select></label>'+
 field('current','Current / ledger',r.current??'')+field('available','Available',r.available??'')+
 '<output></output>'+button('skip','Skip',i))+
 (/^\d{4,20}$/.test(r.ref)?'<label class="remember" hidden><input type="checkbox" name="remember" '+(r.remember?'checked':'')+'> Remember this number for the selected account</label>':'')+'</div>').join('')+
 '<button>Confirm balances</button>'+button('discard','Discard')+'</form>':'')+
 '<section id="bankpaper"><div style="width:'+(paperWidth+2)+'px;--title:'+titleHeight+'px;--header:'+headerHeight+'px;--row:'+rowHeight+'px"><table><colgroup>'+widths.map(w=>'<col style="width:'+w+'px">').join('')+'</colgroup><thead><tr class="paperTitle"><th colspan="6">Group Bank Balance</th><th colspan="3">'+day(date)+'</th></tr><tr>'+heads.map((h,j)=>'<th style="text-align:'+alignment(j,h,true)+'"'+(j?'':' aria-label="Company"')+'>'+h+'</th>').join('')+'</tr></thead><tbody>'+
 list.map(c=>c.rows.map((a,i)=>'<tr'+(i?'':' class="companyStart"')+'>'+cells(c,a).map((v,j)=>{
 const merged=j===0||j===7
 if(merged&&i)return ''
 const editable=(j===5&&a.rate!=null)||j===6
 return '<td style="text-align:'+alignment(j,v)+'" data-col="'+j+'" '+(merged?'rowspan="'+c.rows.length+'" class="sum"':'')+
 (editable?' tabindex="0" role="button" aria-label="Edit '+html(a.name+' '+heads[j]+' '+v)+'" data-do="'+(j===5?'current':'available')+'" data-id="'+html(a.id)+'"':'')+'>'+html(v)+'</td>'
 }).join('')+'</tr>').join('')).join('')+
 '</tbody></table></div></section>'
 if(review.length){
  byId('verify').onsubmit=confirmReview
  root.querySelectorAll('.candidate').forEach((div,i)=>{
   const r=review[i],select=div.querySelector('select')
   const update=()=>{
    const a=rows(g).find(x=>x.id===select.value)
    const missingAmount=!div.querySelector('[name=available]').value||(a?.rate!=null&&!div.querySelector('[name=current]').value)
    const prompt=r.allowed?(r.allowed.length?'Select RHB account':'No active RHB account on this report'):'Unmatched'
    div.querySelector('output').textContent=!a?prompt:missingAmount?'Check amounts':a.id!==r.original?'Selected':r.suggested?'Verify account':'Matched'
    const label=div.querySelector('.remember')
    if(label)label.hidden=!a||(a.id===r.original&&!r.suggested)
   }
   div.oninput=update
   select.onchange=update
   update()
  })
 }
}
function confirmReview(e){
 e.preventDefault()
 const g=report(),seen=new Set()
 try{
 let learned
 for(const [i,div] of root.querySelectorAll('.candidate').entries()){
  const id=div.querySelector('select').value
  if(!id)continue
  if(review[i].allowed&&!review[i].allowed.includes(id))throw Error('Select an active RHB account.')
  if(seen.has(id))throw Error('Duplicate account. Keep only one result per account.')
  seen.add(id)
  const a=rows(g).find(x=>x.id===id)
  let changed=false
  for(const input of div.querySelectorAll('input:not([type=checkbox])')){
   if(input.name==='current'&&a.rate==null)continue
   const v=cents(input.value)
   if(v!=null){a[input.name]=v;changed=true}
  }
  if(!changed){seen.delete(id);continue}
  if(div.querySelector('.remember:not([hidden]) input:checked')){
   learned??=structuredClone(settings)
   const target=learned.accounts.find(a=>a.id===id)
   target.aliases=[...new Set([...target.aliases.split(','),review[i].ref].map(x=>x.trim()).filter(Boolean))].join(', ')
  }
 }
 if(!seen.size)throw Error('Choose an account with a readable balance before confirming.')
 save('bank_reports',{...reports,[date]:g},learned)
 }catch(err){alert(err.message)}
}
root.onkeydown=e=>{
 if(e.target.matches('td[data-do]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}
}
root.onclick=e=>{
 const b=e.target.closest('[data-do]')
 if(!b||busy||e.target.matches('input'))return
 const {do:action,id}=b.dataset
 if(action==='caption')return copyCaption(b)
 if(action==='export'){exportReport(+id).catch(err=>{if(err.name!=='AbortError')alert(err.message)});return}
 if(action==='remove'){b.parentNode.remove();return}
 if(action==='term')return
 if(action==='companies'||action==='accounts')return edit(action,id)
 if(action==='skip'){
  root.querySelectorAll('.candidate').forEach((div,i)=>{
   review[i].id=div.querySelector('select').value
   for(const input of div.querySelectorAll('input'))review[i][input.name]=input.type==='checkbox'?input.checked:input.value
  })
  review.splice(+id,1)
 }
 else if(action==='discard')review=[]
 else if(review.length){alert('Confirm or discard screenshot results first.');return}
 else if(action==='tab'){tab=+id;filter='';if(tab!==1)carryForward()}
 else if(['current','available'].includes(action)){
  if(b.querySelector('input'))return
  const g=report(),company=g.find(c=>c.rows.some(x=>x.id===id)),a=company.rows.find(x=>x.id===id)
  const input=document.createElement('input')
  input.value=a[action]==null?'':decimal(a[action])
  input.setAttribute('aria-label',a.name+' '+action)
  const original=b.textContent
  input.autocomplete='off'
  input.onkeydown=ev=>{
   if(ev.isComposing)return
   if(ev.key==='Escape'){
    ev.preventDefault()
    input.onblur=null
    b.textContent=original
    b.focus()
   }else if(ev.key==='Enter'){
    ev.preventDefault()
    input.blur()
   }
  }
  input.onblur=()=>{
   let v
   try{v=cents(input.value)}
   catch(err){alert(err.message);input.focus();input.select();return}
   b.textContent=original
   if(v===a[action])return
   a[action]=v
   const row=b.parentElement,values=cells(company,a)
   b.textContent=money(v)
   b.setAttribute('aria-label','Edit '+a.name+' '+heads[b.dataset.col]+' '+b.textContent)
   row.querySelector('[data-col="4"]').textContent=values[4]
   const first=row.parentElement.rows[row.sectionRowIndex-company.rows.indexOf(a)]
   first.querySelector('[data-col="7"]').textContent=values[7]
   byId('bankProgress').innerHTML=progress(g)
   saveDailyReport(g)
  }
  b.replaceChildren(input)
  input.focus();input.select()
  return
 }
 render()
}
root.onchange=e=>{
 const t=e.target
 if(t.files){recognize([...t.files]);t.value='';return}
 if(!['date','filter','history'].includes(t.name)||t.closest('form'))return
 if(review.length||busy){alert('Finish screenshot review first.');render();return}
 if(t.name==='filter')filter=t.value
 else if(t.value){date=t.value;carryForward()}
 render()
}
const banks=[[/maybank|\bmbb\b|malayan banking/i,'MBB'],[/public bank|\bpbb\b|pbeonline/i,'PBB'],[/\brhb\b/i,'RHB'],[/alliance bank|\babb\b/i,'ABB']]
const identify=s=>banks.find(([re])=>re.test(s))?.[1]||''
function parse(text,accounts,source){
 const detected=banks.filter(([re])=>re.test(text))
 const bank=detected.length===1?detected[0][1]:''
 const dt=text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/)
 const written=text.match(/\b(\d{1,2})[ -](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[ -](20\d\d)\b/i)
 const stamp=dt?dt[3]+'-'+dt[2].padStart(2,'0')+'-'+dt[1].padStart(2,'0'):
  written?written[3]+'-'+String(1+'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(written[2].toLowerCase())/3).padStart(2,'0')+'-'+written[1].padStart(2,'0'):
  text.match(/\b20\d\d-\d\d-\d\d\b/)?.[0]
 const result=[]
 let item,columns=[],awaiting
 const fresh=()=>({source,bank,date:stamp,ref:'Unidentified'})
 const labels=/\b(current|available|avail\.?|ledger|opening|closing|book)\s*(?:balance|bal\b)|credit limit|transaction amount|od limit/gi
 const amount=/(?:\(\s*(?:RM|MYR)?\s*[\d,]+\.\d{2}\s*\)|(?:[-−]\s*)?(?:RM|MYR)?\s*[-−]?\s*[\d,]+\.\d{2})(?!\d)/gi
 const keyOf=s=>/^current/i.test(s)?'current':/^avail/i.test(s)?'available':'other'
 function put(k,s){
  if(!k||k==='other'||!s)return
  try{
   const v=cents(s.replace(/RM|MYR|\s/gi,'').replace('−','-'))
   item??=fresh()
   item[k]=k in item?null:decimal(v)
  }catch{}
 }
 for(const line of text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
  const tags=[...line.matchAll(labels)],values=line.match(amount)||[]
  const clean=line.replace(amount,' ').replace(/\b(?:\d{1,2}[./-]\d{1,2}[./-]20\d\d|20\d\d[./-]\d{1,2}[./-]\d{1,2})\b/g,' ').replace(written?.[0]||'','')
  const digits=clean.match(/(?<!\d)(?:\d[ -]?){3,19}\d(?!\d)/)?.[0].replace(/\D/g,'')
  const aliases=a=>a.aliases.toLowerCase().split(',').map(x=>x.trim()).filter(Boolean)
  const named=accounts.filter(a=>aliases(a).some(x=>!(/^\d+$/.test(x))&&clean.toLowerCase().includes(x)))
  if((digits||named.length)&&!(/transaction|credit limit|ledger|reference|phone|branch code/i.test(line)&&!tags.some(t=>keyOf(t[0])!=='other'))){
   const candidates=accounts.filter(a=>!bank||(identify(a.bank)||a.bank.toUpperCase())===bank)
   const hits=candidates.filter(a=>digits?(a.number===digits||aliases(a).includes(digits)||(digits.length===4&&a.number.endsWith(digits))):named.includes(a))
   if(item&&(item.ref!=='Unidentified'||item.current!=null||item.available!=null))result.push(item)
   item={...fresh(),ref:digits||clean,id:hits.length===1&&detected.length<2?hits[0].id:''}
   awaiting=null
  }
  if(tags.length>1&&!values.length){columns=tags.map(t=>keyOf(t[0]));awaiting=null;continue}
  if(tags.length){
   tags.forEach((t,i)=>{
    const chunk=line.slice(t.index+t[0].length,tags[i+1]?.index)
    const v=chunk.match(amount)||[]
    const k=keyOf(t[0])
    awaiting=!v.length&&tags.length===1?k:null
    if(v.length===1&&/^[\s:|()RM­Y]*$/i.test(chunk.slice(0,chunk.indexOf(v[0]))))put(k,v[0])
   })
  }else{
   if(awaiting&&values.length===1&&!line.replace(amount,'').trim())put(awaiting,values[0])
   else if(digits&&item?.ref===digits&&columns.length===values.length)columns.forEach((k,i)=>put(k,values[i]))
   awaiting=null
  }
 }
 if(item)result.push(item)
 return result.length?result:[fresh()]
}
const normalize=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'')
function companyFor(text,companies){
 const key=normalize(text)
 const hits=companies.filter(c=>[c.name,c.short,...(c.aliases||'').split(',')].some(alias=>{
  const name=normalize(alias)
  return name&&(key===name||key===name+'SDNBHD'||(name.length>3&&key.includes(name)))
 }))
 if(hits.length)return hits.length===1?hits[0]:null
 const base=key.replace(/SDNBHD$/,'')
 const initials=text.toUpperCase().replace(/[^A-Z ]/g,' ').trim().split(/ +/).filter(w=>!['SDN','BHD'].includes(w)).map(w=>w[0]).join('')
 const possible=companies.filter(c=>{
  const code=normalize(c.short)
  if(code.length<2||code[0]!==base[0])return false
  const consonants=base.replace(/[AEIOU]/g,'')
  return code===initials||(code.length>=3&&consonants.endsWith(code.slice(1)))
 })
 return possible.length===1?possible[0]:null
}
function matchMaybank(ref,company,accounts){
 if(!/^\d{4,20}$/.test(ref))return ''
 const candidates=accounts.filter(a=>identify(a.bank)==='MBB'&&(!company||company.id===a.company))
 const aliases=a=>a.aliases.split(',').map(x=>x.trim())
 const exact=candidates.filter(a=>a.number===ref||aliases(a).includes(ref))
 const last=ref.slice(-4)
 const hits=exact.length?exact:candidates.filter(a=>
  (!a.number||ref.length===4)&&(a.number.endsWith(last)||aliases(a).includes(last)||normalize(a.name)==='MBB'+last))
 return hits.length===1?hits[0].id:''
}
function tableAmount(text){
 const raw=text.replace(/MYR|RM/gi,'').replace(/[−–—]/g,'-').replace(/\s/g,'')
 if(!/^(?:-?[\d,]+\.\d{2}|\([\d,]+\.\d{2}\))$/.test(raw))return null
 try{return decimal(cents(raw))}catch{return null}
}
async function maybankTable(worker,canvas,data,accounts,source){
 if(banks.some(([re,code])=>code!=='MBB'&&re.test(data.text)))return null
 const words=data.words||[]
 const mid=w=>(w.bbox.x0+w.bbox.x1)/2
 const y=w=>(w.bbox.y0+w.bbox.y1)/2
 const find=name=>words.find(w=>normalize(w.text)===name)
 const currency=find('CURRENCY'),ledger=find('LEDGER'),available=find('AVAILABLE')
 if(!currency||!ledger||!available||!find('NUMBER')||!find('ACCOUNT')||
    !(mid(currency)<mid(ledger)&&mid(ledger)<mid(available)))return null
 const {width,height}=canvas
 const col1=(mid(find('NUMBER'))+mid(currency))/2
 const col2=(mid(currency)+mid(ledger))/2
 const col3=(mid(ledger)+mid(available))/2
 const ctx=canvas.getContext('2d')
 const pixels=ctx.getImageData(0,0,width,height).data
 // Long horizontal rules separate rows even when one balance wraps to another line.
 const lines=[]
 for(let i=Math.ceil(currency.bbox.y1)+2;i<height-2;i++){
  let darker=0
  for(let x=0;x<width;x+=4){
   const k=4*(i*width+x)
   if(pixels[k]+12<Math.min(pixels[k-8*width],pixels[k+8*width]))darker++
  }
  if(darker*4>width*.75&&i-(lines.at(-1)||0)>5)lines.push(i)
 }
 const anchors=words.filter(w=>mid(w)<col1&&y(w)>y(currency)&&/^\d{4,20}$/.test(w.text)).sort((a,b)=>y(a)-y(b))
 if(!anchors.length&&!lines.length)return null
 const pad=currency.bbox.y1-currency.bbox.y0
 const starts=anchors.map(a=>Math.max(0,a.bbox.y0-pad))
 const headerEnd=Math.ceil(currency.bbox.y1+pad)
 const firstStart=starts.length&&starts[0]<headerEnd+pad*3?starts[0]:headerEnd
 const dividers=lines.filter(line=>line>firstStart+pad*2)
 const cuts=dividers.length>=anchors.length-1&&dividers.length?[firstStart,...dividers]:starts
 if(!cuts.length)return null
 if(height-cuts.at(-1)>pad*2)cuts.push(height)
 const result=[]
 async function amount(x0,x1,top,bottom){
  const crop=document.createElement('canvas')
  crop.width=Math.round((x1-x0)*1.5);crop.height=Math.round((bottom-top)*1.5)
  const c=crop.getContext('2d')
  c.drawImage(canvas,x0,top,x1-x0,bottom-top,0,0,crop.width,crop.height)
  const img=c.getImageData(0,0,crop.width,crop.height)
  for(let i=0;i<img.data.length;i+=4){
   const v=Math.min(255,Math.max(0,(img.data[i+1]-115)*3))
   img.data[i]=img.data[i+1]=img.data[i+2]=v
  }
  c.putImageData(img,0,0)
  const {data:{text}}=await worker.recognize(crop)
  return tableAmount(text)
 }
 for(let i=1;i<cuts.length;i++){
  const top=cuts[i-1]+4,bottom=cuts[i]-4
  if(bottom-top<pad*2)continue
  const first=words.filter(w=>mid(w)<col1&&y(w)>=top&&y(w)<bottom)
  const numbers=first.filter(w=>/^\d{4,20}$/.test(w.text))
  const ref=numbers.length===1?numbers[0].text:''
  const name=first.filter(w=>w.text!==ref).map(w=>w.text).join(' ')
  const company=companyFor(name,settings.companies)
  const current=numbers.length>1?null:await amount(col2,col3,top,bottom)
  const available=numbers.length>1?null:await amount(col3,width-5,top,bottom)
  const id=matchMaybank(ref,company,accounts)
  const same=accounts.filter(a=>a.company===company?.id&&identify(a.bank)==='MBB')
  const suggested=!id&&ref.length>=4&&same.length===1&&!same[0].number&&!same[0].aliases&&normalize(same[0].name)==='MBB'
  result.push({source,bank:'MBB',company:company?.short||name,ref,current,available,id:suggested?same[0].id:id,suggested})
 }
 return result.length?result:null
}

function reflexTable(canvas,data,source){
 const header=data.lines?.find(line=>/ledger\s+balance\s*\(RM\).*available\s+balance\s*\(RM\)/i.test(line.text))
 if(!header)return null
 const domain=/\breflex\s*\.\s*rhbgroup\s*\.\s*com\b/i.test(data.text)
 // A blue navigation bar can corroborate a partially read brand, never identify a bank alone.
 if(!domain){
  if(!/\b(?:RHB|Reflex|rhbgroup)\b/i.test(data.text))return null
  const ctx=canvas.getContext('2d')
  let blue=false
  for(let y=0;y<header.bbox.y0&&!blue;y+=6){
   const pixels=ctx.getImageData(0,y,canvas.width,1).data
   let count=0
   for(let x=0;x<pixels.length;x+=4){
    if(pixels[x+2]>110&&pixels[x+2]>pixels[x]+65&&pixels[x+1]>pixels[x]+30)count++
   }
   blue=count>canvas.width*.55
  }
  if(!blue)return null
 }
 const available=header.words.find(w=>/^available/i.test(w.text))
 const unit=header.words.find(w=>/RM/i.test(w.text))
 if(!available||!unit)return null
 const split=(unit.bbox.x1+available.bbox.x0)/2
 const height=header.bbox.y1-header.bbox.y0
 const active=settings.accounts.filter(a=>a.active&&identify(a.bank)==='RHB'&&
  settings.companies.some(c=>c.active&&c.id===a.company))
 const allowed=rows(report()).filter(a=>identify(a.bank)==='RHB'&&active.some(x=>x.id===a.id)).map(a=>a.id)
 const result=[]
 for(const line of data.lines){
  if(line.bbox.y0<header.bbox.y1)continue
  if(/go to page|page\s*\d|download|print/i.test(line.text))break
  if(!/\d[.,]\d{2}/.test(line.text))continue
  const words=line.words.filter(w=>w.bbox.x1>header.bbox.x0-height)
  const read=right=>tableAmount(words.filter(w=>((w.bbox.x0+w.bbox.x1)/2>=split)===right).map(w=>w.text).join(' '))
  result.push({current:read(false),available:read(true)})
 }
 if(!result.length)result.push({current:null,available:null})
 const id=active.length===1&&allowed.length===1&&result.length===1?allowed[0]:''
 const company=id?settings.companies.find(c=>c.id===active[0].company)?.short:''
 return result.map(r=>({...r,source,bank:'RHB Reflex',company,ref:'Account number not shown',allowed,id}))
}

async function recognize(files){
 if(!files.length||busy||!settings||tab===1||root.hidden||root.inert)return
 root.querySelector('#bankpaper input')?.blur()
 await writes
 if(review.length){alert('Finish the current review first.');return}
 busy=true
 const out=root.querySelector('output'),url=p=>new URL('vendor/'+p,location.href).href
 let worker
 try{
  out.textContent='Opening OCR…'
  worker=await Tesseract.createWorker('eng',1,{workerPath:url('worker.min.js'),corePath:url('tesseract-core-lstm.wasm.js'),langPath:url('').slice(0,-1),cacheMethod:'none',errorHandler:console.warn})
  await worker.setParameters({tessedit_pageseg_mode:'6'})
  for(const file of files){
   out.textContent=' Reading '+(files.indexOf(file)+1)+' / '+files.length
   const image=await createImageBitmap(file)
   const scale=Math.min(2,Math.max(1,1500/image.width),3200/Math.max(image.width,image.height))
   const canvas=document.createElement('canvas')
   canvas.width=image.width*scale
   canvas.height=image.height*scale
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='white'
   ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(image,0,0,canvas.width,canvas.height)
   image.close()
   const {data}=await worker.recognize(canvas)
   const accounts=rows(report()).map(a=>settings.accounts.find(x=>x.id===a.id)||a)
   const found=reflexTable(canvas,data,file.name)||await maybankTable(worker,canvas,data,accounts,file.name)
   const parsed=parse(data.text,accounts,file.name)
   for(const r of found||parsed)review.push({...r,original:r.id,date:r.date||parsed[0]?.date})
  }
 }catch(err){alert('Could not read screenshot. Use PNG or JPEG, or enter balances manually. '+err)}
 finally{worker?.terminate();busy=false;render()}
}
root.ondragover=e=>e.preventDefault()
root.ondrop=e=>{e.preventDefault();recognize([...e.dataTransfer.files])}
document.addEventListener('paste',e=>{
 if(!root.hidden&&e.clipboardData.files.length){e.preventDefault();recognize([...e.clipboardData.files])}
})

async function exportReport(mode){
 const groups=report().filter(c=>!filter||c.id===filter)
 if(!groups.length)throw Error('No accounts to export.')
 const w=paperWidth,h=titleHeight+headerHeight+rowHeight*rows(groups).length
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 // Apply the PNG margin in output pixels before scaling the report.
 const margin=mode===3?24:0
 canvas.width=(w+2)*4+2*margin
 canvas.height=(h+2)*4+2*margin
 const sheet=[]
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.translate(margin,margin);ctx.scale(4,4);ctx.translate(1,1)
 ctx.textBaseline='middle'
 function draw(values,style,count=1,index=0){
  const title=style==='title'
  const header=style==='header'
  const y=title?0:header?titleHeight:titleHeight+headerHeight+(sheet.length-2)*rowHeight
  const row=[]
  let x=0
  for(let j=0;j<9;j++){
   const merged=style==='body'&&(j===0||j===7)
   const span=title?(j===0?6:3):1
   const width=widths.slice(j,j+span).reduce((a,b)=>a+b)
   const height=merged?rowHeight*count:title?titleHeight:header?headerHeight:rowHeight
   const bold=title||j===0||(header&&j!==8),italic=j===8
   const value=values[j],align=title?'center':alignment(j,value,header)
   if(merged&&index)row.push(null)
   else{
    ctx.lineWidth=title||j===7?2:1
    ctx.strokeRect(x,y,width,height)
    const size=title?(j===0?21:19):j===0?20:15
    ctx.font=(italic?'italic ':'')+(bold?'bold ':'')+size+'px Calibri, Arial'
    ctx.textAlign=align;ctx.fillStyle='#000'
    const inset=align==='right'?6:3
    const lines=header&&italic?value.split(' '):value.split(' • ')
    const step=Math.min(20,(height-1)/lines.length)
    lines.forEach((line,n)=>ctx.fillText(line,x+(align==='center'?width/2:align==='right'?width-inset:inset),y+height/2+1+(n-(lines.length-1)/2)*step,width-2*inset))
    const numeric=style==='body'&&j>=4&&/^[\d,().-]+$/.test(value)
    row.push({value:numeric?(value==='-'?0:cents(value)/100):value,type:numeric?Number:String,
     format:numeric?'#,##0.00;(#,##0.00);"-"':undefined,span,rowSpan:merged?count:1,
     fontFamily:'Calibri',fontSize:Math.round(size*.75),borderStyle:title||j===7?'medium':'thin',wrap:header||j===7,
     fontStyle:italic?'italic':'normal',fontWeight:bold?'bold':'normal',align,alignVertical:'center'})
    for(let k=1;k<span;k++)row.push(null)
   }
   x+=width;j+=span-1
  }
  sheet.push(row)
 }
 draw(['Group Bank Balance',,,,,,day(date)],'title')
 draw(heads,'header')
 for(const c of groups)c.rows.forEach((a,i)=>draw(cells(c,a),'body',c.rows.length,i))
 ctx.lineWidth=2
 ctx.strokeRect(0,0,w,h)
 let boundary=titleHeight+headerHeight
 for(const c of groups){
  ctx.beginPath();ctx.moveTo(0,boundary);ctx.lineTo(w,boundary);ctx.stroke()
  boundary+=rowHeight*c.rows.length
 }
 const name='Group-Bank-Balance-'+date
 if(mode===2)return downloadFile(await writeXlsxFile(sheet,{columns:widths.map(width=>({width:width/6})),orientation:'landscape'}),name+'.xlsx')
 if(mode===1)return downloadFile(pdf(unpack(canvas.toDataURL('image/jpeg',.97).split(',')[1]),canvas.width,canvas.height,true),name+'.pdf')
 if(mode===0){
  const img=new Image(),style=document.createElement('style')
  style.textContent='@page{size:A4 landscape;margin:9mm} @media print{#printout{max-height:188mm!important}}'
  img.id='printout';img.src=canvas.toDataURL()
  await img.decode()
  document.body.append(style,img)
  try{window.print()}finally{img.remove();style.remove()}
  return
 }
 const file=new File([unpack(canvas.toDataURL().split(',')[1])],name+'.png',{type:'image/png'})
 const files=[file],payload={files,text:shareCaption()}
 if(navigator.share&&navigator.canShare?.(payload))return navigator.share(payload)
 if(navigator.share&&navigator.canShare?.({files}))return navigator.share({files})
 downloadFile(file,file.name)
}
return {start,refresh,parse,seed,snapshot,cents,money,total,cells,exportReport,recognize}
})()
