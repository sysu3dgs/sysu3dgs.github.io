// esbuild pano.src.js --bundle --minify --outfile=pano.js
import * as T from 'three'
const $=x=>document.querySelector(x),canvas=$('canvas'),note=$('#note'),full=$('#full')
let renderer
try {renderer=new T.WebGLRenderer({canvas})}
catch(e){note.textContent='无法启动 WebGL 2，请开启硬件加速后重试。';throw e}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,1,.1,20)
const geo=new T.SphereGeometry(10,96,64)
geo.scale(-1,1,1)
const mat=new T.MeshBasicMaterial()
scene.add(new T.Mesh(geo,mat))
let yaw=0,pitch=0,version=0
function draw(){
  pitch=T.MathUtils.clamp(pitch,-1.55,1.55)
  camera.fov=T.MathUtils.clamp(camera.fov,25,100)
  camera.lookAt(-Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch))
  camera.updateProjectionMatrix()
  if(mat.map)renderer.render(scene,camera)
}
function reset(){yaw=pitch=0;camera.fov=70;draw()}
$('#reset').onclick=reset
function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setSize(innerWidth,innerHeight,false)
  camera.aspect=innerWidth/innerHeight
  draw()
}
window.onresize=resize;resize()
if(!document.fullscreenEnabled)full.hidden=true
full.onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
document.onfullscreenchange=()=>full.textContent=document.fullscreenElement?'退出全屏':'全屏'
const points=new Map()
function span(){const [a,b]=points.values();return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,e)}
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>points.delete(e.pointerId)
canvas.onpointermove=e=>{
  const old=points.get(e.pointerId)
  if(!old)return
  if(points.size===1){
    const scale=camera.fov*Math.PI/180/innerHeight
    yaw+=(e.clientX-old.clientX)*scale
    pitch+=(e.clientY-old.clientY)*scale
    points.set(e.pointerId,e)
  }else{
    const before=span()
    points.set(e.pointerId,e)
    camera.fov*=before/span()
  }
  draw()
}
canvas.onwheel=e=>{e.preventDefault();camera.fov+=e.deltaY*.045;draw()}
window.onkeydown=e=>{
  if(e.target.tagName==="SELECT")return
  switch(e.key){
    case 'ArrowLeft':yaw+=.08;break
    case 'ArrowRight':yaw-=.08;break
    case 'ArrowUp':pitch+=.08;break
    case 'ArrowDown':pitch-=.08;break
    case '+':case '=':camera.fov-=4;break
    case '-':camera.fov+=4;break
    default:return
  }
  e.preventDefault();draw()
}
const names=['校园主景','校园全景','管理学院','电子与通信工程学院','集成电路学院','生态学院','理学院','网络空间安全学院','先进能源学院','智能工程学院','材料学院','先进制造学院','柔性电子学院','航空航天学院','生物医学工程学院','农业与生物技术学院','药学院','中山医学院','生物安全学院']
const zones=['校园主景','校园全景','文学园','工学园','理学园','医学园']
const group=[0,1,2,3,4,5,2,3,3,3,3,4,4,4,5,5,5,5,5]
const menu=$('select')
menu.add(new Option('按学院切换机位','',true,true))
menu.options[0].disabled=true
zones.slice(2).forEach((zone,k)=>{
  const section=document.createElement('optgroup')
  section.label=zone
  names.forEach((name,i)=>{if(group[i]===k+2)section.append(new Option(name,i))})
  menu.append(section)
})
menu.onchange=()=>select(Number(menu.value))
const buttons=zones.map((name,i)=>{
  const b=document.createElement('button')
  b.textContent=name;b.onclick=()=>select(i);$('nav').append(b);return b
})
async function select(i){
  const id=++version,file=String(i+1).padStart(2,'0')
  note.hidden=false;note.textContent='正在加载'+names[i]+'…'
  try{
    const tex=await new T.TextureLoader().loadAsync(file+'.jpg')
    if(id!==version){tex.dispose();return}
    tex.colorSpace=T.SRGBColorSpace
    mat.map?.dispose();mat.map=tex;mat.needsUpdate=true;reset()
    buttons.forEach((b,k)=>b.setAttribute('aria-pressed',k===group[i]))
    menu.value=i<2?'':String(i)
    $('#free').href='../#0'+(group[i]+1)
    history.replaceState(null,'','#'+file)
    note.hidden=true
  }catch(e){if(id===version)note.textContent=names[i]+'加载失败，请点击下方场景重试。'}
}
select(/^#(?:0[1-9]|1[0-9])$/.test(location.hash)?Number(location.hash.slice(1))-1:0)
