const html=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const display=d=>d.split('-').reverse().join('-')
const monthName=k=>new Date(k+'-01').toLocaleString('ms-MY',{month:'long',year:'numeric',timeZone:'UTC'}).toUpperCase()
const title='JADUAL PENGGILIRAN KIRAAN PUNGUTAN WANG MINGGUAN'
const days='Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')
const time=t=>((+t.slice(0,2)%12)||12)+'.'+t.slice(3)+(t<'12'?' AM':' PM')
const label=s=>s.name+' – '+time(s.time)
const btn=(a,t,v='',cls='')=>`<button type="button" class="${cls}" data-act="${a}" data-v="${html(v)}">${html(t)}</button>`
const option=(v,t,selected)=>`<option value="${html(v)}" ${selected?'selected':''}>${html(t)}</option>`
const check=(n,t,v)=>`<label><input type="checkbox" name="${n}" ${v?'checked':''}> ${t}</label>`
const field=(n,t,v='',extra='required maxlength="60"')=>`<label>${t}<input name="${n}" value="${html(v)}" ${extra}></label>`
const dateField=(n,t,d='')=>`<label>${t}<span class="dates"><input name="${n}" placeholder="DD-MM-YYYY" maxlength="10" value="${display(d)}"><input aria-label="Calendar" type="date" value="${d}" onchange="this.previousElementSibling.value=display(this.value)"></span></label>`
function parseDate(v){
  if(!v)return ''
  const d=display(v.trim())
  if(!/^\d{4}-\d\d-\d\d$/.test(d)||isNaN(Date.parse(d))||iso(new Date(d))!==d)throw Error('Enter a valid DD-MM-YYYY date.')
  return d
}
function table(headers,rows){
  return '<div class="scroller"><table><thead><tr>'+headers.map(t=>'<th>'+html(t)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function grid(plan){
  const weeks=[...new Set(plan.slots.map(x=>week(x.date)))]
  return weeks.map(w=>plan.columns.map(s=>plan.slots.find(x=>x.sid===s.id&&week(x.date)===w)))
}
const scheduleDate=d=>d.slice(8)+'.'+d.slice(5,7)+'.'+d.slice(0,4)

// Use identical column spans and line order on screen and in downloads.
function scheduleRows(plan){
  const rows=[]
  const add=(kind,cells)=>rows.push({kind,cells})
  const cell=(text,span=1)=>({lines:[text],span})
  const indices=new Map(plan.slots.map((x,i)=>[x,i]))
  for(let offset=0;offset<plan.columns.length;offset+=3){
    const sessions=plan.columns.slice(offset,offset+3)
    const group=[]
    for(const s of sessions){
      const heading=s.date?'MISA KHAS':s.day===0?'MISA MINGGU':s.day===6?'MISA SABTU':'MISA '+days[s.day].toUpperCase()
      if(group.at(-1)?.lines[0]===heading)group.at(-1).span++
      else group.push(cell(heading))
    }
    add('group',group)
    add('time',sessions.map(s=>cell(label(s).toUpperCase())))
    for(const weekend of grid(plan)){
      const slots=weekend.slice(offset,offset+3)
      if(!slots.some(Boolean))continue
      const dates=[]
      slots.forEach((x,i)=>{
        const sunday=sessions[i].day===0&&!sessions[i].date
        if(i&&sunday&&sessions[i-1].day===0&&!sessions[i-1].date&&slots[i-1]?.date===x?.date)dates.at(-1).span++
        else dates.push(cell(x?scheduleDate(x.date):''))
      })
      add('dates',dates)
      add('members',slots.map((x,i)=>{
        if(!x)return cell('')
        const short=Math.max(0,sessions[i].min-x.people.length)
        const lines=x.people.map(p=>p.name.toUpperCase())
        if(short)lines.push('No Available Member'+(short>1?' × '+short:''))
        return {lines,span:1,x,index:indices.get(x),short,room:x.people.length<sessions[i].max}
      }))
      add('gap',[cell('',sessions.length)])
    }
  }
  return rows
}
function sheetTable(plan){
  let markup='',missing=0
  for(const {kind,cells} of scheduleRows(plan)){
    if(kind==='gap')continue
    if(kind==='group')markup+=(markup?'</table>':'')+'<table><colgroup>'+'<col>'.repeat(cells.reduce((n,c)=>n+c.span,0))+'</colgroup><thead>'
    if(kind==='dates')markup+='<tbody>'
    const tag=['group','time'].includes(kind)?'th':'td'
    markup+='<tr class="sheet-'+kind+'">'
    for(const {lines,span,x,index,short,room} of cells){
      let content=html(lines[0])
      if(x){
        missing+=short
        content=x.people.map((p,j)=>btn('assign',p.name,index+','+j,p.locked?'name locked':'name')).join('')
        if(short)content+='<div class="warn">'+html(lines.at(-1))+'</div>'
        if(room&&(!x.people.length||x.people.every(p=>p.locked)))content+=btn('assign','Add',index,'add')
      }
      markup+='<'+tag+' colspan="'+span+'">'+content+'</'+tag+'>'
    }
    markup+='</tr>'
    if(kind==='time')markup+='</thead>'
    if(kind==='members')markup+='</tbody>'
  }
  return {markup:markup+'</table>',missing}
}
function count(plan,id,sid){
  return plan.slots.filter(x=>(!sid||x.sid===sid)&&x.people.some(p=>p.id===id)).length
}
let month=iso(new Date(Date.now()-new Date().getTimezoneOffset()*60000)).slice(0,7), tab=0
function startChurch(state){
  const {members,sessions,schedules}=state, root=byId('church'), dialog=byId('editor')
  const tabs=['Monthly Schedule','Member Registration','Mass Settings','Schedule History']
  let filter='',yearFilter='',person='',plan
  function archive(current){
    const {versions=[],...snapshot}=current
    return [...versions,structuredClone(snapshot)]
  }
  const save=name=>{persist({[name]:state[name]});render()}
  function modal(heading,body,submit,button='Save'){
    dialog.innerHTML=`<form><div class="line"><h2>${html(heading)}</h2>${btn('close','Close')}</div>${body}<output></output>${submit?'<button class="blue">'+button+'</button>':''}</form>`
    const form=dialog.firstChild
    form.onsubmit=e=>{
      e.preventDefault()
      try{submit(new FormData(form));dialog.close()}catch(err){form.querySelector('output').value=err.message}
    }
    dialog.showModal()
    return form
  }
  function profile(id){
    const m=members.find(x=>x.id===id)||{id:crypto.randomUUID(),active:true,
      avail:Object.fromEntries(sessions.filter(s=>s.active).map(s=>[s.id,'Available'])),away:[]}
    const range=([a,b]=[])=>'<div class="range">'+dateField('from','From',a)+dateField('to','To (optional)',b)+btn('removeRange','×')+'</div>'
    const form=modal(id?'Edit member':'Register member',field('name','Member name',m.name)+check('active','Active',m.active)+check('always','Always available except dates below',m.always)+
      sessions.map(s=>`<label>${html((s.date?display(s.date):days[s.day])+' '+label(s))}<select name="${s.id}">${['Unavailable','Available','Preferred'].map(v=>option(v,v,m.avail[s.id]===v)).join('')}</select></label>`).join('')+
      '<strong>Temporary unavailable dates</strong><div id="ranges">'+m.away.map(range).join('')+'</div>'+btn('range','+ Add date or range')+field('remarks','Remarks',m.remarks,'maxlength="500"'),f=>{
        const away=f.getAll('from').map((v,i)=>{
          const a=parseDate(v),b=parseDate(f.getAll('to')[i])||a
          if(!a||a>b)throw Error('Check the start and end dates.')
          return [a,b]
        })
        const name=f.get('name').trim()
        if(!name)throw Error('Enter a name.')
        Object.assign(m,{name,active:f.has('active'),always:f.has('always'),remarks:f.get('remarks'),away,avail:Object.fromEntries(sessions.map(s=>[s.id,f.get(s.id)]))})
        if(!id)members.push(m)
        save('members')
      })
    form.querySelector('[data-act=range]').onclick=()=>byId('ranges').insertAdjacentHTML('beforeend',range())
  }
  function mass(id){
    const s=sessions.find(x=>x.id===id)||{id:crypto.randomUUID(),active:true,day:0,time:'08:00',min:1,max:2}
    modal('Mass settings',field('name','Mass name / language',s.name)+field('language','Language (optional)',s.language,'maxlength="40"')+
      '<label>Weekly day<select name="day">'+days.map((d,i)=>option(i,d,s.day===i)).join('')+'</select></label>'+
      dateField('date','Special date (overrides weekly day)',s.date)+field('time','Time',s.time,'type="time" required')+
      ['min','max'].map(n=>field(n,n==='min'?'Minimum members':'Maximum members',s[n],'type="number" min="1" required')).join('')+
      check('active','Active',s.active),f=>{
        const v=Object.fromEntries(f)
        if(!v.name.trim()||+v.min>+v.max)throw Error('Check the name and staffing limits.')
        Object.assign(s,v,{date:parseDate(v.date),active:f.has('active'),min:+v.min,max:+v.max,day:+v.day})
        if(!id)sessions.push(s)
        save('sessions')
      })
  }
  function availabilityReview(){
    const active=sessions.filter(s=>s.active&&(!s.date||s.date.startsWith(month)))
    const excluded=active.length?members.filter(m=>m.active&&!m.always&&
      !active.some(s=>['Available','Preferred'].includes(m.avail[s.id]))):[]
    return {active,excluded}
  }
  function schedule(){
    let out='<div class="line"><input aria-label="Schedule month" type="month" id="period" value="'+month+'">'
    const {excluded}=availabilityReview()
    if(excluded.length)out+=btn('review','Review availability ('+excluded.length+')','','warnReview')
    if(!plan)return out+btn('generate','Generate Schedule','','blue')+'</div><p>Register members and check Mass settings before generating. Schedules save automatically.</p>'
    out+=btn('generate','Regenerate Schedule')+btn('edit','Edit Schedule')+
      btn('print','Print')+btn('pdf','Export PDF')+shareButton()+'</div>'
    const {markup,missing}=sheetTable(plan)
    if(missing)out+='<p class="warn">'+missing+' unfilled duties. Check member availability and regenerate, or assign manually.</p>'
    out+='<section id="sheet"><h3>'+title+'<br>'+monthName(month)+'</h3>'+markup+'</section>'
    const year=Object.entries(schedules).filter(([k])=>k.startsWith(month.slice(0,4))).map(([,v])=>v)
    return out+'<h3>Monthly duty summary</h3>'+table(['Member',...plan.columns.map(s=>s.name),'Month','Year'],members.map(m=>[html(m.name),...plan.columns.map(s=>count(plan,m.id,s.id)),count(plan,m.id),year.reduce((a,v)=>a+count(v,m.id),0)]))
  }
  function history(){
    const names=new Map()
    for(const v of Object.values(schedules))for(const x of v.slots)for(const p of x.people)names.set(p.id,p.name)
    for(const m of members)names.set(m.id,m.name)
    const years=[...new Set(Object.keys(schedules).map(k=>k.slice(0,4)))].sort().reverse()
    return '<div class="line"><select id="yearFilter">'+option('','All years')+years.map(y=>option(y,y,y===yearFilter)).join('')+'</select><input id="filter" aria-label="History month" type="month" value="'+filter+'">'+btn('clear','All months')+'<select id="person">'+option('','All members')+[...names].map(([id,n])=>option(id,n,id===person)).join('')+'</select></div>'+
      table(['Month','Duties','Schedule'],Object.keys(schedules).sort().reverse().filter(k=>k.startsWith(yearFilter)&&(!filter||k===filter)&&(!person||count(schedules[k],person))).map(k=>{
        const v=schedules[k]
        return [monthName(k),person?v.slots.filter(x=>x.people.some(p=>p.id===person)).map(x=>scheduleDate(x.date)+' '+html(label(v.columns.find(s=>s.id===x.sid)))).join('<br>'):v.slots.reduce((a,x)=>a+x.people.length,0),btn('view','View / Edit',k)+btn('print','Print',k)+btn('pdf','PDF',k)+shareButton(k)+(v.versions?.length?btn('versions','Previous versions',k):'')]
      }))
  }
  function render(){
    plan=schedules[month]
    root.innerHTML='<nav>'+tabs.map((t,i)=>btn('tab',t,i,i===tab?'blue':'')).join('')+'</nav><section class="panel">'+[
      schedule,
      ()=>btn('member','+ Register member','','blue')+table(['Member','Status','Availability','Remarks','Actions'],members.map(m=>[html(m.name),m.active?'Active':'Inactive',m.always?'Always available':html(sessions.filter(s=>m.avail[s.id]&&m.avail[s.id]!=='Unavailable').map(s=>s.name).join(', ')||'None'),html(m.remarks),btn('member','Edit',m.id)+btn('toggle',m.active?'Deactivate':'Activate',m.id)+btn('delete','Delete',m.id)])),
      ()=>btn('mass','+ Add Mass','','blue')+table(['Mass','Day / special date','Language','Members','Status',''],sessions.map(s=>[html(label(s)),s.date?display(s.date):days[s.day],html(s.language),s.min+' – '+s.max,s.active?'Active':'Inactive',btn('mass','Edit',s.id)])),
      history
    ][tab]()+'</section>'
  }
  function assign(value){
    const [i,j]=value.split(','),x=plan.slots[i],p=x.people[j],s=plan.columns.find(c=>c.id===x.sid)
    const ok=(m,y)=>eligible(m,{id:y.sid},y.date)
    const canAdd=x.people.length<s.max
    const options=members.filter(m=>!x.people.some(a=>a.id===m.id)).sort((a,b)=>ok(b,x)-ok(a,x)||count(plan,a.id)-count(plan,b.id))
    const swaps=[]
    if(p)plan.slots.forEach((y,k)=>{
      if(y!==x&&!y.people.some(a=>a.id===p.id))y.people.forEach((q,l)=>{
        if(!q.locked&&!x.people.some(a=>a.id===q.id))swaps.push(option(k+','+l,scheduleDate(y.date)+' '+label(plan.columns.find(c=>c.id===y.sid))+' · '+q.name))
      })
    })
    modal(scheduleDate(x.date)+' · '+label(s),(p?'<strong>'+html(p.name)+'</strong>'+btn('lock',p.locked?'Unlock assignment':'Lock assignment',value):'')+
      (
      '<label>Member · monthly duties<select id="replacement">'+options.map(m=>option(m.id,m.name+' · '+count(plan,m.id)+(ok(m,x)?'':' · Unavailable'))).join('')+'</select></label><div class="line">'+
      (p?btn('change','Change member',value)+btn('remove','Remove',value):'')+(canAdd?btn('add','Add another member',value):'')+'</div>'+
      (swaps.length?'<select id="swap">'+swaps.join('')+'</select>'+btn('swap','Swap duties',value):'')))
  }
  function modify(a,v){
    const [i,j]=v.split(','),x=plan.slots[i],p=x.people[j]
    const allowed=(m,y)=>eligible(m,{id:y.sid},y.date)||confirm((m?.name||'Former member')+' is unavailable on '+scheduleDate(y.date)+'. Override?')
    if(a==='lock')p.locked=!p.locked
    else if(a==='remove')x.people.splice(+j,1)
    else if(a==='swap'){
      const [k,l]=byId('swap').value.split(','),y=plan.slots[k],q=y.people[l]
      if(!allowed(members.find(m=>m.id===p.id),y)||!allowed(members.find(m=>m.id===q.id),x))return
      x.people[j]=q
      y.people[l]=p
    }else{
      const m=members.find(m=>m.id===byId('replacement').value)
      if(!m)return alert('Register another member first.')
      if(!allowed(m,x))return
      x.people[a==='add'?x.people.length:j]={id:m.id,name:m.name}
    }
    dialog.close()
    save('schedules')
  }
  root.onchange=e=>{
    if(e.target.id==='period'&&/^\d{4}-\d\d$/.test(e.target.value))month=e.target.value
    if(e.target.id==='filter'){filter=e.target.value;yearFilter=''}
    if(e.target.id==='yearFilter'){yearFilter=e.target.value;filter=''}
    if(e.target.id==='person')person=e.target.value
    render()
  }
  root.onclick=dialog.onclick=e=>{
    const b=e.target.closest('[data-act]')
    if(!b)return
    const {act:a,v}=b.dataset
    if(a==='close')return dialog.close()
    if(a==='removeRange')return b.closest('.range').remove()
    if(a==='range')return
    if(a==='tab')tab=+v
    if(a==='clear')filter=yearFilter=''
    if(a==='member')return profile(v)
    if(a==='review'){
      const {active,excluded}=availabilityReview()
      return modal('Review availability','<p>These members have no available Mass this month. Select only those available for all listed sessions. Temporary absences still apply. For individual sessions, edit Member Registration.</p><strong>'+
        active.map(s=>html(label(s))).join(', ')+'</strong>'+excluded.map(m=>check(m.id,html(m.name),false)).join(''),f=>{
        for(const m of excluded)if(f.has(m.id))for(const s of active)m.avail[s.id]='Available'
        save('members')
      },'Save availability')
    }
    if(a==='mass')return mass(v)
    if(a==='toggle'||a==='delete'){
      const i=members.findIndex(m=>m.id===v)
      if(a==='toggle')members[i].active=!members[i].active
      else if(confirm('Delete this member? Saved duties will remain.'))members.splice(i,1)
      return save('members')
    }
    if(a==='generate'){
      if(plan&&!confirm('Regenerate '+monthName(month)+'? This replaces all unlocked assignments. Locked assignments will remain.'))return
      try{
        const next=generate(month,state,plan)
        if(!next.slots.length)return alert('No active Masses for this month.')
        if(plan)next.versions=archive(plan)
        schedules[month]=next
        return save('schedules')
      }catch(err){return alert(err.message)}
    }
    if(a==='assign')return assign(v)
    if(['lock','remove','swap','change','add'].includes(a))return modify(a,v)
    if(a==='edit')return modal('Select a Mass',plan.slots.map((x,i)=>btn('assign',scheduleDate(x.date)+' · '+label(plan.columns.find(c=>c.id===x.sid)),x.people.length?i+',0':i)).join(''))
    if(a==='versions')return modal(monthName(v),schedules[v].versions.map((old,i)=>
      '<strong>Version '+(i+1)+'</strong><div>'+['print','pdf'].map(t=>btn(t,t.toUpperCase(),v+','+i)).join('')+shareButton(v+','+i)+'</div>'+
      table(['Date','Mass','Members'],old.slots.map(x=>[scheduleDate(x.date),html(label(old.columns.find(s=>s.id===x.sid))),x.people.map(p=>html(p.name)).join(', ')]))
    ).reverse().join(''))
    if(['pdf','share','print'].includes(a)){
      const [k,i]=(v||month).split(',')
      if(dialog.open)dialog.close()
      return exportSheet(k,i===undefined?schedules[k]:schedules[k].versions[i],a)
    }
    if(a==='view'){tab=0;month=v}
    render()
  }
  render()
}

// Render once for matching A4, PDF and phone previews.
function exportSheet(k,v,format){
  const canvas=document.createElement('canvas')
  const W=1754,margin=80
  const c=canvas.getContext('2d')
  const styles={
    group:['#183753','#ffffff',36,70],
    time:['#eaf3fb','#183753',32,62],
    dates:['#DCE9F5','#183753',33,58],
    members:['#ffffff','#182533',33,66]
  }
  function wrap(text,width){
    const lines=[]
    let current=''
    for(const word of text.split(/\s+/)){
      if(current&&c.measureText(current+' '+word).width>width){
        lines.push(current)
        current=''
      }
      if(current)current+=' '
      for(const ch of word){
        if(c.measureText(current+ch).width>width){
          lines.push(current)
          current=''
        }
        current+=ch
      }
    }
    return [...lines,current]
  }
  const rows=scheduleRows(v)
  let height=216,unit
  for(const row of rows){
    if(row.kind==='gap'){row.height=16; height+=16; continue}
    if(row.kind==='group')unit=(W-2*margin)/row.cells.reduce((n,t)=>n+t.span,0)
    const [fill,ink,size,min]=styles[row.kind]
    Object.assign(row,{fill,ink,size,height:min})
    c.font='bold '+size+'px Arial'
    for(const cell of row.cells){
      cell.width=unit*cell.span
      cell.lines=cell.lines.flatMap(t=>wrap(t,cell.width-28))
      row.height=Math.max(row.height,cell.lines.length*(size+7)+16)
    }
    height+=row.height
  }
  const H=height+54
  canvas.width=W
  canvas.height=H
  c.fillStyle='white'
  c.fillRect(0,0,W,H)
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillStyle='#183753'
  c.font='bold 45px Arial'
  c.fillText(title,W/2,85,W-margin*2)
  c.font='bold 42px Arial'
  c.fillText(monthName(k),W/2,151)
  c.lineWidth=3
  c.strokeStyle='#C3D0DD'
  let y=216
  for(const row of rows){
    if(row.kind!=='gap'){
      let x=margin
      for(const {lines,width} of row.cells){
        c.fillStyle=row.fill
        c.fillRect(x,y,width,row.height)
        c.strokeRect(x,y,width,row.height)
        c.fillStyle=row.ink
        c.font='bold '+row.size+'px Arial'
        lines.forEach((t,n)=>c.fillText(t,x+width/2,y+row.height/2+(n-(lines.length-1)/2)*(row.size+7)))
        x+=width
      }
    }
    y+=row.height
  }
  if(format==='print'){
    const img=new Image()
    img.id='printout'
    img.onload=()=>{window.print();img.remove()}
    document.body.append(img)
    img.src=canvas.toDataURL()
    return
  }
  if(format==='share')return shareSchedule(canvas,k)
  const jpeg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.96).split(',')[1]),ch=>ch.charCodeAt(0))
  downloadFile(pdf(jpeg,W,H),'Jadual-'+k+'.pdf')
}
function downloadFile(blob,name){
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function shareButton(value=''){
  return '<button type="button" class="shareSchedule" data-act="share" data-v="'+html(value)+'">'+
    '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" style="vertical-align:middle;margin-right:6px">'+
    '<path fill="#118653" d="M12 1a11 11 0 1 1-5.3 20.6L1 23l1.5-5.6A11 11 0 0 1 12 1Z"/>'+
    '<path fill="white" d="M8 6c-1 0-2 1.5-2 3 0 3 5.3 9 10 9 1.6 0 2.5-1.4 2.5-2.8l-3.6-1.8-1.5 1.7a10 10 0 0 1-4.5-4.4l1.6-1.5L9 6Z"/></svg>Share to WhatsApp</button>'
}
async function shareSchedule(canvas,k){
  // Encode in the tap handler to keep user activation for mobile share sheets.
  const name='Jadual-'+k+'.png'
  let png
  try{
    const data=canvas.toDataURL('image/png')
    if(!data.startsWith('data:image/png;base64,'))throw Error()
    png=new Blob([Uint8Array.from(atob(data.split(',')[1]),ch=>ch.charCodeAt(0))],{type:'image/png'})
  }catch{
    alert('Could not create the schedule image. Try exporting the PDF.')
    return
  }
  let message='This browser cannot share image files directly. You can download the PNG and attach it in WhatsApp.'
  try{
    if(navigator.share&&navigator.canShare){
      const files=[new File([png],name,{type:png.type})]
      if(navigator.canShare({files})){
        await navigator.share({files})
        return
      }
    }
  }catch(error){
    if(error.name==='AbortError')return
    message='Sharing could not start. You can download the PNG and attach it in WhatsApp.'
  }
  const dialog=document.createElement('dialog')
  dialog.innerHTML='<form method="dialog"><h2>Share to WhatsApp</h2><p>'+message+'</p><div class="form-footer"><button class="btn">Cancel</button><button class="btn primary" value="download">Download PNG</button></div></form>'
  dialog.querySelector('[value=download]').onclick=()=>downloadFile(png,name)
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}
function pdf(jpeg,W,H,landscape=false){
  const size=landscape?[842,595]:[595,842]
  const scale=Math.min((size[0]-35)/W,(size[1]-36)/H)
  const draw='q '+W*scale+' 0 0 '+H*scale+' '+(size[0]-W*scale)/2+' '+(size[1]-18-H*scale)+' cm /Pic Do Q\n'
  const parts=['%PDF-1.4\n'], offsets=[]
  function object(...body){
    offsets.push(new Blob(parts).size)
    parts.push(offsets.length+' 0 obj\n',...body,'\nendobj\n')
  }
  object('<< /Type /Catalog /Pages 2 0 R >>')
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+size.join(' ')+'] /Resources << /XObject << /Pic 4 0 R >> >> /Contents 5 0 R >>')
  object('<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n',jpeg,'\nendstream')
  object('<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream')
  const start=new Blob(parts).size
  parts.push('xref\n0 6\n0000000000 65535 f \n',...offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n'),'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF')
  return new Blob(parts,{type:'application/pdf'})
}
