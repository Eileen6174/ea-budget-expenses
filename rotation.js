const defaults=()=>[['Sunset',6,'18:00'],['Kadazan',0,'08:00'],['BM',0,'10:30']].map(([name,day,time])=>({
  id:name,name,day,time,min:1,max:2,active:true,date:''
}))
const iso=d=>d.toISOString().slice(0,10)
const week=date=>{
  const d=new Date(date)
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
  return iso(d)
}
function eligible(m,s,date){
  return !!m?.active && (m.always||['Available','Preferred'].includes(m.avail[s.id])) &&
    !m.away.some(([a,b])=>a<=date&&date<=b)
}
function generate(month,{members,sessions,schedules},previous){
  const columns=sessions.filter(s=>s.active&&(!s.date||s.date.startsWith(month)))
  const slots=[]
  for(let d=new Date(month+'-01');iso(d).startsWith(month);d.setUTCDate(d.getUTCDate()+1)){
    for(const s of columns){
      const date=iso(d)
      if(s.date?s.date!==date:s.day!==d.getUTCDay())continue
      const old=previous?.slots.find(x=>x.date===date&&x.sid===s.id)
      slots.push({date,sid:s.id,people:old?.people.filter(p=>p.locked)||[]})
    }
  }
  if(previous?.slots.some(x=>x.people.some(p=>p.locked)&&!slots.some(y=>x.date===y.date&&x.sid===y.sid)))
    throw Error('Unlock duties for removed or rescheduled Masses before regenerating.')
  const past=Object.entries(schedules).filter(([k])=>k<month).flatMap(([,v])=>v.slots)
  const log=new Map(members.map(m=>[m.id,[]]))
  for(const x of [...past,...slots])for(const p of x.people)log.get(p.id)?.push(x)
  const weekends=new Map()
  for(const x of slots){
    const w=week(x.date)
    if(!weekends.has(w))weekends.set(w,[])
    weekends.get(w).push(x)
  }
  for(const [w,group] of weekends){
    allocateWeekend(w,group,columns,members,log,month)
  }
  return structuredClone({columns,slots,final:false})
}

// Match all Masses together. A reverse edge can move an earlier tentative
// choice when another Mass needs that person to avoid a double duty.
function allocateWeekend(w,group,columns,members,log,month){
  const start=[],end=[],choices=[]
  function edge(from,to,capacity,cost){
    const forward={to,capacity,cost}
    const reverse={to:from,capacity:0,cost:-cost,back:forward}
    forward.back=reverse
    from.push(forward)
    to.push(reverse)
    return forward
  }
  const active=members.filter(m=>m.active)
  const priorCounts=active.map(m=>log.get(m.id).filter(h=>!h.date.startsWith(month)).length)
  const fewest=active.length?Math.min(...priorCounts):0
  const people=active.map((m,index)=>{
    const node=[],history=log.get(m.id)
    const gaps=history.map(h=>Math.abs(Date.parse(week(h.date))-Date.parse(w))/604800000)
    const same=gaps.filter(g=>g===0).length
    const prior=priorCounts[index]
    const monthly=history.length-prior
    // Keep lifetime differences bounded so new members don't take every duty.
    const base=monthly*30+Math.min(24,(prior-fewest)*4)+(gaps.includes(1)?40:0)
    for(let i=0;i<group.length;i++)edge(node,end,1,base+(same+i)*10000)
    return {node,m,history,gaps}
  })
  for(const x of group){
    const s=columns.find(c=>c.id===x.sid)
    if(x.people.length>=s.min)continue
    const mass=[]
    edge(start,mass,s.min-x.people.length,0)
    for(const {node,m,history,gaps} of people){
      if(!eligible(m,s,x.date)||x.people.some(p=>p.id===m.id))continue
      const repeats=history.filter((h,i)=>h.sid===s.id&&gaps[i]<=6).length
      const cost=repeats*5+(m.avail[s.id]==='Preferred'?0:3)
      choices.push({x,m,link:edge(mass,node,1,cost)})
    }
  }
  // Augment one duty at a time until no eligible placement remains.
  while(true){
    const distance=new Map([[start,0]]),path=new Map(),pending=new Set([start])
    for(const u of pending){
      pending.delete(u)
      for(const link of u){
        const d=distance.get(u)+link.cost
        if(link.capacity>0&&d<(distance.get(link.to)??Infinity)){
          distance.set(link.to,d)
          path.set(link.to,link)
          pending.add(link.to)
        }
      }
    }
    if(!path.has(end))break
    for(let v=end;v!==start;){
      const link=path.get(v)
      link.capacity--
      link.back.capacity++
      v=link.back.to
    }
  }
  for(const {x,m,link} of choices)if(!link.capacity){
    x.people.push({id:m.id,name:m.name})
    log.get(m.id).push(x)
  }
}
