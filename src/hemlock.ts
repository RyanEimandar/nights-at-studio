import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { group, oval, paint, shape } from './models'

const violet = paint(0x8e2bb8)
const innerEar = paint(0xb467cd)
const muzzle = paint(0xac52c6)
const plum = paint(0x371341)
const stitch = paint(0x6b3b70)
const ink = paint(0x130e19)
const eyeWhite = paint(0xfff9ec)
const enamel = paint(0xeee8d5)
const brass = new T.MeshStandardMaterial({ color: 0xf7bd35, metalness: .22, roughness: .48 })
const red = new T.MeshBasicMaterial({ color: 0xff284b, toneMapped: false })

type Point = readonly [number, number]
type Ring = readonly [height: number, width: number, depth: number, x?: number, z?: number]

function contour(points: readonly Point[]) {
  const path = new T.Shape()
  path.moveTo(...points[0])
  for (const point of points.slice(1)) path.lineTo(...point)
  path.closePath()
  return path
}

// Cross sections follow the two side drawings as well as the front silhouette.
function sculpt(parent: T.Group, rings: Ring[], material: T.Material) {
  const geometry = new T.LatheGeometry(rings.map(([y, width]) => new T.Vector2(width, y)), 28)
  const vertices = geometry.getAttribute('position')
  for (let i = 0; i < vertices.count; i++) {
    const [, width, depth, x = 0, z = 0] = rings[i % rings.length]
    vertices.setXYZ(i, vertices.getX(i) + x, vertices.getY(i), vertices.getZ(i) * depth / width + z)
  }
  geometry.computeVertexNormals()
  return shape(parent, geometry, material, 0, 0, 0)
}

function relief(parent: T.Group, outline: T.Shape, material: T.Material, z: number, depth: number, bevel: number) {
  const geo = new T.ExtrudeGeometry(outline, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 3, curveSegments: 12,
  })
  return shape(parent, geo, material, 0, 0, z)
}

function skullOutline() {
  const outline = new T.Shape()
  outline.moveTo(-.29, .495)
  outline.bezierCurveTo(-.41,.47, -.45,.32, -.458,.12)
  outline.bezierCurveTo(-.464,-.06, -.477,-.31, -.403,-.41)
  outline.bezierCurveTo(-.345,-.525, -.22,-.537, -.056,-.535)
  outline.bezierCurveTo(.12,-.537, .32,-.531, .4,-.443)
  outline.bezierCurveTo(.478,-.354, .457,-.15, .449,.064)
  outline.bezierCurveTo(.441,.29, .427,.434, .327,.482)
  outline.bezierCurveTo(.19,.535, -.164,.528, -.29,.495)
  return outline
}

// Loft the unbroken back of the mask into the raised rim of the molded face.
function skullBack() {
  const rim = skullOutline().getPoints(12)
  rim.pop() // The last point closes the contour.
  const sections = [
    [.126,1.020], [.095,1.028], [.025,1.042], [-.075,1.04], [-.161,1.015],
    [-.231,.96], [-.284,.86], [-.326,.72], [-.353,.51], [-.371,.27],
  ]
  const positions: number[] = [], indices: number[] = []
  for (const [z,scale] of sections) {
    for (const p of rim) positions.push(p.x*scale,p.y*scale,z)
  }
  const count = rim.length
  for (let ring=0; ring<sections.length-1; ring++) {
    for (let j=0; j<count; j++) {
      const a = ring*count+j, b = ring*count+(j+1)%count
      indices.push(a,a+count,b+count, a,b+count,b)
    }
  }
  const last = (sections.length-1)*count, center = positions.length/3
  positions.push(0,0,-.378)
  for (let j=0; j<count; j++) indices.push(last+j,center,last+(j+1)%count)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function makeEar(head: T.Group, side: number) {
  const ear = group(head, side * .258, .42, -.014)
  ear.rotation.order = 'ZXY'
  ear.rotation.z = side < 0 ? .285 : -.435
  ear.rotation.x = side < 0 ? .08 : -.53
  const outline = new T.Shape()
  outline.moveTo(-.072,0)
  outline.bezierCurveTo(-.092,.23, -.147,.52, -.144,.685)
  outline.bezierCurveTo(-.145,.793, -.088,.827, .002,.828)
  outline.bezierCurveTo(.107,.827, .139,.781, .14,.682)
  outline.bezierCurveTo(.136,.454, .089,.156, .074,0)
  outline.closePath()
  const outer = relief(ear, outline, violet, -.062,.113,.034)

  // Two inset panels leave the strip of purple across the middle of each ear.
  const lower = contour([[-.049,.127],[-.077,.325],[.073,.329],[.052,.125]])
  const upper = new T.Shape()
  upper.moveTo(-.081,.423)
  upper.quadraticCurveTo(-.113,.634,-.083,.702)
  upper.quadraticCurveTo(-.024,.766,.07,.714)
  upper.quadraticCurveTo(.116,.655,.079,.435)
  upper.closePath()
  const pieces = [
    outer, relief(ear,lower,plum,.076,.004,.01), relief(ear,upper,plum,.076,.004,.01),
    relief(ear,lower,innerEar,.083,.004,.004), relief(ear,upper,innerEar,.083,.004,.004),
  ]
  for (const piece of pieces) {
    const geo = piece.geometry
    const pos = geo.getAttribute('position'), normals = geo.getAttribute('normal')
    const bend = side < 0 ? .36 : 1.05
    const normal = new T.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), tip = Math.max(0, y - .42)
      pos.setX(i, pos.getX(i) + side * .105 * y * y)
      pos.setZ(i, pos.getZ(i) - tip * tip * bend)
      normal.fromBufferAttribute(normals,i)
      normal.y += 2*tip*bend*normal.z - side*.21*y*normal.x
      normal.normalize()
      normals.setXYZ(i,normal.x,normal.y,normal.z)
    }
  }
}

function makeHead(body: T.Group) {
  const head = group(body,0,2.70,.035)
  for (const side of [-1,1]) makeEar(head,side)

  const face = group(head,0,0,0)
  const socket = contour([
    [.085,.108],[.103,.27],[.136,.326],[.165,.329],[.187,.368],[.229,.349],
    [.268,.347],[.29,.454],[.321,.361],[.326,.326],[.375,.335],[.36,.26],
    [.38,.218],[.36,.17],[.391,.125],[.36,.105],[.376,.013],[.32,.063],
    [.317,-.014],[.271,.041],[.224,.033],[.194,.068],[.128,.071],[.061,.041],
  ])
  const mouth = new T.Shape()
  mouth.moveTo(-.368,-.159)
  mouth.bezierCurveTo(-.221,-.213,.114,-.199,.352,-.118)
  mouth.bezierCurveTo(.355,-.247,.309,-.365,.197,-.399)
  mouth.bezierCurveTo(.051,-.436,-.181,-.432,-.285,-.366)
  mouth.bezierCurveTo(-.341,-.329,-.374,-.224,-.368,-.159)
  const shell = skullOutline()
  shell.holes.push(socket,mouth)

  shape(face,skullBack(),violet,0,0,0)
  relief(face,shell,violet,.115,.157,.013)
  relief(face,socket,ink,.185,.030,.009)
  relief(face,mouth,ink,.148,.027,.01)
  oval(face,.230,.203,.227,.026,.132,.017,red)

  const eye = new T.Shape()
  eye.moveTo(-.327,.088)
  eye.bezierCurveTo(-.343,.126,-.327,.272,-.279,.338)
  eye.bezierCurveTo(-.245,.391,-.124,.412,-.088,.363)
  eye.bezierCurveTo(-.052,.320,-.059,.120,-.091,.071)
  eye.bezierCurveTo(-.134,.050,-.278,.052,-.327,.088)
  relief(face,eye,ink,.269,.015,.014)
  relief(face,eye,eyeWhite,.291,.011,.004)
  oval(face,-.18,.218,.303,.053,.119,.028,ink)

  for (const side of [-1,1]) {
    const cheek = oval(face,side*.123,-.106,.301,.173,.091,.136,muzzle)
    cheek.rotation.z = side*.035
  }
  const nose = new T.Shape()
  nose.moveTo(-.069,-.026)
  nose.quadraticCurveTo(0,-.003,.067,-.026)
  nose.quadraticCurveTo(.038,-.066,.006,-.073)
  nose.quadraticCurveTo(-.027,-.071,-.069,-.026)
  relief(face,nose,ink,.31,.09,.005)
  oval(face,0,-.119,.391,.009,.052,.012,ink)

  const tooth = new RoundedBoxGeometry(1,1,1,2,.10)
  for (const [x,y,width,height,tilt] of [
    [-.298,-.218,.053,.050,.09],[-.202,-.229,.074,.044,-.039],[-.103,-.221,.050,.045,.07],
    [.009,-.221,.096,.068,.018],[.146,-.201,.063,.045,-.06],[.266,-.179,.070,.058,-.095],
    [-.204,-.354,.058,.059,-.12],[-.118,-.369,.041,.085,-.10],[-.03,-.384,.062,.058,-.04],
    [.091,-.376,.046,.073,.08],[.182,-.358,.067,.089,-.045],[.262,-.310,.046,.059,-.14],
  ]) {
    const t = shape(face,tooth,enamel,x,y,.245)
    t.scale.set(width,height,.055)
    t.rotation.z = tilt
  }
  // Wrap the relief and the openings around the same gently convex front.
  for (const piece of face.children) {
    if (!(piece instanceof T.Mesh)) continue
    piece.updateMatrix()
    const geo = piece.geometry.clone().applyMatrix4(piece.matrix)
    const pos = geo.getAttribute('position'), normals = geo.getAttribute('normal')
    const normal = new T.Vector3()
    for (let i=0; i<pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i)
      pos.setZ(i,pos.getZ(i) - .23*x*x - .065*y*y)
      normal.fromBufferAttribute(normals,i)
      normal.x += .46*x*normal.z
      normal.y += .13*y*normal.z
      normal.normalize()
      normals.setXYZ(i,normal.x,normal.y,normal.z)
    }
    piece.geometry = geo
    piece.position.set(0,0,0)
    piece.rotation.set(0,0,0)
    piece.scale.setScalar(1)
  }
  return head
}

export function hemlockHare() {
  const root = new T.Group()
  const body = group(root,0,0,0)
  sculpt(body,[
    [.99,.055,.065], [1.05,.236,.18], [1.22,.258,.186],
    [1.49,.207,.157], [1.77,.188,.147], [1.94,.208,.134],
    [2.006,.133,.103], [2.02,.04,.04],
  ],violet)
  sculpt(body,[[1.955,.122,.089],[2.028,.084,.068],[2.147,.077,.066],[2.232,.117,.087]],ink)

  const feet = [-1,1].map(side => {
    const leg = group(body,side*.159,1.115,0)
    sculpt(leg,[
      [-1.057,.084,.083,.064*side,.011],[-.971,.098,.104,.054*side,0],
      [-.69,.086,.092,.027*side,-.015],[-.53,.103,.098,.018*side,.015],
      [-.32,.112,.112,.013*side,.008],[-.04,.124,.131,0,0],[.01,.101,.106,0,0],
    ],violet)
    const shoe = group(leg,side*.057,-1.006,.057)
    shoe.rotation.y = side*.14
    oval(shoe,0,-.038,.02,.165,.066,.208,ink)
    oval(shoe,0,.008,.016,.148,.071,.18,paint(0x302034))
    return leg
  })
  sculpt(body,[
    [1.036,.202,.162], [1.083,.261,.195], [1.21,.268,.2],
    [1.305,.244,.19], [1.35,.219,.175],
  ],plum)
  const bib = new T.Shape()
  bib.moveTo(-.158,1.265)
  bib.quadraticCurveTo(-.248,1.36,-.194,1.575)
  bib.quadraticCurveTo(-.177,1.638,-.107,1.633)
  bib.lineTo(.117,1.633)
  bib.quadraticCurveTo(.184,1.628,.192,1.579)
  bib.quadraticCurveTo(.221,1.396,.158,1.265)
  bib.closePath()
  relief(body,bib,plum,.145,.034,.012)
  for (const side of [-1,1]) {
    // Over-the-shoulder straps taper out into the violet back seen in the sketch.
    const strap = sculpt(body,[
      [1.544,.042,.014,side*.137,.171],[1.64,.040,.017,side*.139,.153],
      [1.86,.038,.018,side*.136,.114],[1.967,.038,.021,side*.135,.058],
      [1.989,.034,.025,side*.132,-.006],
    ],plum)
    strap.name = 'Bib strap'
    oval(body,side*.144,1.558,.192,.049,.05,.018,brass)
    for (const offset of [-.012,.012]) oval(body,side*.144+offset,1.558,.208,.0045,.007,.003,stitch)
  }
  const arms = [-1,1].map(side => {
    const arm = group(body,side*.173,1.907,0)
    arm.rotation.z = side*.24
    sculpt(arm,[
      [-.663,.060,.065,side*.053,.011],[-.57,.078,.083,side*.049,0],
      [-.426,.086,.088,side*.03,-.022],[-.335,.077,.08,side*.025,-.032],
      [-.18,.094,.102,side*.013,-.014],[-.056,.098,.106],[.023,.037,.061],
    ],violet)
    const hand = group(arm,side*.054,-.71,.018)
    oval(hand,0,0,0,.116,.129,.092,violet)
    for (const [i,h] of [[-1,.101],[0,.124],[1,.093]]) {
      const finger = oval(hand,i*.064,-.115,.021,.04,h,.052,violet)
      finger.rotation.z = i*.10
      finger.rotation.x = -.18
    }
    oval(hand,-side*.099,-.014,.04,.052,.095,.054,violet).rotation.z = -side*.44
    return arm
  })
  const head = makeHead(body)
  return {root,body,head,arms,feet}
}
