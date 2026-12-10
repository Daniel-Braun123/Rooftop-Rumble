import { room, player, resetRound, tick, empty } from '../src/game/arena.ts'
// Reproduce the same four spawn rotations with three bots and one scripted runner.
for(const style of ['idle','evade','brawl']){
const durations=[],waiting=[]
let wins=0,draws=0,hits=0
for(let i=0;i<24;i++){
 const s=room('PACE',0,true)
 s.players=[0,1,2,3].map(n=>player(n,'p'+n,n!==0))
 s.round=i;resetRound(s);s.phase='play'
 const a=s.players[0],u=empty(),keys=new Map([[0,u]])
 let diedAt=0
 for(let f=0;f<6000&&s.phase==='play';f++){
  if(style!=='idle'){
   const b=s.players.filter(q=>q!==a&&q.alive).sort((x,y)=>Math.hypot(x.x-a.x,x.z-a.z)-Math.hypot(y.x-a.x,y.z-a.z))[0]
   if(b){
    const evade=style==='evade',x=evade?Math.sin(f*.04+i)*2.6:b.x,z=evade?Math.cos(f*.04+i)*2.6:b.z
    const d=Math.max(.01,Math.hypot(x-a.x,z-a.z))
    u.x=(x-a.x)/d;u.z=(z-a.z)/d
    u.push=!evade&&d<1.6&&f%9===0;u.jump=f%103===0||a.hang>0;u.grab=a.y<0
   }
  }
  tick(s,keys)
  if(a.flash>.26&&a.action==='hit')hits++
  if(!a.alive&&!diedAt)diedAt=s.time
 }
 if(s.winner===0)wins++
 if(s.winner<0)draws++
 durations.push(s.time)
 waiting.push(diedAt?s.time-diedAt:0)
}
const median=arr=>arr.sort((a,b)=>a-b)[12].toFixed(1)
console.log({style,median:median(durations),meanWait:(waiting.reduce((sum,v)=>sum+v)/24).toFixed(1),wins,draws,hits})
}
