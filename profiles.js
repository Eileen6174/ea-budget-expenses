const byId=id=>document.getElementById(id)

const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
const encode=s=>new TextEncoder().encode(s)
let key, pending=0, queue=Promise.resolve()
async function seal(value){
  const iv=bytes(12)
  return {iv,data:await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encode(JSON.stringify(value)))}
}
async function openRecord({iv,data}){
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,data)))
}
function persist(){syncCloud()}
window.onbeforeunload=e=>{if(pending||cloud?.failed){e.preventDefault();e.returnValue=true}}
async function profileKey(password,salt){
    const material=await crypto.subtle.importKey('raw',encode(password),'PBKDF2',false,['deriveKey'])
    return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function refreshValues(values){
  const button=byId('refreshPage')
  const panels=['modules','budget','church','bank','work'].map(byId)
  const previous=panels.map(panel=>panel.inert)
  button.disabled=true
  button.textContent='…'
  panels.forEach(panel=>panel.inert=true)
  try{
    await queue
    if(cloud?.failed)throw Error('Retry saving before refreshing.')
    let fresh

      const [row]=await database('&select=revision,payload,salt')
      if(!row&&cloud.rev)throw Error('Online records unavailable.')
      if(row){
        const [iv,data]=row.payload.split('.').map(unpack)
        fresh=await openRecord({iv,data})
        cloud.rev=row.revision
        cloud.failed=false
      }
      statusText('Synced · '+session.user.email)
    if(fresh){
      // Keep the budget reference held by its existing form handlers.
      Object.assign(values.budget,fresh.budget)
      for(const name of ['members','sessions','schedules'])values[name]=fresh[name]
    }
    refreshDashboard(); await Bank.refresh(); await Work.refresh()
    if(!byId('church').hidden)startChurch(values)
    panels.forEach(panel=>panel.inert=false)
    const notice=byId('toast')
    notice.textContent='Refreshed'
    notice.classList.add('show')
    setTimeout(()=>notice.classList.remove('show'),1500)
  }catch(error){
    panels.forEach((panel,i)=>panel.inert=previous[i])
    alert('Could not refresh. '+error.message)
  }finally{
    button.disabled=false
    button.textContent='PA'
  }
}
function launch(values){
    byId('refreshPage').onclick=()=>refreshValues(values)
    startBudget(values.budget)
    const modules={budget:'Budget & Expenses',church:'Church Financial Schedule',bank:'Bank Balance',work:'Work Schedule'}
    const nav=byId('modules')
    for(const [id,label] of Object.entries(modules)){
      const button=document.createElement('button')
      button.textContent=label
      button.onclick=()=>{
        for(const name in modules)byId(name).hidden=name!==id
        for(const b of nav.children)b.setAttribute('aria-pressed',b===button)
        if(id==='work')Work.start(); if(id==='bank')Bank.start(); if(id==='church')startChurch(values)
      }
      nav.append(button)
    }


    nav.hidden=byId('logout').hidden=false
    byId('logout').onclick=async()=>{await queue.catch(()=>{});location.reload()}
    nav.firstChild.click()
}
