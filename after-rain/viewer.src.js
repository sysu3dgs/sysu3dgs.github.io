// NODE_PATH=.work/node_modules .work/node_modules/.bin/esbuild viewer.src.js --bundle --minify --outfile=viewer.js
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
const $=s=>document.querySelector(s), canvas=$('canvas'), info=$('#info'), panel=$('#panel'), bar=$('progress'), retry=$('#retry')
const names=['校园主景','校园全景','文学园','工学园','理学园','医学园']
let renderer
try {renderer=new T.WebGLRenderer({canvas,logarithmicDepthBuffer:true,alpha:true,antialias:true})}
catch(e){info.textContent='浏览器无法启用 WebGL 2，请开启硬件加速后重试。';bar.hidden=true;throw e}
const camera=new T.PerspectiveCamera(44,1,.1,10000), world=new T.Scene(), orbit=new OrbitControls(camera,canvas)
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const sun=new T.DirectionalLight(0xffefda,2.1)
sun.position.set(-4,7,4)
world.add(sun,new T.HemisphereLight(0xf1faff,0xe4d9c7,1.8))
let model, serial=0, radius=1, center=new T.Vector3(), current, pending
function render(){renderer.render(world,camera)}
orbit.addEventListener('change',render)
orbit.maxPolarAngle=Math.PI*.53
function fit(){
  const dist=radius/Math.sin(Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(camera.aspect,1)))
  camera.position.set(.48,.85,1).setLength(dist).add(center)
  orbit.target.copy(center)
  orbit.maxDistance=dist*4
  orbit.minDistance=radius*.0005
  camera.near=Math.max(.05,radius*.00005)
  camera.far=Math.max(dist*12,5000)
  camera.updateProjectionMatrix()
  orbit.update()
  render()
}
$('#reset').onclick=fit
new ResizeObserver(()=>{
  camera.aspect=canvas.clientWidth/canvas.clientHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
  render()
}).observe(canvas)
canvas.ondblclick=e=>{
  if(!model)return
  const rect=canvas.getBoundingClientRect(), ray=new T.Raycaster()
  ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera)
  const hit=ray.intersectObject(model)[0]
  if(hit){orbit.target.copy(hit.point);camera.position.lerp(hit.point,.55);orbit.update()}
}
function release(root){
  root.removeFromParent()
  const items=new Set()
  root.traverse(o=>{
    if(o.geometry)items.add(o.geometry)
    if(o.material)for(const mat of [].concat(o.material)){
      items.add(mat)
      for(const v of Object.values(mat))if(v?.isTexture)items.add(v)
    }
    if(o.isInstancedMesh)items.add(o)
  })
  for(const i of items)i.dispose()
}
async function select(i){
  const id=++serial
  pending?.abort()
  pending=new AbortController()
  buttons.forEach((b,n)=>b.setAttribute('aria-pressed',i===n))
  panel.hidden=bar.hidden=false
  retry.hidden=true
  bar.removeAttribute('value')
  info.textContent='正在加载'+names[i]
  const file=String(i+1).padStart(2,'0')
  try{
    const response=await fetch('./'+file+'.glb',{signal:pending.signal})
    if(!response.ok)throw Error(response.status)
    const reader=response.body.getReader(), chunks=[], total=Number(response.headers.get('content-length'))
    let size=0
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      if(id!==serial)return
      chunks.push(value)
      size+=value.length
      if(total)bar.value=size/total
      info.textContent=names[i]+' · '+(size/1048576).toFixed(1)+' MB'
    }
    info.textContent='正在解析'+names[i]
    const {scene}=await loader.parseAsync(await new Blob(chunks).arrayBuffer(),'./')
    if(id!==serial){release(scene);return}
    const box=new T.Box3().setFromObject(scene)
    if(box.isEmpty())throw Error('空模型')
    if(model)release(model)
    world.add(model=scene)
    box.getCenter(center)
    radius=box.getSize(new T.Vector3()).length()/2
    if(i===0){center.set(0,5,108);radius=14}
    if(i===1){center.set(0,0,180);radius=390}
    if(i>=2){center.set(...[[-55,10,28],[-75,10,8],[-30,10,10],[105,12,12]][i-2]);radius=[127,185,155,180][i-2]}
    fit()
    current=i
    document.querySelector("#pano").href="pano/#"+file
    history.replaceState(null,'','#'+file)
    panel.hidden=true
  }catch(e){
    if(id!==serial)return
    console.error(e)
    info.textContent=names[i]+'加载失败，请重试或选择其他场景。'
    buttons.forEach((b,n)=>b.setAttribute('aria-pressed',current===n))
    bar.hidden=true;retry.hidden=false
    retry.onclick=()=>select(i)
  }
}
const buttons=names.map((name,i)=>{
  const b=document.createElement('button')
  b.textContent=name;b.onclick=()=>select(i)
  $('nav').append(b);return b
})
select(/^#0[1-6]$/.test(location.hash)?Number(location.hash.slice(1))-1:0)
