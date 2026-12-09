import * as T from 'three'

export type Mat = T.Material
const colors = new Map<number, T.MeshStandardMaterial>()
export function paint(color: number) {
  let m = colors.get(color)
  if (!m) { m = new T.MeshStandardMaterial({ color, roughness: .8 }); colors.set(color, m) }
  return m
}
const cube = new T.BoxGeometry(), ball = new T.SphereGeometry(1, 20, 15)
export function shape(p: T.Object3D, geom: T.BufferGeometry, m: Mat, x: number, y: number, z: number) {
  const obj = new T.Mesh(geom, m)
  obj.position.set(x, y, z)
  p.add(obj)
  return obj
}
export function box(p: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, m: Mat) {
  const obj = shape(p, cube, m, x, y, z)
  obj.scale.set(w, h, d)
  return obj
}
export function oval(p: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, m: Mat) {
  const obj = shape(p, ball, m, x, y, z)
  obj.scale.set(w, h, d)
  return obj
}
export function cyl(p: T.Object3D, x: number, y: number, z: number, a: number, b: number, h: number, m: Mat, sides = 20) {
  return shape(p, new T.CylinderGeometry(a, b, h, sides), m, x, y, z)
}
export function rod(p: T.Object3D, a: number[], b: number[], radius: number, m: Mat) {
  const start = new T.Vector3(...a), end = new T.Vector3(...b), mid = start.clone().lerp(end, .5)
  const o = cyl(p, mid.x, mid.y, mid.z, radius, radius, start.distanceTo(end), m, 10)
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize())
  return o
}
export function group(p: T.Object3D, x: number, y: number, z: number) {
  const g = new T.Group()
  g.position.set(x,y,z); p.add(g); return g
}

const metal = paint(0x8e898c), iron = paint(0x37343c), cream = paint(0xebd7af), black = paint(0x1e1823)
function tripod(p: T.Object3D, x: number, top: number, size: number) {
  for (let i=0;i<3;i++) {
    const ang = i * Math.PI * 2/3
    rod(p,[x,.42,0],[x+Math.sin(ang)*size,.04,Math.cos(ang)*size],.033,metal)
  }
  cyl(p,x,top/2,0,.034,.046,top,metal)
}
export function equipment(type: number) {
  const g = new T.Group()
  if (type === 0) {
    cyl(g,0,.06,0,.30,.36,.12,iron); cyl(g,0,.44,0,.045,.055,.76,metal)
    for (const s of [-1,1]) { rod(g,[0,.79,0],[s*.29,.94,0],.048,metal); rod(g,[s*.29,.94,0],[s*.29,1.35,0],.047,metal) }
    const mic=group(g,0,1.28,0); mic.rotation.z=-.11
    oval(mic,0,0,0,.235,.39,.19,metal)
    for(let i=-3;i<=3;i++) box(mic,0,i*.075,.17*(1-Math.abs(i)*.05),.37-Math.abs(i)*.025,.035,.04,black)
    g.scale.setScalar(1.35)
  } else if (type === 1) {
    tripod(g,-.95,2.05,.34);tripod(g,.95,2.05,.34)
    rod(g,[-1.03,2.05,0],[1.03,2.05,0],.046,metal)
    const cloth=new T.PlaneGeometry(1.84,1.54,22,12), a=cloth.getAttribute('position')
    for(let i=0;i<a.count;i++) a.setZ(i,Math.sin(a.getX(i)*16)*.022 + Math.cos(a.getY(i)*3 + a.getX(i)*5)*.012)
    cloth.computeVertexNormals()
    shape(g,cloth,new T.MeshStandardMaterial({color:0x72984e,side:T.DoubleSide,roughness:.96}),0,1.25,.015)
  } else {
    tripod(g,0,1.28,.54);box(g,0,1.46,0,.85,.52,.42,iron)
    for(const x of [-.23,.23]){
      cyl(g,x,1.88,0,.24,.24,.20,metal).rotation.x=Math.PI/2
      for(let i=0;i<5;i++) oval(g,x+.126*Math.cos(i*1.257),1.88+.126*Math.sin(i*1.257),.104,.056,.056,.012,black)
    }
    cyl(g,-.52,1.47,0,.13,.18,.36,metal).rotation.z=Math.PI/2
  }
  return g
}

export function puppet(hare: boolean) {
  const root = new T.Group(), body = group(root,0,0,0)
  const cloth = paint(hare?0x8859a1:0x373b48), vest = paint(hare?0x413447:0x695344)
  const feet = [-1,1].map(s=>{
    const leg=group(body,s*.24,.95,0)
    oval(leg,0,-.36,0,.17,.48,.18,cloth)
    oval(leg,0,-.8,.09,.205,.15,.31,black)
    return leg
  })
  oval(body,0,1.32,0,.46,.66,.35,vest)
  for(const x of [-.23,.23]) {box(body,x,1.59,.24,.095,.56,.045,cloth);oval(body,x,1.47,.292,.047,.047,.015,cream)}
  const arms = [-1,1].map(s=>{
    const arm=group(body,s*.43,1.74,0)
    arm.rotation.z=s*.15
    oval(arm,0,-.41,0,.16,.51,.16,cloth);oval(arm,0,-.93,.02,.18,.23,.19,hare?cloth:cream)
    for(let i=-1;i<=1;i++) oval(arm,i*.084,-1.07,.07,.057,.12,.08,hare?cloth:cream)
    return arm
  })
  const head = group(body,0,2.27,.02)
  if(hare) {
    oval(head,0,0,0,.69,.62,.48,cloth)
    for(const s of [-1,1]) {
      const ear=group(head,s*.34,.43,0); ear.rotation.z=s*(s===1?-.33:-.15)
      oval(ear,0,.36,0,.18,.52,.15,cloth);oval(ear,0,.38,.105,.105,.39,.055,paint(0xb187aa))
      if(s<0) { const tip=oval(ear,-.1,.76,0,.17,.24,.15,cloth);tip.rotation.z=.8 }
      oval(head,s*.28,.11,.365,.242,.285,.142,cream)
      oval(head,s*.27,.105,.499,.068,.098,.033,black)
      oval(head,s*.26-.015,.135,.53,.019,.023,.01,paint(0xffffff))
    }
    oval(head,0,-.245,.343,.46,.235,.16,paint(0x281421))
    for(let i=-3;i<=3;i++) {
      const edge = Math.abs(i)/3
      oval(head,i*.105,-.19+edge*edge*.07,.49-edge*.065,.052,.067,.031,cream)
      if(Math.abs(i)<3) oval(head,i*.101,-.386+edge*.05,.458,.048,.045,.021,cream)
    }
    for(const s of [-1,1]) oval(head,s*.155,-.095,.464,.21,.115,.115,paint(0xb68ea9))
    oval(head,0,-.01,.552,.122,.088,.084,paint(0x382838))
    for(const s of [-1,1]) oval(body,s*.15,1.84,.326,.17,.115,.057,paint(0xc18e49)).rotation.z=s*.35
    oval(body,0,1.84,.34,.075,.08,.07,paint(0x9a672f))
  } else {
    cyl(head,0,0,0,.55,.55,.25,paint(0xb49c77),40).rotation.x=Math.PI/2
    cyl(head,0,0,.145,.51,.52,.038,cream,40).rotation.x=Math.PI/2
    for(const [x,y,r] of [[-.23,.09,.14],[.23,.09,.14],[0,.34,.13],[-.28,-.19,.085],[.28,-.19,.085]]) {
      oval(head,x,y,.178,r,r,.017,black)
    }
    oval(head,0,-.08,.185,.085,.068,.056,black)
    oval(head,0,-.266,.183,.18,.081,.016,black)
    box(head,0,-.236,.205,.20,.036,.013,cream)
    const hat=group(head,-.20,.47,0);hat.rotation.z=.23
    cyl(hat,0,0,0,.29,.32,.05,black);cyl(hat,0,.13,0,.205,.22,.24,vest)
  }
  root.scale.setScalar(hare?1.06:.96)
  return {root,body,head,arms,feet}
}
