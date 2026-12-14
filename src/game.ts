import * as T from 'three'
import { AudioDesk } from './sound'
import { canStand, CAST, cellAt, ITEMS, pathBetween, START, TILE, visible, type Cell } from './layout'
import { reelJack } from './models'
import { hemlockHare } from './hemlock'
import { createStudio } from './studio'

interface Callbacks {
  pause(): void
  recovered(index: number): void
  near(index: number): void
  threat(on: boolean): void
  tick(seconds: number): void
  scare(): void
  end(won: boolean, name: string): void
}
type Phase = 'idle'|'playing'|'paused'|'scare'|'ended'
const SCARE_RED=new T.Color(0x3d0812)

export class StudioGame {
  private renderer: T.WebGLRenderer
  private scene=new T.Scene()
  private camera=new T.PerspectiveCamera(68,1,.06,85)
  private stage= createStudio(this.scene)
  private cast=CAST.map((c,i)=>({
    ...(i===0 ? hemlockHare() : reelJack()), route:[] as Cell[], patrol:0, memory:0, target:c.cell, repath:0, stride:i*2,
  }))
  private mode: Phase='idle'
  private keys=new Set<string>()
  private recovered=new Set<number>()
  private nearest=-1
  private hunted=false
  private stickX=0
  private stickY=0
  private sprint=false
  private yaw=0
  private pitch=0
  private elapsed=0
  private lastSecond=-1
  private stepTime=0
  private pulseTime=0
  private lightTime=0
  private lastFrame=0
  private scareTime=0
  private scareIndex=0
  private scareMotion=true
  private showingScare=false
  private twitchTime=0
  private twitch=new T.Vector3()
  private drag?: { id:number; x:number; y:number }
  private scareScene=new T.Scene()
  private scareCamera=new T.PerspectiveCamera(55,1,.02,12)
  private scareHeads=this.cast.map(c=>c.head.clone())
  private scareSky=new T.HemisphereLight(0xf9dced,0x5d375d,1.3)
  private scareKey=new T.PointLight(0xffddb0,18)
  private scareRim=new T.PointLight(0xb077ff,20)
  private scareBackground=new T.Color(0x150e19)
  private observer: ResizeObserver
  constructor(private view: HTMLElement, private audio:AudioDesk, private ui:Callbacks) {
    this.renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65))
    this.renderer.toneMapping=T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure=1.22
    const canvas=this.renderer.domElement
    canvas.tabIndex=0;canvas.setAttribute('aria-label','First-person cartoon studio. Use WASD to move and arrow keys or mouse to look.')
    view.append(canvas)
    this.scene.add(this.camera)
    const flashlight=new T.SpotLight(0xffe5c9,60,22,.48,.65,1.5)
    flashlight.position.set(.17,-.12,-.05);flashlight.target.position.set(0,-.25,-9)
    this.camera.add(flashlight,flashlight.target)
    const fill=new T.PointLight(0xb9a2d1,3.5,6)
    this.camera.add(fill)
    for(const c of this.cast) this.scene.add(c.root)
    this.scareScene.background=this.scareBackground.clone()
    this.scareKey.position.set(-1.4,1.15,1.7);this.scareRim.position.set(1.3,.3,-.3)
    this.scareScene.add(this.scareSky,this.scareKey,this.scareRim)
    this.scareHeads.forEach(head=>{head.position.set(0,0,0);this.scareScene.add(head)})
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(view)
    document.addEventListener('keydown',e=>{
      if(this.mode!=='playing') return
      if(['KeyW','KeyA','KeyS','KeyD','KeyE','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Escape','KeyP'].includes(e.code)){
        e.preventDefault();this.keys.add(e.code)
        if(e.code==='KeyE' && !e.repeat) this.collect()
        if(e.code==='Escape'||e.code==='KeyP') this.ui.pause()
      }
    })
    document.addEventListener('keyup',e=>this.keys.delete(e.code))
    window.addEventListener('blur',()=>{if(this.mode==='playing') this.ui.pause()})
    document.addEventListener('visibilitychange',()=>{if(document.hidden && this.mode==='playing')this.ui.pause()})
    document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement && this.mode==='playing')this.ui.pause()})
    document.addEventListener('mousemove',e=>{if(this.mode==='playing' && document.pointerLockElement===canvas)this.turn(e.movementX,e.movementY)})
    canvas.addEventListener('pointerdown',e=>{
      if(this.mode!=='playing')return
      canvas.focus({preventScroll:true})
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY}
      canvas.setPointerCapture(e.pointerId)
      if(e.pointerType==='mouse')this.lock()
    })
    canvas.addEventListener('pointermove',e=>{
      if(!this.drag || e.pointerId!==this.drag.id || this.mode!=='playing' || document.pointerLockElement) return
      this.turn((e.clientX-this.drag.x)*1.8,(e.clientY-this.drag.y)*1.8)
      this.drag.x=e.clientX;this.drag.y=e.clientY
    })
    canvas.addEventListener('lostpointercapture',()=>{this.drag=undefined})
    this.renderer.setAnimationLoop((now:number)=>this.frame(now))
  }
  private turn(dx:number,dy:number) {
    this.yaw-=dx*.0025;this.pitch=T.MathUtils.clamp(this.pitch-dy*.0025,-1.15,1.15)
  }
  private lock() {
    if(matchMedia('(pointer: coarse)').matches || document.pointerLockElement || !this.view.requestPointerLock)return
    try {this.renderer.domElement.requestPointerLock()?.catch(()=>{})}catch{/* Drag and keyboard look work in embedded browsers. */}
  }
  private resize() {
    const w=this.view.clientWidth,h=this.view.clientHeight
    if(!w||!h)return
    this.renderer.setSize(w,h,false)
    for(const cam of [this.camera,this.scareCamera]){cam.aspect=w/h;cam.updateProjectionMatrix()}
    // Resizing clears the canvas, so redraw whatever is frozen behind the pause or end panel.
    if(this.mode==='paused'||this.mode==='ended'){
      if(this.showingScare) this.renderer.render(this.scareScene,this.scareCamera)
      else this.renderer.render(this.scene,this.camera)
    }
  }
  start() {
    this.recovered.clear();this.nearest=-1;this.hunted=false;this.showingScare=false;this.ui.near(-1);this.ui.threat(false)
    this.elapsed=0;this.lastSecond=-1;this.stepTime=0;this.lightTime=0;this.pulseTime=0
    this.yaw=0;this.pitch=-.025
    this.camera.position.set(START[0]*TILE,1.6,START[1]*TILE)
    this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ')
    this.cast.forEach((c,i)=>{
      const home=CAST[i].cell
      c.root.position.set(home[0]*TILE,0,home[1]*TILE);c.root.rotation.y=i?-.7:.4
      c.route=[];c.memory=0;c.repath=0;c.patrol=0;c.target=home
    })
    this.stage.items.forEach(i=>{i.model.visible=i.ring.visible=true})
    this.resume()
  }
  resume(){
    this.mode='playing';this.lastFrame=performance.now();this.audio.running(true);this.resize()
    this.renderer.domElement.focus({preventScroll:true});this.lock()
  }
  private clearInput(){
    this.keys.clear();this.drag=undefined;this.stickX=this.stickY=0;this.sprint=false
    if(document.pointerLockElement===this.renderer.domElement)document.exitPointerLock()
  }
  pause(){if(this.mode!=='playing')return;this.mode='paused';this.clearInput();this.audio.running(false)}
  stop(){this.mode='idle';this.clearInput();this.audio.running(false)}
  moveStick(x:number,y:number){this.stickX=x;this.stickY=y}
  setSprint(on:boolean){this.sprint=on}
  collect(){
    if(this.mode!=='playing' || this.nearest<0 || this.recovered.has(this.nearest)) return
    const i=this.nearest
    this.recovered.add(i);this.stage.items[i].model.visible=this.stage.items[i].ring.visible=false
    this.nearest=-1;this.ui.near(-1);this.ui.recovered(i);this.audio.pickup()
    if(this.recovered.size===ITEMS.length) {
      this.mode='ended';this.clearInput();this.audio.running(false);this.ui.end(true,'')
    } else {
      for(const c of this.cast){c.memory=5;c.target=cellAt(this.camera.position.x,this.camera.position.z);c.repath=0}
    }
  }
  private frame(now:number){
    const dt=Math.min(.06,Math.max(0,(now-this.lastFrame)/1000));this.lastFrame=now
    if(this.mode==='scare'){this.scareFrame(dt);return}
    if(this.mode!=='playing')return
    this.elapsed+=dt
    this.walk(dt)
    this.findNearest()
    this.moveCast(dt)
    if(this.mode!=='playing')return
    if(this.lightTime<=0){this.stage.updateLights(this.camera.position);this.lightTime=.25}
    this.lightTime-=dt
    for(const [i,asset] of this.stage.items.entries()) if(asset.model.visible) {
      (asset.ring.material as T.MeshBasicMaterial).opacity=.55+.27*Math.sin(this.elapsed*2.5+i)
    }
    const sec=Math.floor(this.elapsed)
    if(sec!==this.lastSecond){this.ui.tick(sec);this.lastSecond=sec}
    this.renderer.render(this.scene,this.camera)
  }
  // The cast member lunges out of the dark, overshoots the lens, twitches like a broken
  // animatronic while the stage light stutters, then the feed dims behind the end panel.
  private scareFrame(dt:number){
    const t=this.scareTime+=dt, end=1.55, motion=this.scareMotion
    const cam=this.scareCamera, head=this.scareHeads[this.scareIndex]
    const lunge=Math.min(1,t/.22), u=lunge-1
    const overshoot=1+3.2*u**3+2.2*u**2
    const hit=Math.max(0,t-.17), impact=t>.17?Math.exp(-hit*2.6):0
    const punch=Math.exp(-(((t-.2)/.075)**2))
    const amp=motion?.075*impact+.01*Number(t>.17):0
    const sx=Math.sin(t*61)+.6*Math.sin(t*97+1.3), sy=Math.sin(t*73+.7)+.5*Math.sin(t*113)
    cam.position.set(sx*amp*.6,sy*amp*.5,motion?3.7-2.42*overshoot:1.36)
    cam.lookAt(0,-.025,0)
    cam.rotateZ(sx*amp*1.5)
    cam.fov=55+(motion?10*punch:0);cam.updateProjectionMatrix()
    this.twitchTime-=dt
    if(this.twitchTime<=0){
      this.twitch.set(Math.random()-.5,Math.random()-.5,Math.random()-.5)
      this.twitchTime=.05+Math.random()*.1
    }
    const jerk=motion?Math.min(1,hit*3):0
    head.rotation.set(-(1-lunge)*.4*Number(motion)+this.twitch.x*.16*jerk,this.twitch.y*.24*jerk,-.12+(this.twitch.z*.1+.04*Math.sin(t*32))*jerk)
    head.scale.setScalar(1+(motion?.09*punch:0))
    // Two short light dips stay well under three flashes a second.
    const dip=motion && ((t>.55&&t<.61)||(t>.98&&t<1.04)) ? .22 : 1
    const fade=.3+.7*T.MathUtils.clamp((end-t)/.32,0,1)
    this.scareKey.intensity=18*dip*fade
    this.scareSky.intensity=1.3*dip*fade
    this.scareRim.intensity=20*fade*(1+.7*punch)
    const bg=this.scareScene.background as T.Color
    bg.copy(this.scareBackground).lerp(SCARE_RED,.85*impact).multiplyScalar(fade)
    this.renderer.render(this.scareScene,cam)
    if(t>=end){this.mode='ended';this.ui.end(false,CAST[this.scareIndex].name)}
  }
  private walk(dt:number){
    const down=(s:string)=>Number(this.keys.has(s))
    this.yaw+=(down('ArrowLeft')-down('ArrowRight'))*1.85*dt
    const side=down('KeyD')-down('KeyA')+this.stickX
    const forward=down('KeyW')+down('ArrowUp')-down('KeyS')-down('ArrowDown')+this.stickY
    const length=Math.max(1,Math.hypot(side,forward))
    const fast=this.sprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
    const dist=(fast?5.5:3.4)*dt/length, p=this.camera.position
    const x=p.x+(side*Math.cos(this.yaw)-forward*Math.sin(this.yaw))*dist
    const z=p.z+(-side*Math.sin(this.yaw)-forward*Math.cos(this.yaw))*dist
    const moved=Math.abs(x-p.x)+Math.abs(z-p.z)>.002
    if(canStand(x,p.z))p.x=x
    if(canStand(p.x,z))p.z=z
    p.y=1.6+(moved?.023*Math.sin(this.elapsed*(fast?13:9)):0)
    this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ')
    this.stepTime-=dt
    if(moved && this.stepTime<=0){this.audio.step();this.stepTime=fast?.31:.46}
  }
  private findNearest(){
    const p=this.camera.position
    const n=ITEMS.findIndex((it,i)=>!this.recovered.has(i) && Math.hypot(it.cell[0]*TILE-p.x,it.cell[1]*TILE-p.z)<2.45 && visible(p.x,p.z,it.cell[0]*TILE,it.cell[1]*TILE))
    if(n!==this.nearest){this.nearest=n;this.ui.near(n)}
  }
  private moveCast(dt:number){
    if(this.elapsed<6)return
    const p=this.camera.position;let danger=false
    for(const [i,c] of this.cast.entries()){
      const config=CAST[i], q=c.root.position, distance=Math.hypot(q.x-p.x,q.z-p.z)
      const sees=distance<14+this.recovered.size && visible(q.x,q.z,p.x,p.z)
      c.memory=Math.max(0,c.memory-dt)
      if(sees){c.memory=6.5;c.target=cellAt(p.x,p.z)}
      const alerted=c.memory>0
      danger||=alerted && distance<12
      let tx:number,tz:number
      if(sees){
        tx=p.x;tz=p.z;c.route=[];c.repath=0
      }else{
        const target=alerted?c.target:config.patrol[c.patrol]
        c.repath-=dt
        if(c.repath<=0||!c.route.length){
          c.route=pathBetween(cellAt(q.x,q.z),target);c.repath=1.4
        }
        const node=c.route[0]??target
        tx=node[0]*TILE;tz=node[1]*TILE
        if(Math.hypot(tx-q.x,tz-q.z)<.13){
          c.route.shift()
          if(!c.route.length){
            if(alerted)c.memory=0;else c.patrol=(c.patrol+1)%config.patrol.length
            c.repath=0
          }
        }
      }
      const dx=tx-q.x,dz=tz-q.z,len=Math.hypot(dx,dz)
      const speed=(alerted?config.speed+this.recovered.size*.15:1.25)
      if(len>.02){
        const s=Math.min(len,speed*dt)/len
        if(canStand(q.x+dx*s,q.z,.16))q.x+=dx*s
        if(canStand(q.x,q.z+dz*s,.16))q.z+=dz*s
        c.root.rotation.y=Math.atan2(dx,dz)
      }
      c.stride+=dt*speed*3.5
      c.body.position.y=.025*Math.abs(Math.sin(c.stride))
      c.head.rotation.z=(i?-.1:.13)+.03*Math.sin(c.stride*.5)
      c.arms.forEach((a,k)=>a.rotation.x=Math.sin(c.stride+k*Math.PI)*.33)
      c.feet.forEach((f,k)=>f.rotation.x=-Math.sin(c.stride+k*Math.PI)*.34)
      if(distance<.92 && sees){
        this.mode='scare';this.scareTime=0;this.scareIndex=i;this.twitchTime=0;this.twitch.set(0,0,0);this.showingScare=true
        this.scareMotion=!matchMedia('(prefers-reduced-motion: reduce)').matches;this.clearInput()
        this.scareHeads.forEach((h,k)=>h.visible=i===k);this.ui.scare();this.audio.running(false);this.audio.scare()
        return
      }
    }
    if(danger!==this.hunted){this.hunted=danger;this.ui.threat(danger)}
    this.pulseTime-=dt
    if(danger && this.pulseTime<=0){this.audio.pulse();this.pulseTime=1.18}
  }
}
