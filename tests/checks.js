if(!location.pathname.endsWith('/check.html')||location.protocol!=='file:'||!navigator.userAgent.includes('HeadlessChrome'))throw Error('Run in disposable test browser only')
// Allow real time for asynchronous crypto while Chrome advances its virtual clock.
const buffer=new Uint8Array(65536)
const timer=setInterval(()=>{for(let i=0;i<10;i++)crypto.getRandomValues(buffer)},1);
(async()=>{
const log=s=>{document.title=s;parent.document.title=s;if(s!=="testing")clearInterval(timer)}
window.onerror=m=>log('ERROR '+m)
window.confirm=()=>true
window.alert=log
const click=s=>document.querySelector(s).click()
const act=a=>click('[data-act="'+a+'"]')
const assert=(b,t)=>{if(!b)throw Error(t)}
try{
 log('testing')
 let remote
 window.fetch=async(url,options)=>{
   const body=JSON.parse(options.body||'null')
   const result=url.includes('/auth/')?{access_token:'stub',user:{id:'test',email:'test@example.invalid'}}:
     options.method==='GET'?(remote?[remote]:[]):
     options.method==='PATCH'&&!url.includes('revision=eq.'+remote.revision)?[]:
     [remote={...remote,...body}]
   return {ok:true,json:async()=>result}
 }
 async function signIn(){
   byId('modules').replaceChildren()
   cloudForm.elements.email.value='test@example.invalid'
   cloudForm.elements.password.value='cloud-test-123'
   await cloudForm.onsubmit({preventDefault(){}})
   assert(cloud,cloudForm.querySelector('output').value)
 }
 await signIn()
 cloud.values.budget.incomes.push({id:'a',description:'Seed',date:month+'-01',amount:50})
 refreshDashboard()
 assert(byId('income-list').innerText.includes('Seed'),'online income')
 click('#add-income')
 byId('description').value='Wages'
 byId('amount').value=25
 byId('entry-form').requestSubmit()
 click('.edit-income')
 byId('amount').value=30
 byId('entry-form').requestSubmit()
 click('.delete-income')
 assert(!byId('income-list').innerText.includes('Wages'),'income deletion')
 click('#add-expense')
 byId('description').value='Bus'
 byId('amount').value=12
 byId('manual-date').value=display(month+'-01')
 byId('entry-form').requestSubmit()
 click('.pay-one')
 byId('payment-form').requestSubmit()
 click('#paid-tab')
 assert(byId('expense-rows').innerText.includes('Bus'),'payment')
 click('.correct-payment')
 document.querySelector('.payment-amount').value=8
 byId('payment-form').requestSubmit()
 click('#unpaid-tab')
 click('.edit-expense')
 byId('description').value='Fare'
 byId('entry-form').requestSubmit()
 click('.pay-one')
 byId('payment-form').requestSubmit()
 click('#paid-tab')
 assert(byId('expense-rows').innerText.includes('Fare'),'correct and repay')
 click('#modules button:nth-child(2)')
 const tab=i=>click('#church nav button:nth-child('+i+')')
 tab(2)
 for(const n of ['Abby','Bill','Cara','Doug']){
  act('member')
  const form=byId('editor').firstChild
  form.elements.name.value=n
  assert(form.elements.Sunset.value==='Available','registration default')
  form.elements.always.checked=n==='Cara'
  if(n==='Bill')for(const select of form.querySelectorAll('select'))select.value='Unavailable'
  if(n==='Abby'){
    act('range')
    form.elements.from.value='01-12-2026'
    form.elements.to.value='31-12-2026'
  }
  form.requestSubmit()
 }
 tab(3)
 act('mass')
 const form=byId('editor').firstChild
 form.elements.name.value='Christmas'
 form.elements.date.value='25-12-2026'
 form.requestSubmit()
 month='2026-12'
 tab(1)
 act('review')
 const review=byId('editor').firstChild
 assert(review.innerText.includes('Bill'),'excluded profile')
 review.querySelector('input').checked=true
 review.requestSubmit()
 act('generate')
 const sheet=byId('sheet')
 assert(sheet.querySelector('.sheet-group th[colspan="2"]').innerText==='MISA MINGGU','Sunday header')
 assert(sheet.querySelector('.sheet-dates td[colspan="2"]').innerText==='06.12.2026','Sunday date')
 assert(scheduleDate('2027-01-02')==='02.01.2027','day first')
 assert(sheet.scrollWidth<=sheet.clientWidth,'compact width')
 assert(sheet.querySelector('table').rows[1].cells.length===3,'three columns')
 const firstName=sheet.querySelector('.name')
 const actualName=firstName.textContent
 firstName.textContent='Alexandra Christine Delacruz '+ 'W'.repeat(30)
 assert(firstName.scrollWidth<=firstName.clientWidth&&sheet.scrollWidth<=sheet.clientWidth,'long name wrapping')
 assert(getComputedStyle(firstName).textTransform==='uppercase','uppercase names')
 firstName.textContent=actualName
 const dates=sheet.querySelector('.sheet-dates td')
 assert(getComputedStyle(dates).backgroundColor==='rgb(220, 233, 245)','date color')
 const gap=sheet.querySelectorAll('tbody')
 assert(gap[1].querySelector('td').getBoundingClientRect().top>gap[0].getBoundingClientRect().bottom,'weekend gap')
 assert(document.querySelectorAll('#sheet .name').length===13,'automatic allocation')
 assert(!byId('sheet').innerText.includes('ABBY'),'absence')
 const names=()=>Array.from(document.querySelectorAll('#sheet .name'),b=>b.textContent)
 const original=names()
 const summary=()=>byId('church').querySelector('.panel>.scroller').innerText
 const totals=summary()
 click('#sheet .name')
 const choices=byId('replacement')
 assert(choices.options[0].text.includes(' · ')&&choices.options[choices.length-1].text.includes('Abby'),'replacement ordering')
 choices.selectedIndex=choices.length-1
 let warned=false
 window.confirm=()=>{warned=true;return false}
 act('change')
 assert(warned&&names()[0]===original[0],'cancel override')
 window.confirm=()=>true
 act('change')
 assert(names()[0]==='Abby'&&summary()!==totals&&names().slice(1).join()===original.slice(1).join(),'single override')
 act('generate')
 act('assign')
 act('lock')
 act('generate')
 assert(byId('sheet').querySelector('.locked'),'lock')
 act('assign')
 assert(byId('replacement'),'direct edit while locked')
 act('lock')
 act('assign')
 act('swap')
 act('assign')
 act('add')
 act('assign')
 act('remove')
 assert(!/Draft|Finalise|Reopen/.test(byId('church').innerText),'simple workflow')
 const savedNames=names().join()
 await byId('refreshPage').onclick()
 assert(!byId('church').hidden&&names().join()===savedNames&&cloudForm.hidden,'PA keeps online month')
 window.confirm=()=>false
 act('generate')
 assert(names().join()===savedNames,'regeneration cancelled')
 window.confirm=()=>true
 for(const period of ['2027-01','2026-12']){
   byId('period').value=period
   byId('period').dispatchEvent(new Event('change',{bubbles:true}))
 }
 assert(names().join()===savedNames,'preserve month')
 assert(document.documentElement.scrollWidth<=innerWidth,'schedule overflow')
 tab(4)
 act('view')
 await queue
 const read=async s=>{const [iv,data]=remote.payload.split('.').map(unpack);return (await openRecord({iv,data}))[s]}
 assert((await read('budget')).expenses[0].paid===12,'paid')
 const plan=(await read('schedules'))[month]
 assert(plan.slots.length===13&&!plan.final,'saved')
 let blob,downloads=0
 const realURL=URL.createObjectURL
 URL.createObjectURL=b=>{blob=b;return 'blob:mock'}
 HTMLAnchorElement.prototype.click=function(){downloads++;assert(this.href.startsWith('blob:'),'export')}
 act('pdf')
 const raw=await blob.text()
 assert(raw.startsWith('%PDF')&&raw.endsWith('%%EOF')&&blob.size>20000,'pdf')
  const offset=Number(raw.split('startxref')[1].split('%%')[0])
 assert(await blob.slice(offset,offset+4).text()==='xref','PDF offset')
 let shared
 const mockShare=(canShare,share)=>Object.defineProperties(navigator,{
   canShare:{configurable:true,value:canShare},share:{configurable:true,value:share}
 })
 mockShare(({files})=>files[0].type==='image/png',({files})=>{shared=files[0]})
 act('share')
 assert(shared instanceof File&&shared.name==='Jadual-2026-12.png'&&downloads===1,'native file share')
 const bitmap=await createImageBitmap(shared)
 assert(bitmap.width===1754&&bitmap.height>500,'PNG dimensions')
 mockShare(()=>true,()=>Promise.reject(new DOMException('Cancelled','AbortError')))
 act('share')
 await Promise.resolve()
 assert(!document.querySelector('dialog[open]')&&downloads===1,'share cancellation')
 mockShare(()=>false,()=>{throw Error('should not share')})
 act('share')
 assert(downloads===1,'no automatic download')
 click('dialog[open] [value=download]')
 assert(downloads===2&&blob.type==='image/png','optional PNG')
 let printed=false
 window.print=()=>{printed=byId('printout').naturalHeight}
 act('print')
 while(!printed)await new Promise(resolve=>setTimeout(resolve,10))
 assert(printed<2480,'compact print')
 assert(plan.versions.length===2,'archives')
 tab(4)
 mockShare(()=>true,({files})=>{shared=files[0]})
 shared=null
 act('share')
 assert(shared?.name==='Jadual-2026-12.png','history share')
 act('versions')
 act('close')
 const before=JSON.stringify(plan)
 tab(2)
 act('toggle')
 act('delete')
 await queue
 assert(JSON.stringify((await read('schedules'))[month])===before,'historical snapshot')
 const s=defaults()[0]
 const m={id:'1',name:'One',avail:{Sunset:'Preferred'},away:[],active:true}
 const n={...m,id:'2',name:'Two',avail:{Sunset:'Available'}}
 const test={members:[n,m],sessions:[s],schedules:{}}
 const first=generate('2026-12',test)
 assert(first.slots[0].people[0].id==='1'&&count(first,'1')===2,'fair rotation')
 test.schedules['2026-11']={slots:[{date:'2026-11-28',people:[m],sid:s.id}]}
 assert(generate('2026-12',test).slots[0].people[0].id==='2','history rotation')
 m.active=false
 n.avail.Sunset='Unavailable'
 assert(!generate('2026-12',test).slots[0].people.length,'insufficient')
 const team=Array.from({length:6},(_,i)=>({...m,id:String(i),active:true,always:true,avail:{}}))
 const full={sessions:defaults(),members:team,schedules:{}}
 const regular=generate('2026-12',full)
 for(const member of team){
   const jobs=regular.slots.filter(x=>x.people.some(p=>p.id===member.id))
   assert(jobs.length===2&&jobs[0].sid!==jobs[1].sid,'balanced sessions')
   assert(Date.parse(week(jobs[1].date))-Date.parse(week(jobs[0].date))>=120960000,'weekend break')
 }
 full.sessions[0].min=2
 const double=generate('2026-12',full)
 assert(double.slots.filter(x=>x.sid==='Sunset').every(x=>new Set(x.people.map(p=>p.id)).size===2),'two required')
 full.members=team.slice(0,1)
 const short=generate('2026-12',full)
 assert(short.slots.every(x=>x.people.length===1),'shortage never duplicates')
 startChurch({...full,schedules:{[month]:short}})
 tab(1)
 assert(byId('sheet').innerText.includes('No Available Member'),'shortage warning')
 const savedKey=key
 key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['decrypt'])
 let blocked=false
 try{await read('budget')}catch{blocked=true}
 assert(blocked,'isolation')
 key=savedKey
 assert(document.documentElement.scrollWidth<=innerWidth,'overflow')
 cloud.values.budget.incomes[0].amount=999
 persist({budget:cloud.values.budget})
 await queue
 await signIn()
 assert(cloud.values.budget.incomes[0].amount===999&&cloud.values.schedules[month],'online reload')
 cloud.values.budget.incomes[0].amount=0
 await byId('refreshPage').onclick()
 assert(cloud.values.budget.incomes[0].amount===999&&cloudForm.hidden&&!byId('logout').hidden,'PA stays online')
 remote.revision++
 syncCloud()
 await queue.catch(()=>{})
 assert(cloud.failed,'remote conflict')
 const tables={}
 window.fetch=async(url,options)=>{
   const table=url.split('?')[0].split('/').pop()
   if(options.method!=='GET')tables[table]=JSON.parse(options.body)
   return {ok:true,json:async()=>tables[table]?[tables[table]]:[]}
 }
 await Bank.start()
 click('#modules button:nth-child(3)')
 const q=s=>document.querySelector('#bank '+s)
 const waitSave=async()=>{while(pending)await new Promise(r=>setTimeout(r,5))}
 const accounts=Bank.seed().accounts
 const sample='Maybank\nAccount 2653\nCurrent Balance (509,957.53)\nAvailable Balance 40,042.47\nLedger Balance 80.00'
 const [match]=Bank.parse(sample,accounts)
 assert(match.id==='a1'&&match.current==='-509957.53'&&match.available==='40042.47','sample '+JSON.stringify(match))
 assert(!Bank.parse(sample,[...accounts,accounts[1]])[0].id,'duplicate alias')
 const [rhb]=Bank.parse('RHB\n03 January 2026\nAccount 123-456-7890\nCurrent Balance\n-21.00\nAvailable Balance RM 15.23',[{...accounts[4],number:'1234567890'}])
 assert(rhb.id==='a4'&&rhb.date==='2026-01-03'&&rhb.current==='-21.00'&&rhb.available==='15.23','full number '+JSON.stringify(rhb))
 const terms=Bank.seed()
 terms.accounts[1].terms.push({from:'2026-07-01',rate:610,pay:500})
 assert(Bank.snapshot(terms,'2026-06-30')[0].rows[1].rate===540&&Bank.snapshot(terms,'2026-07-01')[0].rows[1].pay===500,'effective dates')
 assert(Bank.parse('Public Bank\n2422\nCredit Limit 250.00\nLedger Balance 120.00',accounts)[0].available==null,'ignore unrelated amounts')
 assert(Bank.parse('Alliance Bank\nCurrent Balance Available Balance\n1151 -123.45 200.00\n0344 10.00 30.00',accounts)[1].available==='30.00','multi')
 const g=Bank.snapshot(Bank.seed(),'2026-01-01')
 assert(Bank.cells(g[0],g[0].rows[0])[4]==='Nil','non OD')
 assert(Bank.total([{rate:null,available:10},{rate:null,available:20}])==='0.30','exact')
 const [kb,cmg]=Bank.snapshot(Bank.seed(),'2026-01-01')
 for(const account of [...kb.rows,...cmg.rows]){
   account.available=0
   if(account.rate!=null)account.current=-50995753
 }
 kb.rows[0].available=10000
 kb.rows[1].available=4004247
 kb.rows[2].available=-4250
 cmg.rows[0].available=50000
 cmg.rows[1].available=20003
 assert(Bank.cells(kb,kb.rows[0])[7]==='40,099.97','KB available subtotal')
 assert(Bank.cells(cmg,cmg.rows[0])[7]==='700.03','CMG available subtotal')
 assert(Bank.total([...kb.rows,...cmg.rows])==='40,800.00','group available subtotal')
 const editBal=async(key,v,id='a1',command='Enter')=>{
   const cell=q('[data-do='+key+'][data-id='+id+']')
   cell.click()
   const input=cell.querySelector('input')
   assert(document.activeElement===input&&cell.parentElement.offsetHeight===27,'inline focus '+key+' '+id+' '+document.activeElement.tagName+' '+cell.parentElement.offsetHeight)
   input.value=v
   if(command==='blur')q('[name=date]').focus()
   else input.dispatchEvent(new KeyboardEvent('keydown',{key:command,bubbles:true}))
   await waitSave()
 }
 assert(!q('tbody tr [data-col="5"]').hasAttribute('data-do')&&!q('td:is([data-col="4"],[data-col="7"])[data-do]'),'locked cells')
 await editBal('available','40042.47','a1','blur')
 await editBal('current','-509957.53')
 await editBal('current','100','a1','Escape')
 assert(tables.bank_reports.revision===2&&q('[data-do=current][data-id=a1]').textContent==='(509,957.53)','cancel')
 assert(q('table').innerText.includes('550,000.00')&&q('[data-col="7"]').innerText.includes('Incomplete'),'OD')
 assert(!q('#bankpaper :is(tfoot,button,input)')&&q('tbody').rows.length===9,'report only')
 assert(q('.paperTitle th').colSpan===6&&q('.paperTitle th:last-child').colSpan===3,'split title')
 assert(q('thead tr:last-child th').textContent===''&&q('thead tr:last-child').offsetHeight===41,'header size')
 assert(q('tbody tr').offsetHeight===27,'row height '+q('tbody tr').offsetHeight)
 for(const cell of q('table').querySelectorAll('td,th')){
   const css=getComputedStyle(cell)
   assert(css.color==='rgb(0, 0, 0)'&&css.backgroundColor==='rgb(255, 255, 255)','monochrome')
   if(cell.rowSpan>1)assert(css.textAlign==='center','merged alignment')
   if(cell.matches('[data-col="8"]'))assert(css.fontStyle==='italic','repayment')
 }
 const changeDate=d=>{const t=q('[name=date]');t.value=d;t.dispatchEvent(new Event('change',{bubbles:true}))}
 const oldDate=q('[name=date]').value
 changeDate('2020-01-02')
 assert(!q('table').innerText.includes('550,000.00'),'fresh')
 click('#bank [data-do=tab][data-id="1"]')
 q('[data-do=accounts][data-id=a1]').click()
 q('[name=rate]').value='9.10'
 q('form').requestSubmit()
 await waitSave()
 q('[data-do=tab][data-id="2"]').click()
 assert(q('table').innerText.includes('9.10%'),'settings')
 changeDate(oldDate)
 await Bank.refresh()
 assert(!q('table').innerText.includes('9.10%')&&q('table').innerText.includes('550,000.00'),'snapshot')
 assert(!tables.bank_reports.payload.includes('MBB'),'encrypted')
 await Bank.exportReport(1)
 assert((await blob.text()).includes('842 595'),'pdf landscape')
 await Bank.exportReport(2)
 assert((await blob.slice(0,2).text())==='PK','xlsx')
 let caption,copied
 mockShare(()=>true,({files,text})=>{shared=files[0];caption=text})
 await Bank.exportReport(3)
 assert(caption==='Group Bank Balance @ '+oldDate.split('-').reverse().join('/'),'caption date')
 const png=await createImageBitmap(shared)
 assert(shared.name.startsWith('Group-Bank')&&png.width===3400&&png.height===1308,'png')
 const probe=document.createElement('canvas')
 probe.width=png.width;probe.height=png.height
 const pixels=probe.getContext('2d')
 pixels.drawImage(png,0,0)
 for(const [x,y,w,h] of [[0,0,3400,24],[0,1284,3400,24],[0,0,24,1308],[3376,0,24,1308]]){
  assert(pixels.getImageData(x,y,w,h).data.every(v=>v===255),'opaque white margin')
 }
 assert(pixels.getImageData(24,24,1,1).data[0]===0,'border starts at margin')
 changeDate('2020-01-02')
 await Bank.exportReport(3)
 assert(caption==='Group Bank Balance @ 02/01/2020','historical caption')
 mockShare(data=>!data.text,({files,text})=>{shared=files[0];caption=text})
 await Bank.exportReport(3)
 assert(!caption&&shared.name.endsWith('2020-01-02.png'),'image-only fallback')
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:text=>{copied=text}}})
 q('[data-do=caption]').click()
 assert(copied==='Group Bank Balance @ 02/01/2020','copy caption')
 changeDate(oldDate)
 printed=false
 await Bank.exportReport(0)
 assert(printed,'print')
 assert(document.documentElement.scrollWidth<=innerWidth,'bank overflow')
 URL.createObjectURL=realURL
 async function testReflex(){
  const source=await new Promise((resolve,reject)=>{
   const req=new XMLHttpRequest()
   req.open('GET',window.rhbImage)
   req.responseType='blob'
   req.onload=()=>resolve(new File([req.response],'reflex.jpeg',{type:'image/jpeg'}))
   req.onerror=reject
   req.send()
  })
  const others=()=>[...document.querySelectorAll('#bankpaper td[data-do]:not([data-id=a4])')].map(td=>td.textContent).join('|')
  const before=others()
  await Bank.recognize([source])
  assert(q('.candidate select')?.value==='a4'&&q('.candidate select').options.length===2,'only RHB Sales selected')
  const values=['current','available'].map(key=>q('#verify [name='+key+']').value)
  assert(values.every(Boolean)&&values.join(',')===window.rhbAmounts,'both Reflex columns')
  q('#verify').requestSubmit()
  await waitSave()
  await Bank.refresh()
  const cell=q('[data-do=available][data-id=a4]')
  assert(cell.textContent===Bank.money(Bank.cents(values[1]))&&before===others(),'only RHB saved')
  for(const col of [4,5])assert(cell.parentElement.querySelector('[data-col="'+col+'"]').textContent==='Nil','RHB non-OD')
  q('[data-do=tab][data-id="1"]').click()
  q('[data-do=accounts][data-id=""]').click()
  q('[name=name]').value='Second RHB'
  q('[name=bank]').value='RHB Bank'
  q('form').requestSubmit()
  await waitSave()
  q('[data-do=tab][data-id="0"]').click()
  changeDate(future(12))
  await waitSave()
  await Bank.recognize([source])
  const selection=q('.candidate select')
  assert(selection.value===''&&selection.options.length===3&&q('.candidate output').textContent==='Select RHB account','multiple RHB accounts require confirmation')
  q('[data-do=discard]').click()
 }
 async function testMaybank(){
  const image=new Image()
  image.src=window.testImage
  await image.decode()
  const canvas=document.createElement('canvas')
  canvas.width=image.width;canvas.height=image.height
  canvas.getContext('2d').drawImage(image,0,0)
  const source=new File([await new Promise(r=>canvas.toBlob(r))],'fixture.png',{type:'image/png'})
  await Bank.recognize([source])
  const preview=[...document.querySelectorAll('#verify .candidate')]
  assert(preview.length===4,'four Maybank rows')
  const extracted=preview.map((div,i)=>{
   const id=['a7','a0','a1','a2'][i]
   assert(div.querySelector('select').value===id&&['Matched','Verify account'].includes(div.querySelector('output').textContent),'Maybank match '+i)
   assert(div.querySelector('b').textContent.startsWith(i?'KB':'CMG')&&/\d{12}$/.test(div.querySelector('b').textContent),'company and reference '+i)
   return ['current','available'].map(key=>div.querySelector('[name='+key+']').value)
  })
  if(window.expectedAmounts)assert(extracted.flat().join(',')===window.expectedAmounts,'Maybank amounts')
  const untouched=amount('a3')
  q('#verify').requestSubmit()
  await waitSave()
  await Bank.refresh()
  assert(amount('a3')===untouched,'other bank preserved')
  const availableCents=extracted.map(pair=>Bank.cents(pair[1]))
  const totals=[...document.querySelectorAll('#bankpaper td[data-col="7"]')]
  assert(totals[0].textContent.startsWith(Bank.money(availableCents.slice(1).reduce((s,n)=>s+n,0)))&&
   totals[1].textContent.startsWith(Bank.money(availableCents[0])),'Maybank company totals')
  for(const [i,id] of ['a7','a0','a1','a2'].entries()){
   const [current,available]=extracted[i].map(Bank.cents)
   const row=q('[data-do=available][data-id='+id+']').parentNode
   assert(amount(id)===Bank.money(available),'saved available '+i)
   assert(row.querySelector('[data-col="5"]').textContent===(i<2?'Nil':Bank.money(current)),'saved ledger '+i)
   assert(row.querySelector('[data-col="4"]').textContent===(i<2?'Nil':Bank.money(available-current)),'saved limit '+i)
  }
 }
 const cv=document.createElement('canvas'),ctx=cv.getContext('2d')
 cv.width=1000;cv.height=400
 ctx.fillStyle='white';ctx.fillRect(0,0,1000,400)
 ctx.fillStyle='black';ctx.font='36px Arial'
 sample.replace('2653','7613').split('\n').forEach((s,i)=>ctx.fillText(s,40,60+i*65))
 const file=new File([await new Promise(r=>cv.toBlob(r))],'bank.png',{type:'image/png'})
 window.alert=m=>{throw Error(m)}
 await Bank.recognize([file])
 assert(q('.candidate select')?.value==='a2'&&q('[name=current]').value==='-509957.53'&&q('[name=available]').value==='40042.47','ocr '+q('#verify')?.innerHTML)
 q('#verify').requestSubmit()
 await waitSave()
 assert(q('[data-do=available][data-id=a2]').textContent==='40,042.47','confirm')
 await editBal('available','(12.34)','a2')
 await editBal('available','0.10','a0','blur')
 await Bank.refresh()
 assert(q('[data-do=available][data-id=a2]').textContent==='(12.34)'&&q('[data-col="7"]').textContent.includes('40,030.23'),'correct screenshot and recalculate')
 const rapid=q('[data-do=available][data-id=a0]')
 rapid.click()
 rapid.querySelector('input').value='10.00'
 const nextCell=q('[data-do=available][data-id=a1]')
 nextCell.focus()
 nextCell.click()
 nextCell.querySelector('input').value='20.00'
 nextCell.querySelector('input').blur()
 await waitSave()
 await Bank.refresh()
 assert(q('[data-col="7"]').textContent.includes('17.66'),'consecutive saves')
 const future=offset=>new Date(Date.parse(oldDate)+offset*86400000).toISOString().slice(0,10)
 const amount=(id,key='available')=>q('[data-do='+key+'][data-id='+id+']').textContent
 const beforeCopy=tables.bank_reports.revision
 changeDate(future(5))
 await waitSave()
 assert(tables.bank_reports.revision===beforeCopy+1,'automatically saved across gap')
 await Bank.refresh()
 assert(amount('a1','current')==='(509,957.53)'&&amount('a1')==='20.00','both balances copied')
 assert(amount('a2')==='(12.34)'&&amount('a3')==='Pending','negative and never entered')
 assert(q('table').innerText.includes('509,977.53')&&q('[data-col="7"]').textContent.includes('17.66'),'copied calculations')
 assert(q('table').innerText.includes('9.10%'),'new date uses applicable settings')
 await editBal('available','0','a1')
 changeDate(oldDate)
 assert(amount('a1')==='20.00','original unchanged')
 await editBal('available','99','a1')
 changeDate(future(2))
 await waitSave()
 assert(amount('a1')==='99.00','backfill ignores later reports')
 const savedRevision=tables.bank_reports.revision
 changeDate(future(5))
 await waitSave()
 assert(amount('a1')==='-'&&tables.bank_reports.revision===savedRevision,'existing date preserved without duplicate')
 changeDate(future(10))
 await waitSave()
 assert(amount('a1')==='-'&&amount('a0')==='10.00','latest zero preserved')
 await Bank.recognize([file])
 q('#verify').requestSubmit()
 await waitSave()
 assert(amount('a2')==='40,042.47'&&amount('a1')==='-'&&amount('a0')==='10.00','OCR only updates matched account')
 changeDate(future(5))
 assert(amount('a2')==='(12.34)','previous report unaffected by OCR')
 ctx.fillStyle='white';ctx.fillRect(0,0,1000,400)
 ctx.fillStyle='black'
 sample.replace('2653','9988').split('\n').forEach((s,i)=>ctx.fillText(s,40,60+i*65))
 const unknown=new File([await new Promise(r=>cv.toBlob(r))],'unknown.png',{type:'image/png'})
 await Bank.recognize([unknown])
 const choose=q('.candidate select')
 assert(!choose.value,'unknown number needs verification')
 choose.value='a2'
 choose.dispatchEvent(new Event('change',{bubbles:true}))
 assert(!q('.remember').hidden,'offer mapping')
 q('[name=remember]').checked=true
 q('#verify').requestSubmit()
 await waitSave()
 await Bank.refresh()
 await Bank.recognize([unknown])
 assert(q('.candidate select').value==='a2','confirmed mapping survives refresh')
 q('[data-do=discard]').click()
 
 if(window.testImage)await testMaybank()
 if(window.rhbImage)await testReflex()
 let snapshot={revision:0}
 window.fetch=async(url,options)=>{
  const {expected,records}=JSON.parse(options.body)
  if(records){
   assert(expected===snapshot.revision,'schedule revision')
   snapshot={...records,revision:expected+1}
  }
  return {ok:true,json:async()=>snapshot}
 }
 const w=s=>document.querySelector('#work '+s)
 const workClick=async a=>{w('[data-action="'+a+'"]').click();await waitSave()}
 const selectMonth=async m=>{
  const input=w('[name=month]')
  input.value=m
  input.dispatchEvent(new Event('change',{bubbles:true}))
  await waitSave()
 }
 click('#modules button:nth-child(4)')
 await waitSave()
 await selectMonth('2027-01')
 assert(w('.wgrid').querySelectorAll('button').length===38,'January tasks')
 assert(!snapshot.tasks.includes('Submit Payroll'),'encrypted schedule')
 assert(w('.wsheet').scrollWidth<=innerWidth,'work width')
 const payroll=()=>Array.from(w('.wgrid').querySelectorAll('button')).find(b=>b.textContent.includes('Submit Payroll'))
 payroll().click()
 w('[name=done]').checked=true
 w('form').requestSubmit()
 await waitSave()
 await Work.refresh()
 assert(payroll().textContent.includes('✓'),'saved completion')
 await selectMonth('2027-04')
 assert(!payroll().textContent.includes('✓')&&payroll().parentNode.firstChild.textContent==='3','Sunday payroll')
 click('#work nav button:last-child')
 await workClick('new')
 w('[name=name]').value='Test holiday'
 w('[name=date]').value='2027-04-02'
 w('[name=end]').value='2027-04-03'
 w('[name=off]').checked=true
 w('[name=art]').value='Easter'
 w('form').requestSubmit()
 await waitSave()
 click('#work nav button')
 assert(w('.wspark')&&payroll().parentNode.firstChild.textContent==='1','holiday chain')
 let exported
 downloadFile=file=>exported=file
 window.print=()=>printed=byId('printout').querySelector('canvas').width
 await workClick('pdf')
 await workClick('print')
 assert(exported.size>10000&&printed===3480,'work export')
 await selectMonth('2027-01')
 assert(payroll().textContent.includes('✓'),'history')
 window.print=()=>printed=byId('printout').children.length
 await workClick('print')
 assert(printed===1,'January fits one page')
 click('#work nav button:nth-child(2)')
 await workClick('new')
 w('[name=name]').value='Annual check'
 w('[name=freq]').value='Yearly'
 w('[name=day]').value=12
 w('[name=pics]').checked=true
 w('form').querySelectorAll('[name=pics]')[1].checked=true
 w('form').requestSubmit()
 await waitSave()
 click('#work nav button')
 assert(w('.wgrid').textContent.includes('Annual check (EA, MM)'),'multiple PICs')
 const view=w('[name=view]')
 view.value='1'
 view.dispatchEvent(new Event('change',{bubbles:true}))
 assert(w('.wlist')&&w('.wlist').scrollWidth<=innerWidth,'daily list')
 log('PASS '+blob.size+' width '+innerWidth)
}catch(err){log('FAIL '+err+' '+err.stack)}
})()
