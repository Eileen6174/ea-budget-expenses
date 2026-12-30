const byId=id=>document.getElementById(id)
const stores=['profiles','budget','members','sessions','schedules']
const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
const encode=s=>new TextEncoder().encode(s)
let db, user, key, revision=0, pending=0, queue=Promise.resolve()
function request(r){
  return new Promise((resolve,reject)=>{
    r.onsuccess=()=>resolve(r.result)
    r.onerror=()=>reject(r.error)
  })
}
async function seal(value){
  const iv=bytes(12)
  return {iv,data:await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encode(JSON.stringify(value)))}
}
async function openRecord({iv,data}){
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,data)))
}
async function commit(values,salt){
  const entries=await Promise.all(Object.entries(values).map(async ([name,v])=>[name,await seal(v)]))
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,'readwrite'), profiles=tx.objectStore('profiles')
    const first=salt&&values.budget&&(values.budget.incomes.length||values.budget.expenses.length)?profiles.count():null
    const check=profiles.get(user)
    check.onsuccess=()=>{
      const current=check.result
      if(first?.result||(salt?current:current?.revision!==revision)){tx.abort();return}
      profiles.put({salt:salt||current.salt,revision:revision+1},user)
      for(const [name,v] of entries)tx.objectStore(name).put(v,user)
    }
    tx.oncomplete=()=>{revision++;resolve()}
    tx.onabort=()=>reject(Error('Profile changed or storage full. Reload before continuing.'))
  })
}
function persist(values){
  if(cloud)return syncCloud()
  const snapshot=structuredClone(values)
  pending++
  queue=queue.then(()=>commit(snapshot)).then(()=>{pending--})
  queue.catch(err=>alert('Changes have not been saved. '+err.message))
}
window.onbeforeunload=e=>{if(pending||cloud?.failed){e.preventDefault();e.returnValue=true}}
const login=byId('login')
login.onsubmit=async e=>{
  e.preventDefault()
  if(login.inert)return
  login.inert=true
  const output=login.querySelector('output')
  output.value='Opening profile…'
  try{
    if(!crypto.subtle)throw Error('Open Personal Apps over HTTPS or localhost.')
    launch(await localValues(login.elements.profile.value.trim().toLowerCase(),login.elements.password.value,e.submitter?.value==='new'))
  }catch(err){output.value=err.message}
  finally{login.inert=false}
}
async function profileKey(password,salt){
    const material=await crypto.subtle.importKey('raw',encode(password),'PBKDF2',false,['deriveKey'])
    return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function localValues(name,password,create){
    user=name
    if(!user)throw Error('Enter a profile name.')
    const connection=indexedDB.open('personal-apps',1)
    connection.onupgradeneeded=()=>stores.forEach(s=>connection.result.createObjectStore(s))
    db=await request(connection)
    const tx=db.transaction(stores)
    const [profile,...records]=await Promise.all(stores.map(s=>request(tx.objectStore(s).get(user))))

    if(create&&profile)throw Error('Profile already exists.')
    if(!create&&!profile)throw Error('No such local profile. Create one first.')
    const salt=profile?.salt||bytes(16)
    key=await profileKey(password,salt)
    let values
    if(create){
      const budget={incomes:[],expenses:[]}
      if(await request(db.transaction('profiles').objectStore('profiles').count())===0){
        const old=legacyBudget()
        if(old.incomes.length||old.expenses.length){
          if(!confirm('Copy the existing browser budget into this first profile? Cancel to stop setup. The original stays in browser storage.'))throw Error('Setup cancelled.')
          Object.assign(budget,old)
        }
      }
      values={budget,members:[],sessions:defaults(),schedules:{}}
      await commit(values,salt)
    }else{
      revision=profile.revision
      try{values=Object.fromEntries(await Promise.all(records.map(async (v,i)=>[stores[i+1],await openRecord(v)])))}
      catch{throw Error('Incorrect password or damaged profile.')}
    }
    return values
}
async function refreshValues(values){
  const button=byId('refreshPage')
  const panels=['modules','budget','church'].map(byId)
  const previous=panels.map(panel=>panel.inert)
  button.disabled=true
  button.textContent='…'
  panels.forEach(panel=>panel.inert=true)
  try{
    await queue
    if(cloud?.failed)throw Error('Retry saving before refreshing.')
    let fresh
    if(cloud){
      const [row]=await database('&select=revision,payload,salt')
      if(!row&&cloud.rev)throw Error('Online records unavailable.')
      if(row){
        const [iv,data]=row.payload.split('.').map(unpack)
        fresh=await openRecord({iv,data})
        cloud.rev=row.revision
        cloud.failed=false
      }
      statusText('Synced · '+session.user.email)
    }else{
      const tx=db.transaction(stores)
      const [profile,...records]=await Promise.all(stores.map(s=>request(tx.objectStore(s).get(user))))
      fresh=Object.fromEntries(await Promise.all(records.map(async (v,i)=>[stores[i+1],await openRecord(v)])))
      revision=profile.revision
    }
    if(fresh){
      // Keep the budget reference held by its existing form handlers.
      Object.assign(values.budget,fresh.budget)
      for(const name of ['members','sessions','schedules'])values[name]=fresh[name]
    }
    refreshDashboard()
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
    const modules={budget:'Budget & Expenses',church:'Church Financial Schedule'}
    const nav=byId('modules')
    for(const [id,label] of Object.entries(modules)){
      const button=document.createElement('button')
      button.textContent=label
      button.onclick=()=>{
        for(const name in modules)byId(name).hidden=name!==id
        for(const b of nav.children)b.setAttribute('aria-pressed',b===button)
        if(id==='church')startChurch(values)
      }
      nav.append(button)
    }
    login.reset()
    login.hidden=true
    nav.hidden=byId('logout').hidden=false
    byId('logout').onclick=async()=>{await queue.catch(()=>{});location.reload()}
    nav.firstChild.click()
}
