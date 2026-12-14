import './style.css'
import { ITEMS } from './layout'
import { AudioDesk } from './sound'
import type { StudioGame } from './game'

const $ = <E extends HTMLElement = HTMLElement>(selector:string) => document.querySelector<E>(selector)!
const icons:Record<string,string>={
  volume:'<path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3z"/><path d="m16 9 6 6m0-6-6 6"/>',
  expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  reduce:'<path d="M3 8h5V3m8 0v5h5M8 21v-5H3m18 0h-5v5"/>',
  play:'<path d="M5 3.5 21 12 5 20.5z" fill="currentColor" stroke-linejoin="round"/>',
  controls:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8"/>',
  case:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18m-11 0v3h4v-3"/>',
  headphones:'<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="4.5" height="8" rx="1.5"/><rect x="16.5" y="12" width="4.5" height="8" rx="1.5"/>',
  tape:'<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="7" cy="11" r="2"/><circle cx="17" cy="11" r="2"/><path d="M7 13h10M6 19l2-3h8l2 3"/>',
  pause:'<path d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor" stroke="none"/>',
}
function icon(name:string){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>'}
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon!))
const screen=$('#screen'), hud=$('#hud'), overlay=$('#overlay'), lobby=$('#lobby')
const audio=new AudioDesk()
const touch=matchMedia('(pointer: coarse)').matches
let game:StudioGame|undefined, found=0, seconds=0, tape=0, noticeTimer=0, session=false, busy=false
let focusOrigin:HTMLElement|null=null
let escapePanel:(()=>void)|undefined
const artNames=['microphone','green-screen','camera']
$('#cards').innerHTML=ITEMS.map((it,i)=>'<article class="card"><img class="item-art" alt="" src="'+import.meta.env.BASE_URL+'art/'+artNames[i]+'.webp"><div><div class="item-type">'+it.type.toUpperCase()+'</div><h3>'+it.name+'</h3><span class="item-state">Missing</span></div></article>').join('')
function formatTime(s:number){return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>v.toString().padStart(2,'0')).join(':')}
function status(s:string){$('#system-state').textContent=s}
function notice(s:string,ms=3500){clearTimeout(noticeTimer);$('#notice').textContent=s;noticeTimer=window.setTimeout(()=>$('#notice').textContent='',ms)}
function resetCards(){
  found=0;$('#count').textContent='0 / 3'
  document.querySelectorAll('.card').forEach(c=>{c.classList.remove('found');c.querySelector('.item-state')!.textContent='Missing'})
}
function hidePanel(restore=false){
  overlay.hidden=true;escapePanel=undefined
  if(restore)focusOrigin?.focus({preventScroll:true})
}
function panel(label:string,title:string,body:string,buttons:[string,()=>void][],onEscape?:()=>void) {
  if(overlay.hidden)focusOrigin=document.activeElement as HTMLElement
  $('#panel-label').textContent=label;$('#panel-title').textContent=title;$('#panel-body').innerHTML=body
  const actions=$('#panel-actions');actions.replaceChildren()
  buttons.forEach(([s,fn],i)=>{const b=document.createElement('button');b.className=i?'secondary':'primary';b.textContent=s;b.onclick=fn;actions.append(b)})
  overlay.hidden=false;escapePanel=onEscape;actions.querySelector('button')?.focus({preventScroll:true})
}
document.addEventListener('keydown',e=>{
  if(overlay.hidden)return
  if(e.code==='Escape' && escapePanel){e.preventDefault();e.stopImmediatePropagation();escapePanel();return}
  if(e.key==='Tab'){
    const options=Array.from(overlay.querySelectorAll('button'))
    const active=options.indexOf(document.activeElement as HTMLButtonElement)
    e.preventDefault();options[(active+(e.shiftKey?-1:1)+options.length)%options.length]?.focus()
  }
},{capture:true})
function howTo(){
  const back=session?pauseMenu:()=>hidePanel(true)
  const bindings=touch?
    '<span>Move</span><kbd>Left joystick</kbd><span>Look around</span><kbd>Drag the scene</kbd><span>Run</span><kbd>Sprint button</kbd><span>Pick up nearby gear</span><kbd>Collect button</kbd>':
    '<span>Move</span><kbd>W A S D</kbd><span>Look around</span><kbd>Mouse / ← →</kbd><span>Sprint</span><kbd>Shift</kbd><span>Pick up nearby gear</span><kbd>E</kbd><span>Pause</span><kbd>Esc / P</kbd>'
  panel('PLAYER CONTROLS','How to play','<p>Recover the microphone, green screen, and camera. Keep moving if you hear a heartbeat. The cast is close.</p><div class="bindings">'+bindings+'</div><p class="hint">Contains jump scares and sudden sounds.</p>',[['Got it',back]],back)
}
function resetTouch(){
  const sp=$('#sprint');sp.setAttribute('aria-pressed','false');$('#pad span').style.transform=''
}
function resume(){hidePanel();hud.hidden=false;resetTouch();game?.resume();status('RECORDING')}
function pauseMenu(){
  hud.hidden=true;status('TAPE PAUSED')
  panel('PLAYBACK PAUSED','On a break','<p>Your equipment is safe. Resume to return to the same spot.</p>',[['Resume',resume],['How to play',howTo],['Title screen',titleScreen]],resume)
}
function titleScreen(){
  game?.stop();session=false;screen.classList.remove('session','hunted','scare');document.body.classList.remove('in-game')
  hidePanel();hud.hidden=true;lobby.hidden=false;resetCards();resetTouch()
  $('#clock').textContent='00:00:00';$('#feed-name').innerHTML='CAM 01 <em>/</em> STUDIO FEED';status('SYSTEM READY')
  $('#start').focus({preventScroll:true})
}
async function start(){
  if(busy)return;busy=true
  const button=$<HTMLButtonElement>('#start');button.disabled=true
  const original=button.innerHTML;button.textContent='Loading studio…'
  audio.initialize()
  try {
    if(!game) {
      const {StudioGame}=await import('./game')
      game=new StudioGame($('#viewport'),audio,{
        pause(){game?.pause();pauseMenu()},
        recovered(i){
          found++;$('#count').textContent=found+' / 3'
          const card=$('#cards').children[i];card.classList.add('found');card.querySelector('.item-state')!.textContent='Recovered'
          notice(ITEMS[i].name+' recovered · '+found+' / 3')
        },
        near(i){const el=$('#interact');el.hidden=i<0;if(i>=0)el.textContent=(touch?'Collect ':'[ E ]  Collect ')+ITEMS[i].name.toLowerCase()},
        threat(on){screen.classList.toggle('hunted',on);status(on?'CAST NEARBY':'RECORDING')},
        tick(s){seconds=s;$('#clock').textContent=formatTime(s)},
        scare(){hud.hidden=true;screen.classList.add('scare');status('SIGNAL LOST')},
        end(won,name){
          hud.hidden=true;screen.classList.remove('hunted','scare');status(won?'ALL GEAR RECOVERED':'END OF TAPE')
          const s=found+' / 3 recovered · '+formatTime(seconds)
          panel(won?'RECORDING COMPLETE':'SIGNAL LOST',won?'That’s a wrap.':'End of tape.',won?'<p>You recovered all three pieces of equipment and made it out of the studio.</p><p class="hint">'+s+'</p>':'<p>'+name+' caught you on the soundstage.</p><p class="hint">'+s+'</p>',[[won?'Play again':'Try again',start],['Title screen',titleScreen]])
        },
      })
    }
    resetCards();resetTouch();hidePanel();session=true;seconds=0;tape++;status('RECORDING')
    lobby.hidden=true;hud.hidden=false;screen.classList.add('session');screen.classList.remove('hunted','scare');document.body.classList.add('in-game')
    $('#feed-name').innerHTML='CAM 01 <em>/</em> LIVE';$('#tape').textContent='TAPE '+String(tape).padStart(3,'0')
    if(touch)screen.scrollIntoView({block:'start'})
    game.start();notice(touch?'Drag to look · Joystick to move · Find all 3 items':'WASD to move · Mouse or ← → to look · E to collect',5200)
  } catch(err) {
    console.error('Studio could not start',err);game?.stop();session=false;screen.classList.remove('session');hud.hidden=true;lobby.hidden=false
    panel('CAMERA OFFLINE','Studio unavailable','<p>3D graphics could not start. Enable WebGL 2 or hardware acceleration in your browser, then try again.</p>',[['Retry',start],['Back',titleScreen]],titleScreen)
  } finally {button.disabled=false;button.innerHTML=original;busy=false}
}
$('#start').onclick=start;$('#help').onclick=howTo;$('#pause').onclick=()=>{game?.pause();pauseMenu()};$('#interact').onclick=()=>game?.collect()
$('#sound').onclick=()=>{
  audio.toggle();$('#sound').setAttribute('aria-pressed',String(audio.enabled));$('#sound span').textContent=audio.enabled?'Sound on':'Sound off'
  $('#sound i').innerHTML=icon(audio.enabled?'volume':'mute')
}
const fs=$<HTMLButtonElement>('#fullscreen')
if(!document.fullscreenEnabled)fs.hidden=true
fs.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{fs.title='Fullscreen unavailable in this browser'}}
document.addEventListener('fullscreenchange',()=>{const label=document.fullscreenElement?'Exit fullscreen':'Enter fullscreen';fs.title=label;fs.setAttribute('aria-label',label);fs.querySelector('i')!.innerHTML=icon(document.fullscreenElement?'reduce':'expand')})
const pad=$('#pad')
function stick(e:PointerEvent){
  const b=pad.getBoundingClientRect(),x=(e.clientX-b.left-b.width/2)/32,y=(e.clientY-b.top-b.height/2)/32,n=Math.max(1,Math.hypot(x,y))
  game?.moveStick(x/n,-y/n);$('#pad span').style.transform='translate('+x/n*26+'px,'+y/n*26+'px)'
}
pad.onpointerdown=e=>{e.preventDefault();pad.setPointerCapture(e.pointerId);stick(e)}
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))stick(e)}
pad.onlostpointercapture=()=>{game?.moveStick(0,0);$('#pad span').style.transform=''}
$('#sprint').onclick=()=>{const b=$('#sprint'),on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));game?.setSprint(on)}
