import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FLOOR, TILE, ITEMS, open } from './layout'
import { box, cyl, group, oval, paint, rod, shape, equipment } from './models'

function painted(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c=document.createElement('canvas');c.width=w;c.height=h
  draw(c.getContext('2d')!)
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  return tex
}
let seed=941
function rng() {seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
function grime(c: CanvasRenderingContext2D, w: number, h: number, n: number) {
  for(let i=0;i<n;i++) {
    c.fillStyle=rng()>.5?'rgba(252,227,184,.085)':'rgba(16,12,18,.13)'
    c.fillRect(rng()*w,rng()*h,1+rng()*3,1+rng()*7)
  }
}
const H=4.7
function wallFinish(col: string) {
  const tex=painted(256,384,c=>{
    c.fillStyle='#383035';c.fillRect(0,0,256,384)
    for(let r=0;r<24;r++) for(let k=-1;k<5;k++) {
      c.fillStyle=col;c.fillRect(k*64+(r%2)*32,r*16,62,14.8)
      c.fillStyle='rgba(15,12,12,'+rng()*.18+')';c.fillRect(k*64+(r%2)*32,r*16,62,14.8)
    }
    c.fillStyle='#45474b';c.fillRect(0,252,256,132)
    for(let i=0;i<8;i++) {c.fillStyle=i%2?'#635c5b':'#555254';c.fillRect(i*32,254,1,124)}
    c.fillStyle='#252631';c.fillRect(0,242,256,7);c.fillRect(0,370,256,14)
    c.fillStyle='#9b816a';c.fillRect(0,249,256,3)
    grime(c,256,384,5000)
  })
  return new T.MeshStandardMaterial({map:tex,roughness:.96})
}
function sign(text: string, sub='', poster=false) {
  const map=painted(768,poster?768:196,c=>{
    const h=c.canvas.height
    c.fillStyle=poster?'#b99c70':'#29232d';c.fillRect(0,0,768,h)
    c.strokeStyle=poster?'#624655':'#c3ae8c';c.lineWidth=5;c.strokeRect(12,12,744,h-24)
    c.textAlign='center';c.fillStyle=poster?'#523848':'#eee1c7'
    c.font='bold '+(poster?74:60)+'px Georgia';c.fillText(text,384,poster?116:88,705)
    c.font='25px monospace';c.fillText(sub,384,poster?695:147,700)
    if(poster){
      c.save();c.translate(384,395);c.rotate(-.12)
      c.fillStyle='#513d49';c.beginPath();c.arc(0,0,185,0,Math.PI*2);c.fill()
      c.fillStyle='#d5b17f';c.beginPath();c.arc(0,0,159,0,Math.PI*2);c.fill()
      c.fillStyle='#46353c'
      for(const [x,y,r] of [[-65,-10,39],[65,-10,39],[0,-92,35],[-27,59,12],[24,59,12]]) {c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
      c.lineWidth=12;c.strokeStyle='#46353c';c.beginPath();c.arc(0,30,70,.3,Math.PI-.3);c.stroke()
      c.fillRect(-72,-164,157,17);c.fillRect(-51,-212,110,62);c.restore()
    }
    grime(c,768,h,poster?16000:3000)
  })
  return new T.MeshStandardMaterial({map,roughness:1,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.23,side:T.DoubleSide})
}
function batchStatic(g: T.Group) {
  g.updateMatrixWorld(true)
  const buckets=new Map<T.Material,T.BufferGeometry[]>()
  g.traverse(o=>{
    if(!(o instanceof T.Mesh) || Array.isArray(o.material)) return
    const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
    geo.applyMatrix4(o.matrixWorld)
    const batch=buckets.get(o.material)
    if(batch) batch.push(geo); else buckets.set(o.material,[geo])
  })
  g.clear()
  for(const [m,geos] of buckets){
    const merged=mergeGeometries(geos)
    if(merged) g.add(new T.Mesh(merged,m))
    geos.forEach(geo=>geo.dispose())
  }
}
export function createStudio(scene: T.Scene) {
  scene.background=new T.Color(0x211c27)
  scene.fog=new T.FogExp2(0x251f2b,.044)
  const shell=new T.Group();scene.add(shell)
  const w=FLOOR[0].length,d=FLOOR.length
  const floorMap=painted(384,384,c=>{
    for (let z=0;z<4;z++) for(let x=0;x<4;x++) {
      c.fillStyle=(x+z)%2?'#4e4a50':'#988a7d';c.fillRect(x*96,z*96,96,96)
      c.fillStyle='#39353a';c.fillRect(x*96,z*96,96,2);c.fillRect(x*96,z*96,2,96)
      for(let i=0;i<38;i++) {c.fillStyle='rgba(45,36,39,.13)';c.fillRect(x*96+rng()*86,z*96+rng()*94,rng()*10+1,1)}
    }
    grime(c,384,384,14000)
  })
  floorMap.wrapS=floorMap.wrapT=T.RepeatWrapping;floorMap.repeat.set(w*.75,d*.75)
  const floor=shape(shell,new T.PlaneGeometry(w*TILE,d*TILE),new T.MeshStandardMaterial({map:floorMap,roughness:.76}),(w-1)*TILE/2,0,(d-1)*TILE/2)
  floor.rotation.x=-Math.PI/2
  const steel=paint(0x393844),beam=paint(0x4c4546),brass=paint(0xb3996e)
  box(shell,(w-1)*TILE/2,H+.1,(d-1)*TILE/2,w*TILE,.2,d*TILE,paint(0x413b40))
  const walls=[wallFinish('#956f61'),wallFinish('#786a78'),wallFinish('#887967')]
  for(let z=0;z<d;z++) for(let x=0;x<w;x++) {
    if(open(x,z)) continue
    const X=x*TILE,Z=z*TILE
    for(const [dx,dz,ang] of [[0,1,0],[1,0,Math.PI/2],[0,-1,Math.PI],[-1,0,-Math.PI/2]]) {
      if(!open(x+dx,z+dz)) continue
      const fx=X+dx*TILE/2,fz=Z+dz*TILE/2
      const face=shape(shell,new T.PlaneGeometry(TILE,H),walls[Math.floor(x/6)%3],fx,H/2,fz)
      face.rotation.y=ang
      if((x+z)%3===0) { const p=box(shell,fx+dx*.045,H/2,fz+dz*.045,.13,H,.11,steel);p.rotation.y=ang }
    }
  }
  for(let z=1;z<d;z+=2) {
    box(shell,(w-1)*TILE/2,H-.22,z*TILE,w*TILE,.23,.17,beam)
    rod(shell,[0,H-.28,z*TILE+.25],[(w-1)*TILE,H-.28,z*TILE+.25],.053,steel)
  }
  // Practical lights are baked into the set. The closest four illuminate the moving camera.
  const fixtures: {pos:T.Vector3;color:number}[]=[]
  for(const [x,z,color] of [[8,9,0xffc685],[8,6,0xe8b677],[8,3,0xffc17e],[3,3,0xd2a4f7],[13,3,0xdec293],[3,7,0xffc187],[13,7,0xc69be7],[2,1,0xe2b68b],[14,1,0xcad6ad],[2,10,0xf2b078],[14,10,0xe7ba9c],[8,1,0xe7bc99]]) {
    const X=x*TILE,Z=z*TILE
    cyl(shell,X,H-.39,Z,.025,.025,.78,steel,8)
    cyl(shell,X,H-.83,Z,.11,.39,.26,steel)
    cyl(shell,X,H-.975,Z,.325,.32,.02,new T.MeshBasicMaterial({color}))
    fixtures.push({pos:new T.Vector3(X,H-1.12,Z),color})
  }
  const lights=Array.from({length:4},()=>{const l=new T.PointLight(0xffd3a0,39,13,2);scene.add(l);return l})
  scene.add(new T.HemisphereLight(0xe3d4e7,0x928180,.82))
  const signOnWall=(label:string,sub:string,x:number,y:number,z:number,angle:number,width:number,height:number,poster=false)=>{
    const s=shape(shell,new T.PlaneGeometry(width,height),sign(label,sub,poster),x,y,z);s.rotation.y=angle
  }
  signOnWall('SOUNDSTAGE','AFTER HOURS',8*TILE,2.65,2.5*TILE+.025,0,5,1.2)
  signOnWall('RECORDING','BOOTH  01',2*TILE,2.9,.5*TILE+.025,0,4.2,1.12)
  signOnWall('CHROMA STAGE','STAGE  02',14*TILE,2.9,.5*TILE+.025,0,4.4,1.15)
  signOnWall('PROJECTION','ROOM  03',2*TILE,2.9,10.5*TILE-.025,Math.PI,4.2,1.12)
  signOnWall('THE REEL SHOW','STARRING REEL JACK',4.5*TILE+.025,2.1,9*TILE,Math.PI/2,1.85,2.5,true)
  signOnWall('THE REEL SHOW','FRIDAYS AT MIDNIGHT',10.5*TILE+.025,2.12,6*TILE,Math.PI/2,1.85,2.5,true)
  signOnWall('RECORDING  ‹','PROJECTION  ‹',5*TILE,2.05,8.5*TILE+.025,0,2.55,.85)
  signOnWall('CHROMA  ›','MAIN STAGE',11*TILE,2.05,8.5*TILE+.025,0,2.55,.85)
  // Velvet legs frame the central soundstage; their pleats sit flush with the partition.
  for(const x of [6,10]){
    for(let i=0;i<10;i++){
      const X=x*TILE+(i-4.5)*.23
      cyl(shell,X,2.2,6.5*TILE+.07,.154,.18,4.28-(i%3)*.08,paint(i%2?0x663343:0x512737),12)
    }
    rod(shell,[x*TILE-1.3,4.48,6.5*TILE],[x*TILE+1.3,4.48,6.5*TILE],.055,brass)
  }
  // Set dressing hugs the scenery so the navigation lanes stay clear.
  for(const [x,z] of [[1,1],[15,1],[1,10],[15,10],[1,5],[15,5]]) {
    const rack=group(shell,(x+(x===1?-.35:.35))*TILE,0,z*TILE)
    box(rack,0,.71,0,.47,1.42,1.52,steel)
    for(let i=0;i<5;i++) box(rack,0,.16+i*.27,0,.5,.035,1.56,brass)
    for(let i=0;i<4;i++) cyl(rack,0,.25+i*.27,-.28,.18,.18,.12,paint(0x6b6767),14)
  }
  // Barn doors, lamp stands and cables mark the entrance to the shooting floor.
  for(const [x,z,angle] of [[5.67,6.73,-.6],[10.33,6.73,.65]]) {
    const light=group(shell,x*TILE,0,z*TILE)
    light.rotation.y=angle
    for(let i=0;i<3;i++){
      const a=i*2*Math.PI/3
      rod(light,[0,.53,0],[Math.sin(a)*.46,.03,Math.cos(a)*.46],.029,steel)
    }
    rod(light,[0,.14,0],[0,1.94,0],.043,steel)
    const lamp=group(light,0,1.84,0);lamp.rotation.x=-.12
    cyl(lamp,0,0,0,.27,.235,.51,steel).rotation.x=Math.PI/2
    cyl(lamp,0,0,.263,.227,.227,.025,new T.MeshBasicMaterial({color:0xf4d69a})).rotation.x=Math.PI/2
    for(const side of [-1,1]){
      box(lamp,0,side*.26,.34,.48,.02,.25,steel).rotation.x=side*-.42
      box(lamp,side*.26,0,.34,.02,.41,.25,steel).rotation.y=side*.42
    }
    for(const sign of [-1,1])rod(light,[0,1.57,0],[sign*.29,1.83,0],.032,brass)
  }
  for(const x of [6,10]){
    const X=x*TILE, Z=6.5*TILE+.18
    const cable=new T.CatmullRomCurve3([
      new T.Vector3(X-.8,4.18,Z),new T.Vector3(X-.57,3.42,Z+.05),
      new T.Vector3(X+.12,3.1,Z+.13),new T.Vector3(X+1.06,4.12,Z)])
    shape(shell,new T.TubeGeometry(cable,22,.027,6,false),steel,0,0,0)
  }
  batchStatic(shell)
  const items=ITEMS.map((item,i)=>{
    const model=equipment(i);model.position.set(item.cell[0]*TILE,.04,item.cell[1]*TILE);model.rotation.y=i===1?.2:-.4;scene.add(model)
    const ring=new T.Mesh(new T.RingGeometry(.68,.72,48),new T.MeshBasicMaterial({color:0xc5a4ff,side:T.DoubleSide,transparent:true,opacity:.72}))
    ring.position.copy(model.position);ring.position.y=.022;ring.rotation.x=-Math.PI/2;scene.add(ring)
    return {model,ring}
  })
  const updateLights=(pos:T.Vector3)=>{
    const nearest=fixtures.slice().sort((a,b)=>a.pos.distanceToSquared(pos)-b.pos.distanceToSquared(pos))
    lights.forEach((l,i)=>{l.position.copy(nearest[i].pos);l.color.set(nearest[i].color)})
  }
  return {items,updateLights}
}
