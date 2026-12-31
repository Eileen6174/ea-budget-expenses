const Bank=(()=>{
const root=byId('bank'), uid=()=>crypto.randomUUID()
const now=new Date()
let date=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
let settings,reports,tab=0,filter='',review=[],busy=false
const rev={}, titles=['Bank Balance','Bank Settings','History']
const heads=['Company','Account','Branch','OD %','OD Limit','Current Bal','Available Bal','Total Avai. Bal','Monthly Repayment']
const day=d=>d.split('-').reverse().join('/')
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
  render()
 }catch(e){root.textContent='Cannot open bank records. Reopen Bank Balance to retry. '+e.message}
 finally{busy=false}
}
async function save(table,value){
 if(busy)return
 busy=root.inert=true
 pending++
 const n=rev[table]
 try{
  const {iv,data}=await seal(value)
  const body={revision:n+1,payload:pack(iv)+'.'+pack(data)}
  const rows=await database('&select=revision'+(n?'&revision=eq.'+n:''),n?'PATCH':'POST',body,table)
  if(!rows.length)throw Error('Another device saved changes. Refresh with PA.')
  rev[table]++
  if(table==='bank_settings')settings=value
  else {reports=value;review=[]}
  render()
 }catch(e){
  alert('Bank changes were not saved. '+e.message)
  if(root.querySelector('#bankpaper input'))render()
 }
 finally{pending--;busy=root.inert=false}
}
const ordered=list=>list.filter(x=>x.active).sort((a,b)=>a.seq-b.seq)
function snapshot(s,d){
 return ordered(s.companies).map(c=>({...c,rows:ordered(s.accounts).filter(a=>a.company===c.id)
 .map(a=>({...a,rate:null,pay:null,...a.terms.filter(t=>t.from<=d).at(-1),current:null,available:null}))})).filter(c=>c.rows.length)
}
const report=()=>structuredClone(reports[date]||snapshot(settings,date))
const rows=g=>g.flatMap(c=>c.rows)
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
 field('aliases','Aliases, comma separated',a.aliases)+field('branch','Branch',a.branch):field('short','Short name',a.short,'text','required'))+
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
   for(const key of account?['name','company','number','bank','aliases','branch']:['name','short'])item[key]=f.get(key).trim()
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
function render(){
 const g=report(),all=rows(g),left=all.filter(missing).length
 const list=g.filter(c=>!filter||filter===c.id)
 const nav=line(titles.map((t,i)=>button('tab',t,i).replace('<button','<button aria-pressed="'+(i===tab)+'"')).join(''))
 if(tab===1){root.innerHTML=nav+config();return}
 const history=Object.keys(reports).sort().reverse().filter(d=>!filter||reports[d].some(c=>c.id===filter))
 const companies=[...new Map([...Object.values(reports).flat(),...g].map(c=>[c.id,c])).values()]
 root.innerHTML=nav+line(field('date','Report date',date,'date')+(tab===2?
 '<label>Company<select name="filter"><option value="">All companies</option>'+options(companies,filter)+'</select></label><label>Saved reports<select name="history"><option value="">Choose date ('+history.length+')</option>'+options(history.map(id=>({id,name:day(id)})),reports[date]?date:'')+'</select></label>':'')+
 ['Print','Export PDF','Export Excel','Share to WhatsApp'].map((t,i)=>button('export',t,i)).join(''))+
 '<div id="bankdrop"><label>Choose screenshots <input type="file" accept="image/*" multiple></label> Drop images or paste with Ctrl + V · Processed on this device <output></output></div>'+
 line('<strong>'+all.length+' registered</strong>'+ (all.length-left)+' updated · '+left+' pending · '+review.length+' to verify')+
 (review.length?'<form id="verify"><b>Check against the screenshot before confirming. Blank amounts keep existing values.</b>'+
 review.map((r,i)=>'<div class="candidate">'+html(r.source)+' · '+html(r.bank)+' '+html(r.ref)+
 (r.date&&r.date!==date?' <strong>Warning — screenshot dated '+day(r.date)+' differs from '+day(date)+'</strong>':'')+
 line('<select aria-label="Account"><option value="">Select account or skip</option>'+options(g.flatMap(c=>c.rows.map(a=>({id:a.id,name:c.short+' · '+a.name+(a.rate==null?' (non-OD)':'')}))),r.id)+'</select>'+
 field('current','Current',r.current??'')+field('available','Available',r.available??'')+button('skip','Skip',i))+'</div>').join('')+
 '<button>Confirm balances</button>'+button('discard','Discard')+'</form>':'')+
 '<section id="bankpaper"><h2>Group Bank Balance <span>'+day(date)+'</span></h2><div><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
 list.map(c=>c.rows.map((a,i)=>'<tr>'+cells(c,a).map((v,j)=>{
 const merged=j===0||j===7
 if(merged&&i)return ''
 return '<td '+(merged?'rowspan="'+c.rows.length+'" class="sum"':'')+'>'+
 ((j===5&&a.rate!=null)||j===6?button(j===5?'current':'available',v,a.id).replace('<button','<button class="'+(v==='Pending'?'pending':'')+'"'):html(v))+'</td>'
 }).join('')+'</tr>').join('')).join('')+
 '</tbody><tfoot><tr><td colspan="7">Group Available Balance'+(filter?' (filtered)':'')+'</td><td colspan="2">'+(list.length?total(rows(list)):'No accounts')+'</td></tr></tfoot></table></div></section>'
 if(review.length)byId('verify').onsubmit=confirmReview
}
const writeReport=g=>save('bank_reports',{...reports,[date]:g})
function confirmReview(e){
 e.preventDefault()
 const g=report(),seen=new Set()
 try{
 for(const div of root.querySelectorAll('.candidate')){
  const id=div.querySelector('select').value
  if(!id)throw Error('Choose an account or skip the screenshot.')
  if(seen.has(id))throw Error('Duplicate account. Keep only one result per account.')
  seen.add(id)
  const a=rows(g).find(x=>x.id===id)
  let changed=false
  for(const input of div.querySelectorAll('input')){
   if(input.name==='current'&&a.rate==null)continue
   const v=cents(input.value)
   if(v!=null){a[input.name]=v;changed=true}
  }
  if(!changed)throw Error('Enter a readable balance or skip this result.')
 }
 writeReport(g)
 }catch(err){alert(err.message)}
}
root.onclick=e=>{
 const b=e.target.closest('[data-do]')
 if(!b||busy)return
 const {do:action,id}=b.dataset
 if(action==='export'){exportReport(+id).catch(err=>{if(err.name!=='AbortError')alert(err.message)});return}
 if(action==='remove'){b.parentNode.remove();return}
 if(action==='term')return
 if(action==='companies'||action==='accounts')return edit(action,id)
 if(action==='skip'){
  root.querySelectorAll('.candidate').forEach((div,i)=>{
   review[i].id=div.querySelector('select').value
   for(const input of div.querySelectorAll('input'))review[i][input.name]=input.value
  })
  review.splice(+id,1)
 }
 else if(action==='discard')review=[]
 else if(review.length){alert('Confirm or discard screenshot results first.');return}
 else if(action==='tab'){tab=+id;filter=''}
 else if(['current','available'].includes(action)){
  const g=report(),a=rows(g).find(x=>x.id===id)
  const input=document.createElement('input')
  input.value=a[action]==null?'':decimal(a[action])
  input.setAttribute('aria-label',a.name+' '+action)
  b.replaceWith(input)
  input.focus();input.select()
  input.onkeydown=ev=>{
   if(ev.key==='Escape'){input.onblur=null;render()}
   if(ev.key==='Enter')input.blur()
  }
  input.onblur=()=>{
   try{
    const v=cents(input.value)
    if(v===a[action])return input.replaceWith(b)
    a[action]=v
    writeReport(g)
   }catch(err){alert(err.message);input.focus()}
  }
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
 else if(t.value)date=t.value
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
async function recognize(files){
 if(!files.length||busy||!settings||tab===1||root.hidden||root.inert)return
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
   review.push(...parse(data.text,accounts,file.name))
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
 const widths=[110,130,110,78,145,148,148,191,145]
 const w=widths.reduce((a,b)=>a+b),h=56+34*(2+rows(groups).length)
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 canvas.width=w*3;canvas.height=h*3;ctx.scale(3,3)
 const sheet=[]
 const navy='#153659',pale='#e4eff8'
 function draw(values,style,count=1,index=0){
  const y=sheet.length?56+(sheet.length-1)*34:0
  const row=[]
  let x=0
  for(let j=0;j<9;j++){
   const merged=style==='body'&&(j===0||j===7)
   const span=(style==='title'||style==='footer')?(j===0?7:2):1
   const width=widths.slice(j,j+span).reduce((a,b)=>a+b)
   const height=merged?34*count:style==='title'?56:34
   const bold=merged||style!=='body',dark=['title','footer'].includes(style)
   const bg=dark?navy:bold?pale:'#ffffff',color=dark?'#ffffff':navy
   const right=j>=3,value=values[j]
   if(merged&&index)row.push(null)
   else{
    ctx.fillStyle=bg;ctx.fillRect(x,y,width,height)
    ctx.strokeStyle='#b1c4d5';ctx.strokeRect(x,y,width,height)
    ctx.font=(bold?'bold ':'')+(style==='title'?22:14)+'px Arial'
    ctx.textAlign=right?'right':'left';ctx.fillStyle=color
    ctx.fillText(value,x+(right?width-7:7),y+height/2+5,width-14)
    const numeric=style==='body'&&j>=4&&/^[\d,().-]+$/.test(value)
    row.push({value:numeric?(value==='-'?0:cents(value)/100):value,type:numeric?Number:String,
     format:numeric?'#,##0.00;(#,##0.00);"-"':undefined,span,rowSpan:merged?count:1,
     color,backgroundColor:bg,fontWeight:bold?'bold':'normal',align:right?'right':'left',alignVertical:'center'})
    for(let k=1;k<span;k++)row.push(null)
   }
   x+=width;j+=span-1
  }
  sheet.push(row)
 }
 draw(['Group Bank Balance',,,,,,,day(date)],'title')
 draw(heads,'header')
 for(const c of groups)c.rows.forEach((a,i)=>draw(cells(c,a),'body',c.rows.length,i))
 draw(['Group Available Balance'+(filter?' (filtered)':''),,,,,,,total(rows(groups))],'footer')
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
 if(navigator.canShare?.({files:[file]}))return navigator.share({files:[file],title:'Group Bank Balance'})
 downloadFile(file,file.name)
}
return {start,refresh,parse,seed,snapshot,cents,money,total,cells,exportReport,recognize}
})()
