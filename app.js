const app = document.querySelector(".app-shell");
const canvas = document.getElementById("dreamCanvas");
const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });

const DRIVE_HOME_FRAGMENT_SHADER = "// \"The Drive Home\" by Martijn Steinrucken aka BigWings - 2017\n// License Creative Commons Attribution-NonCommercial-ShareAlike 3.0 Unported License.\n// Email:countfrolic@gmail.com Twitter:@The_ArtOfCode\n//\n// I was looking for something 3d, that can be made just with a point-line distance function.\n// Then I saw the cover graphic of the song I'm using here on soundcloud, which is a bokeh traffic\n// shot which is a perfect for for what I was looking for.\n//\n// It took me a while to get to a satisfying rain effect. Most other people use a render buffer for\n// this so that is how I started. In the end though, I got a better effect without. Uncomment the\n// DROP_DEBUG define to get a better idea of what is going on.\n//\n// If you are watching this on a weaker device, you can uncomment the HIGH_QUALITY define\n//\n// Music:\n// Mr. Bill - Cheyah (Zefora's digital rain remix) \n// https://soundcloud.com/zefora/cheyah\n//\n// Video can be found here:\n// https://www.youtube.com/watch?v=WrxZ4AZPdOQ\n//\n// Making of tutorial:\n// https://www.youtube.com/watch?v=eKtsY7hYTPg\n//\n\n#define S(x, y, z) smoothstep(x, y, z)\n#define B(a, b, edge, t) S(a-edge, a+edge, t)*S(b+edge, b-edge, t)\n#define sat(x) clamp(x,0.,1.)\n\n#define streetLightCol vec3(1., .7, .3)\n#define headLightCol vec3(.8, .8, 1.)\n#define tailLightCol vec3(1., .1, .1)\n\n#define HIGH_QUALITY\n#define CAM_SHAKE 1.\n#define LANE_BIAS .5\n#define RAIN\n//#define DROP_DEBUG\n\nvec3 ro, rd;\n\nfloat N(float t) {\n\treturn fract(sin(t*10234.324)*123423.23512);\n}\nvec3 N31(float p) {\n    //  3 out, 1 in... DAVE HOSKINS\n   vec3 p3 = fract(vec3(p) * vec3(.1031,.11369,.13787));\n   p3 += dot(p3, p3.yzx + 19.19);\n   return fract(vec3((p3.x + p3.y)*p3.z, (p3.x+p3.z)*p3.y, (p3.y+p3.z)*p3.x));\n}\nfloat N2(vec2 p)\n{\t// Dave Hoskins - https://www.shadertoy.com/view/4djSRW\n\tvec3 p3  = fract(vec3(p.xyx) * vec3(443.897, 441.423, 437.195));\n    p3 += dot(p3, p3.yzx + 19.19);\n    return fract((p3.x + p3.y) * p3.z);\n}\n\n\nfloat DistLine(vec3 ro, vec3 rd, vec3 p) {\n\treturn length(cross(p-ro, rd));\n}\n \nvec3 ClosestPoint(vec3 ro, vec3 rd, vec3 p) {\n    // returns the closest point on ray r to point p\n    return ro + max(0., dot(p-ro, rd))*rd;\n}\n\nfloat Remap(float a, float b, float c, float d, float t) {\n\treturn ((t-a)/(b-a))*(d-c)+c;\n}\n\nfloat BokehMask(vec3 ro, vec3 rd, vec3 p, float size, float blur) {\n\tfloat d = DistLine(ro, rd, p);\n    float m = S(size, size*(1.-blur), d);\n    \n    #ifdef HIGH_QUALITY\n    m *= mix(.7, 1., S(.8*size, size, d));\n    #endif\n    \n    return m;\n}\n\n\n\nfloat SawTooth(float t) {\n    return cos(t+cos(t))+sin(2.*t)*.2+sin(4.*t)*.02;\n}\n\nfloat DeltaSawTooth(float t) {\n    return 0.4*cos(2.*t)+0.08*cos(4.*t) - (1.-sin(t))*sin(t+cos(t));\n}  \n\nvec2 GetDrops(vec2 uv, float seed, float m) {\n    \n    float t = iTime+m*30.;\n    vec2 o = vec2(0.);\n    \n    #ifndef DROP_DEBUG\n    uv.y += t*.05;\n    #endif\n    \n    uv *= vec2(10., 2.5)*2.;\n    vec2 id = floor(uv);\n    vec3 n = N31(id.x + (id.y+seed)*546.3524);\n    vec2 bd = fract(uv);\n    \n    vec2 uv2 = bd;\n    \n    bd -= .5;\n    \n    bd.y*=4.;\n    \n    bd.x += (n.x-.5)*.6;\n    \n    t += n.z * 6.28;\n    float slide = SawTooth(t);\n    \n    float ts = 1.5;\n    vec2 trailPos = vec2(bd.x*ts, (fract(bd.y*ts*2.-t*2.)-.5)*.5);\n    \n    bd.y += slide*2.;\t\t\t\t\t\t\t\t// make drops slide down\n    \n    #ifdef HIGH_QUALITY\n    float dropShape = bd.x*bd.x;\n    dropShape *= DeltaSawTooth(t);\n    bd.y += dropShape;\t\t\t\t\t\t\t\t// change shape of drop when it is falling\n    #endif\n    \n    float d = length(bd);\t\t\t\t\t\t\t// distance to main drop\n    \n    float trailMask = S(-.2, .2, bd.y);\t\t\t\t// mask out drops that are below the main\n    trailMask *= bd.y;\t\t\t\t\t\t\t\t// fade dropsize\n    float td = length(trailPos*max(.5, trailMask));\t// distance to trail drops\n    \n    float mainDrop = S(.2, .1, d);\n    float dropTrail = S(.1, .02, td);\n    \n    dropTrail *= trailMask;\n    o = mix(bd*mainDrop, trailPos, dropTrail);\t\t// mix main drop and drop trail\n    \n    #ifdef DROP_DEBUG\n    if(uv2.x<.02 || uv2.y<.01) o = vec2(1.);\n    #endif\n    \n    return o;\n}\n\nvoid CameraSetup(vec2 uv, vec3 pos, vec3 lookat, float zoom, float m) {\n\tro = pos;\n    vec3 f = normalize(lookat-ro);\n    vec3 r = cross(vec3(0., 1., 0.), f);\n    vec3 u = cross(f, r);\n    float t = iTime;\n    \n    vec2 offs = vec2(0.);\n    #ifdef RAIN\n    vec2 dropUv = uv; \n    \n    #ifdef HIGH_QUALITY\n    float x = (sin(t*.1)*.5+.5)*.5;\n    x = -x*x;\n    float s = sin(x);\n    float c = cos(x);\n    \n    mat2 rot = mat2(c, -s, s, c);\n   \n    #ifndef DROP_DEBUG\n    dropUv = uv*rot;\n    dropUv.x += -sin(t*.1)*.5;\n    #endif\n    #endif\n    \n    offs = GetDrops(dropUv, 1., m);\n    \n    #ifndef DROP_DEBUG\n    offs += GetDrops(dropUv*1.4, 10., m);\n    #ifdef HIGH_QUALITY\n    offs += GetDrops(dropUv*2.4, 25., m);\n    //offs += GetDrops(dropUv*3.4, 11.);\n    //offs += GetDrops(dropUv*3., 2.);\n    #endif\n    \n    float ripple = sin(t+uv.y*3.1415*30.+uv.x*124.)*.5+.5;\n    ripple *= .005;\n    offs += vec2(ripple*ripple, ripple);\n    #endif\n    #endif\n    vec3 center = ro + f*zoom;\n    vec3 i = center + (uv.x-offs.x)*r + (uv.y-offs.y)*u;\n    \n    rd = normalize(i-ro);\n}\n\nvec3 HeadLights(float i, float t) {\n    float z = fract(-t*2.+i);\n    vec3 p = vec3(-.3, .1, z*40.);\n    float d = length(p-ro);\n    \n    float size = mix(.03, .05, S(.02, .07, z))*d;\n    float m = 0.;\n    float blur = .1;\n    m += BokehMask(ro, rd, p-vec3(.08, 0., 0.), size, blur);\n    m += BokehMask(ro, rd, p+vec3(.08, 0., 0.), size, blur);\n    \n    #ifdef HIGH_QUALITY\n    m += BokehMask(ro, rd, p+vec3(.1, 0., 0.), size, blur);\n    m += BokehMask(ro, rd, p-vec3(.1, 0., 0.), size, blur);\n    #endif\n    \n    float distFade = max(.01, pow(1.-z, 9.));\n    \n    blur = .8;\n    size *= 2.5;\n    float r = 0.;\n    r += BokehMask(ro, rd, p+vec3(-.09, -.2, 0.), size, blur);\n    r += BokehMask(ro, rd, p+vec3(.09, -.2, 0.), size, blur);\n    r *= distFade*distFade;\n    \n    return headLightCol*(m+r)*distFade;\n}\n\n\nvec3 TailLights(float i, float t) {\n    t = t*1.5+i;\n    \n    float id = floor(t)+i;\n    vec3 n = N31(id);\n    \n    float laneId = S(LANE_BIAS, LANE_BIAS+.01, n.y);\n    \n    float ft = fract(t);\n    \n    float z = 3.-ft*3.;\t\t\t\t\t\t// distance ahead\n    \n    laneId *= S(.2, 1.5, z);\t\t\t\t// get out of the way!\n    float lane = mix(.6, .3, laneId);\n    vec3 p = vec3(lane, .1, z);\n    float d = length(p-ro);\n    \n    float size = .05*d;\n    float blur = .1;\n    float m = BokehMask(ro, rd, p-vec3(.08, 0., 0.), size, blur) +\n    \t\t\tBokehMask(ro, rd, p+vec3(.08, 0., 0.), size, blur);\n    \n    #ifdef HIGH_QUALITY\n    float bs = n.z*3.;\t\t\t\t\t\t// start braking at random distance\t\t\n    float brake = S(bs, bs+.01, z);\n    brake *= S(bs+.01, bs, z-.5*n.y);\t\t// n.y = random brake duration\n    \n    m += (BokehMask(ro, rd, p+vec3(.1, 0., 0.), size, blur) +\n    \tBokehMask(ro, rd, p-vec3(.1, 0., 0.), size, blur))*brake;\n    #endif\n    \n    float refSize = size*2.5;\n    m += BokehMask(ro, rd, p+vec3(-.09, -.2, 0.), refSize, .8);\n    m += BokehMask(ro, rd, p+vec3(.09, -.2, 0.), refSize, .8);\n    vec3 col = tailLightCol*m*ft; \n    \n    float b = BokehMask(ro, rd, p+vec3(.12, 0., 0.), size, blur);\n    b += BokehMask(ro, rd, p+vec3(.12, -.2, 0.), refSize, .8)*.2;\n    \n    vec3 blinker = vec3(1., .7, .2);\n    blinker *= S(1.5, 1.4, z)*S(.2, .3, z);\n    blinker *= sat(sin(t*200.)*100.);\n    blinker *= laneId;\n    col += blinker*b;\n    \n    return col;\n}\n\nvec3 StreetLights(float i, float t) {\n\t float side = sign(rd.x);\n    float offset = max(side, 0.)*(1./16.);\n    float z = fract(i-t+offset); \n    vec3 p = vec3(2.*side, 2., z*60.);\n    float d = length(p-ro);\n\tfloat blur = .1;\n    vec3 rp = ClosestPoint(ro, rd, p);\n    float distFade = Remap(1., .7, .1, 1.5, 1.-pow(1.-z,6.));\n    distFade *= (1.-z);\n    float m = BokehMask(ro, rd, p, .05*d, blur)*distFade;\n    \n    return m*streetLightCol;\n}\n\nvec3 EnvironmentLights(float i, float t) {\n\tfloat n = N(i+floor(t));\n    \n    float side = sign(rd.x);\n    float offset = max(side, 0.)*(1./16.);\n    float z = fract(i-t+offset+fract(n*234.));\n    float n2 = fract(n*100.);\n    vec3 p = vec3((3.+n)*side, n2*n2*n2*1., z*60.);\n    float d = length(p-ro);\n\tfloat blur = .1;\n    vec3 rp = ClosestPoint(ro, rd, p);\n    float distFade = Remap(1., .7, .1, 1.5, 1.-pow(1.-z,6.));\n    float m = BokehMask(ro, rd, p, .05*d, blur);\n    m *= distFade*distFade*.5;\n    \n    m *= 1.-pow(sin(z*6.28*20.*n)*.5+.5, 20.);\n    vec3 randomCol = vec3(fract(n*-34.5), fract(n*4572.), fract(n*1264.));\n    vec3 col = mix(tailLightCol, streetLightCol, fract(n*-65.42));\n    col = mix(col, randomCol, n);\n    return m*col*.2;\n}\n\nvoid mainImage( out vec4 fragColor, in vec2 fragCoord )\n{\n\tfloat t = iTime;\n    vec3 col = vec3(0.);\n    vec2 uv = fragCoord.xy / iResolution.xy; // 0 <> 1\n    \n    uv -= .5;\n    uv.x *= iResolution.x/iResolution.y;\n    \n    vec2 mouse = iMouse.xy/iResolution.xy;\n    \n    vec3 pos = vec3(.3, .15, 0.);\n    \n    float bt = t * 5.;\n    float h1 = N(floor(bt));\n    float h2 = N(floor(bt+1.));\n    float bumps = mix(h1, h2, fract(bt))*.1;\n    bumps = bumps*bumps*bumps*CAM_SHAKE;\n    \n    pos.y += bumps;\n    float lookatY = pos.y+bumps;\n    vec3 lookat = vec3(0.3, lookatY, 1.);\n    vec3 lookat2 = vec3(0., lookatY, .7);\n    lookat = mix(lookat, lookat2, sin(t*.1)*.5+.5);\n    \n    uv.y += bumps*4.;\n    CameraSetup(uv, pos, lookat, 2., mouse.x);\n   \n    t *= .03;\n    t += mouse.x;\n    \n    // fix for GLES devices by MacroMachines\n    #ifdef GL_ES\n\tconst float stp = 1./8.;\n\t#else\n\tfloat stp = 1./8.;\n\t#endif\n    \n    for(float i=0.; i<1.; i+=stp) {\n       col += StreetLights(i, t);\n    }\n    \n    for(float i=0.; i<1.; i+=stp) {\n        float n = N(i+floor(t));\n    \tcol += HeadLights(i+n*stp*.7, t);\n    }\n    \n    #ifndef GL_ES\n    #ifdef HIGH_QUALITY\n    stp = 1./32.;\n    #else\n    stp = 1./16.;\n    #endif\n    #endif\n    \n    for(float i=0.; i<1.; i+=stp) {\n       col += EnvironmentLights(i, t);\n    }\n    \n    col += TailLights(0., t);\n    col += TailLights(.5, t);\n    \n    col += sat(rd.y)*vec3(.6, .5, .9);\n    \n\tfragColor = vec4(col, 0.);\n}";

const DRIVE_HOME_VERTEX_SHADER = "\nattribute vec2 aPosition;\nvoid main() {\n  gl_Position = vec4(aPosition, 0.0, 1.0);\n}\n";

let shaderProgram = null;
let resolutionLocation = null;
let timeLocation = null;
let mouseLocation = null;
let shaderStartedAt = performance.now();
let shaderMouse = [0, 0, 0, 0];
const recordButton = document.getElementById("recordButton");
const recordFrame = document.getElementById("recordFrame");
const dreamInput = document.getElementById("dreamInput");
const liveCaption = document.getElementById("liveCaption");
const timer = document.getElementById("timer");
const modeLabel = document.getElementById("modeLabel");
const semanticPills = document.getElementById("semanticPills");
const ticketGrid = document.getElementById("ticketGrid");
const statsText = document.getElementById("statsText");
const noiseTip = document.getElementById("noiseTip");
const playerCode = document.getElementById("playerCode");
const playerMood = document.getElementById("playerMood");
const playerCover = document.getElementById("playerCover");
const playerDate = document.getElementById("playerDate");
const dreamTitleInput = document.getElementById("dreamTitleInput");
const dreamEditor = document.getElementById("dreamEditor");
const reviewInsight = document.getElementById("reviewInsight");
const reviewCategoryTag = document.getElementById("reviewCategoryTag");
const reviewReaderTabs = document.getElementById("reviewReaderTabs");
const reviewVoices = document.getElementById("reviewVoices");
const analysisOrb = document.getElementById("analysisOrb");
const analysisTitle = document.getElementById("analysisTitle");
const analysisSummary = document.getElementById("analysisSummary");
const analysisBars = document.getElementById("analysisBars");
const analysisReaderTabs = document.getElementById("analysisReaderTabs");
let autoSaveTimer = null;
const analysisVoices = document.getElementById("analysisVoices");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const STORAGE_KEY = "somnia-dream-records-v2";

const analysisLabels = {
  sky: "悬浮舒展",
  ocean: "密闭沉溺",
  abyss: "失重陷落",
  maze: "歧路彷徨",
  rose: "绯色执念",
};

const emotionalInterpretations = {
  sky: "你渴望挣脱现实琐事的重力。允许自己偶尔精神出逃，向往松弛与自由并不是软弱，而是你开始在关照长期积压的压力。",
  abyss: "近期内心的安全感有些短暂缺失吧？焦虑生活与选择失控是本能，别对自己太苛刻，学着允许一些事情顺其自然。",
  ocean: "你似乎深陷人际或琐碎日常的情绪内耗中。暂时关上心门，躲进这个私密的空间独自疗愈吧，这里很安全，没人能打扰你。",
  maze: "当下正面临纠结的两难抉择，内心在摇摆拉扯。别害怕选错留下遗憾，困在过往与未来之间，每一步其实都是在寻找自己。",
  rose: "那些未竟的遗憾和放不下的人，在你的潜意识深处闪烁着。这执念如此浓烈珍贵，但也请轻轻地抱一抱那个辛苦执着的自己。"
};

const dreamReaders = [
  {
    id: "freud",
    name: "弗洛伊德",
    kicker: "西方经典心理学",
    focus: "欲望 / 压抑 / 关系",
  },
  {
    id: "jung",
    name: "荣格",
    kicker: "象征派解读",
    focus: "原型 / 阴影 / 成长",
  },
  {
    id: "zhougong",
    name: "周公",
    kicker: "中国传统解梦",
    focus: "意象 / 吉凶 / 提醒",
  },
  {
    id: "counselor",
    name: "现代咨询师",
    kicker: "当代现实情绪",
    focus: "压力 / 情绪 / 边界",
  },
];

let activeReaderId = dreamReaders[0].id;
let currentAnalysisDream = null;
let currentReviewDream = null;

const lexicon = {
  sky: {
    title: "悬浮舒展",
    mood: "潜意识精神出逃",
    music: "ambient_pad_sky",
    words: ["飞", "滑翔", "天空", "云", "风", "漂浮", "升起"],
    colors: ["#bceeff", "#6ebfff", "#f5e9ff"],
    gravity: -0.18,
    speed: 0.45,
  },
  abyss: {
    title: "失重陷落",
    mood: "内心安全感缺失",
    music: "ambient_pad_abyss",
    words: ["坠落", "悬崖", "深渊", "掉下", "下沉", "黑"],
    colors: ["#25193f", "#101018", "#8d69ff"],
    gravity: 0.9,
    speed: 1.6,
  },
  ocean: {
    title: "密闭沉溺",
    mood: "情绪内耗隔离",
    music: "ambient_pad_ocean",
    words: ["水", "深海", "淹没", "海", "浪", "泡", "湖"],
    colors: ["#0a4c7c", "#25c5ff", "#79ebd6"],
    gravity: 0.05,
    speed: 0.25,
  },
  maze: {
    title: "歧路彷徨",
    mood: "两难纠结拉扯",
    music: "ambient_pad_maze",
    words: ["迷宫", "追逐", "逃跑", "奔跑", "门", "找不到"],
    colors: ["#ff8b3d", "#ffd46a", "#de5b87"],
    gravity: 0.16,
    speed: 2.1,
  },
  rose: {
    title: "绯色执念",
    mood: "未竟执念闪光",
    music: "ambient_pad_rose",
    words: ["红", "粉", "玫瑰", "赤", "绯", "血"],
    colors: ["#ff98be", "#ff6f86", "#9079ff"],
    gravity: 0.08,
    speed: 0.8,
  },
};

const dreamMusicPresets = {
  ambient_pad_sky: {
    label: "高空漂浮 · 透明合成器",
    volume: 0.09,
    filter: 1450,
    notes: [261.63, 329.63, 392.0, 523.25],
    wave: "sine",
    lfo: 0.045,
    noise: 0.012,
  },
  ambient_pad_abyss: {
    label: "深渊低频 · 慢速脉冲",
    volume: 0.075,
    filter: 520,
    notes: [65.41, 98.0, 130.81, 196.0],
    wave: "triangle",
    lfo: 0.028,
    noise: 0.02,
  },
  ambient_pad_ocean: {
    label: "水下回声 · 蓝色涌动",
    volume: 0.085,
    filter: 860,
    notes: [146.83, 220.0, 293.66, 440.0],
    wave: "sine",
    lfo: 0.036,
    noise: 0.034,
  },
  ambient_pad_maze: {
    label: "迷宫拨弦 · 不规则回廊",
    volume: 0.082,
    filter: 980,
    notes: [174.61, 233.08, 349.23, 466.16],
    wave: "square",
    lfo: 0.064,
    noise: 0.018,
  },
  ambient_pad_rose: {
    label: "玫瑰暖垫 · 粉色残响",
    volume: 0.088,
    filter: 1120,
    notes: [196.0, 246.94, 329.63, 493.88],
    wave: "triangle",
    lfo: 0.052,
    noise: 0.014,
  },
};

const seededDreams = [
  {
    code: "#RS-260713-05",
    date: "07.13",
    title: "绯色执念 · 花园",
    text: "我走进一座粉色花园，玫瑰像微光一样打开，红色的雾贴着手腕，有人把没说完的话埋进花瓣里。",
    category: "rose",
    mood: "未竟执念闪光",
    music: "ambient_pad_rose",
  },
  {
    code: "#DF-260624",
    date: "06.24",
    title: "悬浮舒展 · 遗憾",
    text: "我在海面上滑翔，下面是一片红色的海，天空像灰白色的幕布。",
    category: "sky",
    mood: "潜意识精神出逃",
    music: "ambient_pad_sky",
  },
  {
    code: "#FL-260622",
    date: "06.22",
    title: "失重陷落 · 无底",
    text: "电梯没有底，楼层数字一直往下，我听见很远的心跳。",
    category: "abyss",
    mood: "内心安全感缺失",
    music: "ambient_pad_abyss",
  },
  {
    code: "#OC-260619",
    date: "06.19",
    title: "密闭沉溺 · 房间",
    text: "房间被海水慢慢填满，灯泡像月亮一样浮在天花板旁边。",
    category: "ocean",
    mood: "情绪内耗隔离",
    music: "ambient_pad_ocean",
  },
];

const legacySeedCodes = ["#DF-260624", "#FL-260622", "#OC-260619", "#MZ-260617"];
const defaultSeedCodes = seededDreams.map((dream) => dream.code);

function normalizeDream(dream, index = 0) {
  const category = lexicon[dream.category] ? dream.category : "sky";
  const profile = lexicon[category];
  return {
    ...dream,
    category,
    title: dream.title || `${profile.title} · 未命名`,
    text: dream.text || "",
    date: dream.date || "--.--",
    colors: profile.colors,
    mood: dream.mood || profile.mood,
    music: dream.music || profile.music,
    variant: typeof dream.variant === "number" ? dream.variant : index % 5,
    analysis: Array.isArray(dream.analysis) ? dream.analysis : analyzeDreamText(dream.text || "", category, dream.code || `${category}-${index}`),
  };
}

function loadDreams() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return seededDreams.slice(0, 4).map(normalizeDream);
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed) || parsed.length === 0) return seededDreams.slice(0, 4).map(normalizeDream);
    const firstFour = parsed.slice(0, 4);
    const storedCodes = firstFour.map((dream) => dream?.code);
    const storedCategories = firstFour.map((dream) => dream?.category).filter(Boolean);
    const hasSingleThemeOnly = firstFour.length === 4 && new Set(storedCategories).size <= 1;
    const isLegacyDefault = storedCodes.length === 4 && storedCodes.every((code, index) => code === legacySeedCodes[index]);
    const isCurrentDefault = storedCodes.length === 4 && storedCodes.every((code, index) => code === defaultSeedCodes[index]);
    if (isLegacyDefault || isCurrentDefault || hasSingleThemeOnly) return seededDreams.slice(0, 4).map(normalizeDream);
    return firstFour.map(normalizeDream);
  } catch (error) {
    console.warn("load_dreams_failed", error);
    return seededDreams.slice(0, 4).map(normalizeDream);
  }
}

function persistDreams() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dreams));
  } catch (error) {
    console.warn("persist_dreams_failed", error);
  }
}

let dreams = loadDreams();
let currentDreamIndex = 0;
let activeCategory = "sky";
let recording = false;
let startedAt = 0;
let tickTimer = null;
let recognition = null;
let demoRecognitionTimer = null;
let demoRecognitionIndex = 0;
let demoDreamCursor = 0;
let dreamVariantCursor = dreams.length;
let dreamSerialCursor = dreams.length + 1;
let transcriptBuffer = "";
let activeDemoDream = null;

const demoDreamScenarios = [
  {
    category: "rose",
    suffix: "花园",
    segments: ["我走进一座粉色花园，", "玫瑰像微光一样打开，", "红色的雾贴着手腕，", "有人把没说完的话埋进花瓣里。"]
  },
  {
    category: "maze",
    suffix: "回廊",
    segments: ["我在一条长长的走廊奔跑，", "每一扇门后都是新的迷宫，", "脚步声一直追逐我，", "我找不到出口却看见墙上有光。"]
  },
  {
    category: "ocean",
    suffix: "蓝室",
    segments: ["房间慢慢被海水淹没，", "深海的泡泡从地板升起来，", "窗外有一片安静的湖，", "我躲在蓝色水光里呼吸。"]
  },
  {
    category: "abyss",
    suffix: "电梯",
    segments: ["电梯突然开始坠落，", "黑色楼层数字一格格熄灭，", "深渊像风一样从脚底打开，", "我听见远处有心跳在下沉。"]
  },
  {
    category: "sky",
    suffix: "云海",
    segments: ["我从屋顶轻轻飞起来，", "穿过很薄的云和风，", "天空像一张透明的纸，", "我在光里慢慢滑翔。"]
  }
];

const state = {
  colors: lexicon.sky.colors,
  gravity: lexicon.sky.gravity,
  speed: lexicon.sky.speed,
  pointerX: 0.5,
  pointerY: 0.5,
};

const visualMoods = {
  sky: { filter: "hue-rotate(185deg) saturate(1.45) brightness(1.12)", mouseX: 0.18 },
  abyss: { filter: "hue-rotate(255deg) saturate(0.72) brightness(0.72) contrast(1.18)", mouseX: 0.78 },
  ocean: { filter: "hue-rotate(155deg) saturate(1.35) brightness(0.9)", mouseX: 0.34 },
  maze: { filter: "hue-rotate(24deg) saturate(1.8) contrast(1.25)", mouseX: 0.92 },
  rose: { filter: "hue-rotate(330deg) saturate(1.7) brightness(1.05)", mouseX: 0.58 },
};

function applyVisualMood(category) {
  const mood = visualMoods[category] || visualMoods.sky;
  canvas.style.filter = recording ? mood.filter : "none";
  shaderMouse = [
    canvas.width * mood.mouseX,
    canvas.height * 0.5,
    canvas.width * mood.mouseX,
    canvas.height * 0.5,
  ];
}

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  const rect = app.getBoundingClientRect();
  const width = Math.floor(rect.width * ratio);
  const height = Math.floor(rect.height * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
}

function compileShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || "Shader compile failed");
  }
  return shader;
}

function createShaderProgram() {
  if (!gl) return;
  const fragmentSource = `
precision highp float;
uniform vec3 iResolution;
uniform float iTime;
uniform vec4 iMouse;
` + DRIVE_HOME_FRAGMENT_SHADER + `
void main() {
  vec4 fragColor;
  mainImage(fragColor, gl_FragCoord.xy);
  gl_FragColor = vec4(fragColor.rgb, 1.0);
}
`;
  const vertexShader = compileShader(gl.VERTEX_SHADER, DRIVE_HOME_VERTEX_SHADER);
  const fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
  shaderProgram = gl.createProgram();
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);
  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(shaderProgram) || "Shader link failed");
  }

  const positionLocation = gl.getAttribLocation(shaderProgram, "aPosition");
  resolutionLocation = gl.getUniformLocation(shaderProgram, "iResolution");
  timeLocation = gl.getUniformLocation(shaderProgram, "iTime");
  mouseLocation = gl.getUniformLocation(shaderProgram, "iMouse");

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.useProgram(shaderProgram);
  gl.enableVertexAttribArray(positionLocation);
  gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
}

function draw(now = 0) {
  if (gl && shaderProgram) {
    gl.useProgram(shaderProgram);
    gl.uniform3f(resolutionLocation, canvas.width, canvas.height, 1);
    gl.uniform1f(timeLocation, (now - shaderStartedAt) / 1000);
    gl.uniform4f(mouseLocation, shaderMouse[0], shaderMouse[1], shaderMouse[2], shaderMouse[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  requestAnimationFrame(draw);
}

function setView(view) {
  app.dataset.view = view;
}

function classify(text) {
  const scores = Object.entries(lexicon).map(([key, item]) => {
    const hits = item.words.filter((word) => text.includes(word));
    return { key, hits, score: hits.length };
  });
  scores.sort((a, b) => b.score - a.score);
  const best = scores[0]?.score ? scores[0] : { key: activeCategory, hits: [] };
  activeCategory = best.key;
  const profile = lexicon[activeCategory];
  state.colors = profile.colors;
  state.gravity = profile.gravity;
  state.speed = recording ? profile.speed : Math.max(0.35, profile.speed * 0.65);
  modeLabel.textContent = profile.mood;
  semanticPills.innerHTML = "";
  applyVisualMood(activeCategory);
  if (best.hits.length && navigator.vibrate) navigator.vibrate([24, 80, 24]);
  return profile;
}

function updateCaption(text) {
  const clean = text.trim();
  liveCaption.classList.remove("is-evaporating");
  liveCaption.textContent = clean || "捕捉空白、雾气、还没有醒来的句子。";
  classify(clean);
}

function evaporateCaption(text, onComplete) {
  const clean = text.trim();
  if (!clean || prefersReducedMotion.matches) {
    onComplete?.();
    return;
  }

  liveCaption.classList.add("is-evaporating");
  liveCaption.textContent = "";

  const fragment = document.createDocumentFragment();
  [...clean].forEach((char, index) => {
    const span = document.createElement("span");
    span.className = "caption-particle";
    span.textContent = char === " " ? "\u00a0" : char;
    span.style.setProperty("--rise-x", `${Math.round((Math.random() - 0.5) * 56)}px`);
    span.style.setProperty("--rise-y", `${Math.round(-34 - Math.random() * 76)}px`);
    span.style.setProperty("--rise-rotate", `${Math.round((Math.random() - 0.5) * 18)}deg`);
    span.style.setProperty("--rise-delay", `${Math.round((index % 9) * 52 + Math.random() * 220)}ms`);
    fragment.appendChild(span);
  });
  liveCaption.appendChild(fragment);

  window.setTimeout(() => {
    liveCaption.classList.remove("is-evaporating");
    onComplete?.();
  }, 1680);
}

function startDemoRecognition() {
  clearInterval(demoRecognitionTimer);
  demoRecognitionIndex = 0;
  transcriptBuffer = "";
  dreamInput.value = "";
  const segments = activeDemoDream?.segments || demoDreamScenarios[0].segments;
  updateCaption("正在接收梦境语音...");
  demoRecognitionTimer = setInterval(() => {
    const next = segments[demoRecognitionIndex];
    if (!next) {
      clearInterval(demoRecognitionTimer);
      demoRecognitionTimer = null;
      return;
    }
    transcriptBuffer += next;
    dreamInput.value = transcriptBuffer;
    updateCaption(transcriptBuffer);
    demoRecognitionIndex += 1;
  }, 1050);
}

function stopRecognition() {
  clearInterval(demoRecognitionTimer);
  demoRecognitionTimer = null;
  if (!recognition) return;
  recognition.onresult = null;
  recognition.onerror = null;
  recognition.stop();
  recognition = null;
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function startRecording(method = "press") {
  if (recording) return;
  activeDemoDream = demoDreamScenarios[demoDreamCursor % demoDreamScenarios.length];
  demoDreamCursor += 1;
  activeCategory = activeDemoDream.category;
  const profile = lexicon[activeCategory];
  state.colors = profile.colors;
  state.gravity = profile.gravity;
  state.speed = profile.speed;
  modeLabel.textContent = profile.mood;
  semanticPills.innerHTML = "";
  recording = true;
  startedAt = Date.now();
  transcriptBuffer = dreamInput.value.trim();
  app.classList.add("is-recording");
  recordFrame.classList.add("is-recording");
  recordButton.setAttribute("aria-label", "结束识别并生成梦境票根");
  document.getElementById("recordHint").innerHTML = "<strong>识别中...</strong><span>Tap again to print ticket</span>";
  if (navigator.vibrate) navigator.vibrate(38);
  console.info("dream_rec_start", { trigger_method: method, timestamp: new Date().toISOString() });
  liveCaption.textContent = "正在聆听您的梦境...";
  applyVisualMood(activeCategory);
  startDemoRecognition();
  tickTimer = setInterval(() => {
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    timer.textContent = formatTime(elapsed);
    if (elapsed >= 165) liveCaption.textContent = "梦境正在接近三分钟边界，索姆尼亚会替你收束它。";
    if (elapsed >= 180) stopRecording();
  }, 250);
}

function stopRecording() {
  if (!recording) return;
  recording = false;
  clearInterval(tickTimer);
  stopRecognition();
  app.classList.remove("is-recording");
  recordFrame.classList.remove("is-recording");
  recordButton.setAttribute("aria-label", "开始识别梦境语音");
  document.getElementById("recordHint").innerHTML = "<strong>识别梦境</strong><span>Tap to reveal your dream</span>";
  canvas.style.filter = "none";
  timer.textContent = "00:00";
  if (navigator.vibrate) navigator.vibrate([45, 30, 75]);
  const text = dreamInput.value.trim() || transcriptBuffer.trim() || liveCaption.textContent.trim();
  const dream = createDream(text);
  dreams = [dream, ...dreams].slice(0, 4);
  persistDreams();
  renderTickets();
  dreamInput.value = "";
  console.info("dream_rec_complete", {
    duration: Math.round((Date.now() - startedAt) / 1000),
    text_length: text.length,
    music_id: dream.music,
  });
  evaporateCaption(text, () => {
    liveCaption.textContent = "下一场梦，可以继续从这里开始...";
    renderAnalysis(dream);
    setTimeout(() => setView("analysis"), 260);
  });
}

function createSeededRandom(seedText) {
  let seed = 2166136261;
  [...seedText].forEach((char) => {
    seed ^= char.charCodeAt(0);
    seed = Math.imul(seed, 16777619);
  });
  return () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    return ((seed ^= seed >>> 16) >>> 0) / 4294967296;
  };
}

function analyzeDreamText(text, category = activeCategory, seedExtra = "") {
  const random = createSeededRandom(`${text}|${category}|${seedExtra}`);
  const rows = Object.entries(lexicon).map(([key, item]) => {
    const hits = item.words.reduce((sum, word) => sum + Math.max(0, text.split(word).length - 1), 0);
    const base = 4 + Math.round(random() * 8);
    const activeBoost = key === category ? 18 + Math.round(random() * 12) : Math.round(random() * 8);
    const hitBoost = hits * (8 + Math.round(random() * 10));
    const score = base + activeBoost + hitBoost;
    return { key, hits, score, label: analysisLabels[key] || item.title };
  });
  const total = rows.reduce((sum, row) => sum + row.score, 0) || 1;
  const ranked = rows
    .map((row) => ({ ...row, percent: Math.max(3, Math.round((row.score / total) * 100)) }))
    .sort((a, b) => b.percent - a.percent);
  const diff = 100 - ranked.reduce((sum, row) => sum + row.percent, 0);
  if (ranked[0]) ranked[0].percent += diff;
  return ranked;
}

function extractDreamSignals(text, category) {
  const rows = analyzeDreamText(text, category, `signals-${text}`);
  const dominant = rows[0]?.label || lexicon[category]?.title || "梦境";
  const secondary = rows[1]?.label || "情绪波动";
  const image = {
    sky: "飞行、云层与上升感",
    abyss: "坠落、黑暗与失重感",
    ocean: "海水、淹没与包裹感",
    maze: "追逐、门与迷路感",
    rose: "红色、玫瑰与执念感",
  }[category] || "模糊但强烈的象征画面";
  return { rows, dominant, secondary, image };
}

function buildReaderInterpretations(dream) {
  const text = dream.text || "";
  const category = dream.category || "sky";
  const signals = extractDreamSignals(text, category);
  const categoryTitle = lexicon[category]?.title || "梦境";
  return {
    freud: {
      title: "被压住的情绪正在借梦出场",
      body: `如果从弗洛伊德的角度看，这场梦像是在替那些白天没说完的欲望与不安发声。${signals.image}不是单纯的画面，更像你在关系、控制感或安全感上的潜在拉扯。梦里最强的线索是“${signals.dominant}”，它可能指向你内心真正介意却尚未正视的部分。`,
      tags: ["压抑情绪", "关系拉扯", categoryTitle],
    },
    jung: {
      title: "你的潜意识正在用象征和你说话",
      body: `荣格会把这场梦看成一次象征性的自我显影。${signals.image}像一种原型画面，把你正在经历的心理阶段投射出来。这里最突出的不是事件本身，而是“${signals.dominant}”与“${signals.secondary}”共同组成的隐喻，它提示你正在靠近某个还没完全整合的自己。`,
      tags: ["原型象征", "阴影整合", "自我成长"],
    },
    zhougong: {
      title: "古典意象里，这是一场有提醒意味的梦",
      body: `如果放到传统解梦里看，${signals.image}往往不只是情绪，也带着对现实处境的提醒。周公的解读不会只问你“怎么想”，还会看这类意象在生活中指向什么变化。“${signals.dominant}”偏重心事与际遇，“${signals.secondary}”则像在提醒你近期要留意内心所系之事。`,
      tags: ["传统意象", "生活提醒", "吉凶参照"],
    },
    counselor: {
      title: "这场梦和你最近的生活状态很近",
      body: `如果交给现代心理咨询师来听，这更像是一份情绪现场记录。${signals.image}说明你的大脑正在处理近期的压力、关系边界，或某种难以消化的感受。当前最明显的主题是“${signals.dominant}”，它和现实中的紧绷点可能是连着的，所以这场梦不是要你害怕，而是在提醒你停下来照顾自己。`,
      tags: ["现实压力", "情绪负荷", "自我照顾"],
    },
  };
}

function createDream(text) {
  const profile = classify(text);
  const scenario = activeDemoDream;
  const now = new Date();
  const dateCode = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const prefix = activeCategory === "sky" ? "DF" : activeCategory === "abyss" ? "FL" : activeCategory === "ocean" ? "OC" : activeCategory === "maze" ? "MZ" : "RS";
  const serial = String(dreamSerialCursor++).padStart(2, "0");
  const variant = dreamVariantCursor++ % 5;
  const code = `#${prefix}-${dateCode}-${serial}`;
  return {
    code,
    date: `${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")}`,
    title: `${profile.title} · ${scenario?.suffix || "新梦"}`,
    text: text.slice(0, 280),
    category: activeCategory,
    colors: profile.colors,
    mood: profile.mood,
    music: profile.music,
    variant,
    analysis: analyzeDreamText(text, activeCategory, `${code}-${variant}`),
  };
}

function renderAnalysisMarkup(dream) {
  return (dream.analysis || analyzeDreamText(dream.text, dream.category, dream.code || dream.title))
    .map(
      (row, index) => `
        <article class="analysis-row" style="--p:${row.percent}%;--delay:${index * 90}ms" aria-label="${row.label} 占比 ${row.percent}%">
          <div class="analysis-row-head">
            <span>${row.label}</span>
            <strong><b>${row.percent}</b><em>%</em></strong>
          </div>
          <div class="analysis-track"><i></i><span>${row.percent}%</span></div>
        </article>
      `
    )
    .join("");
}

function renderVoiceMarkup(dream, readerId = activeReaderId) {
  const interpretations = buildReaderInterpretations(dream);
  const reader = dreamReaders.find((item) => item.id === readerId) || dreamReaders[0];
  const item = interpretations[reader.id];
  return `
    <article class="analysis-voice-card" style="--delay:0ms">
      <div class="analysis-voice-head">
        <div>
          <p>${reader.kicker}</p>
          <h3>${reader.name}</h3>
        </div>
        <span>${reader.focus}</span>
      </div>
      <strong>${item.title}</strong>
      <p class="analysis-voice-copy">${item.body}</p>
      <div class="analysis-voice-tags">
        ${item.tags.map((tag) => `<i>${tag}</i>`).join("")}
      </div>
    </article>
  `;
}

function syncReaderPanels() {
  if (currentAnalysisDream) renderAnalysis(currentAnalysisDream);
  if (currentReviewDream) renderReviewPanel(currentReviewDream);
}

function renderReaderTabs(target) {
  if (!target) return;
  target.innerHTML = dreamReaders
    .map(
      (reader) => `
        <button type="button" class="analysis-reader-tab ${reader.id === activeReaderId ? "is-active" : ""}" data-reader="${reader.id}">
          <span>${reader.name}</span>
          <small>${reader.kicker}</small>
        </button>
      `
    )
    .join("");

  target.querySelectorAll("[data-reader]").forEach((button) => {
    button.addEventListener("click", () => {
      activeReaderId = button.dataset.reader || dreamReaders[0].id;
      syncReaderPanels();
    });
  });
}

function renderAnalysis(dream) {
  if (!dream || !analysisBars || !analysisOrb) return;
  const isNewDream = currentAnalysisDream?.code !== dream.code;
  currentAnalysisDream = dream;
  if (isNewDream) activeReaderId = dreamReaders[0].id;
  const colors = dream.colors || lexicon[dream.category]?.colors || ["#ed93b1", "#d85a30", "#378add"];
  [analysisOrb, analysisBars, analysisVoices].filter(Boolean).forEach((node) => {
    node.style.setProperty("--orb-a", colors[0]);
    node.style.setProperty("--orb-b", colors[1]);
    node.style.setProperty("--orb-c", colors[2]);
  });
  analysisTitle.textContent = "梦境解析";
  analysisSummary.textContent = `同一场梦，会在四种回声里显影。${emotionalInterpretations[dream.category] || ""}`;
  analysisBars.innerHTML = renderAnalysisMarkup(dream);
  renderReaderTabs(analysisReaderTabs);
  if (analysisVoices) analysisVoices.innerHTML = renderVoiceMarkup(dream, activeReaderId);
}

function renderReviewPanel(dream) {
  if (!dream) return;
  const isNewDream = currentReviewDream?.code !== dream.code;
  currentReviewDream = dream;
  if (isNewDream) activeReaderId = dreamReaders[0].id;
  if (dreamTitleInput) dreamTitleInput.value = dream.title || "";
  if (dreamEditor) dreamEditor.value = dream.text || "";
  if (playerDate) playerDate.textContent = dream.title || "--.--";
  if (playerCode) playerCode.textContent = dream.code;
  if (playerMood) playerMood.textContent = dream.mood;
  if (reviewInsight) reviewInsight.textContent = `同一场梦，会在四种回声里显影。${emotionalInterpretations[dream.category] || ""}`;
  if (reviewCategoryTag) reviewCategoryTag.textContent = lexicon[dream.category]?.title || "梦境";
  renderReaderTabs(reviewReaderTabs);
  if (reviewVoices) reviewVoices.innerHTML = renderVoiceMarkup(dream, activeReaderId);
}

function renderTickets() {
  ticketGrid.innerHTML = dreams.map((dream, index) => ticketTemplate(dream, index)).join("");
  ticketGrid.querySelectorAll("[data-replay]").forEach((button) => {
    button.addEventListener("click", () => playDream(Number(button.dataset.replay)));
  });
  ticketGrid.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      deleteDreamAtIndex(Number(button.dataset.delete));
    });
  });
  const counts = dreams.reduce((acc, dream) => {
    acc[dream.category] = (acc[dream.category] || 0) + 1;
    return acc;
  }, {});
  const total = dreams.length || 1;
  statsText.textContent = Object.entries(counts)
    .map(([key, value]) => `${Math.round((value / total) * 100)}% ${lexicon[key]?.title.split("·")[0] || "未知"}`)
    .join(" | ");
}

function ticketTemplate(dream, index) {
  const colors = dream.colors || lexicon[dream.category]?.colors || ["#ed93b1", "#d85a30", "#378add"];
  const topRow = (dream.analysis || analyzeDreamText(dream.text, dream.category, dream.code || dream.title))[0] || { label: lexicon[dream.category]?.title || "梦境", percent: 100 };
  const variant = dream.variant ?? index;
  const gradient = `linear-gradient(135deg, ${colors[0]}, ${colors[1]}, ${colors[2]})`;
  const mesh = `radial-gradient(circle at 24% 22%, ${colors[0]}, transparent 34%), radial-gradient(circle at 78% 36%, ${colors[2]}, transparent 30%), radial-gradient(circle at 48% 82%, ${colors[1]}, transparent 38%)`;
  const tilt = [-7, 5, -3, 8, -5][variant % 5];
  const phase = ["0s", "-1.2s", "-2.4s", "-3.1s", "-4.2s"][variant % 5];
  return `
    <article class="ticket organic-ticket organic-ticket-${variant % 5}" style="--ticket-gradient:${gradient};--ticket-mesh:${mesh};--c1:${colors[0]};--c2:${colors[1]};--c3:${colors[2]};--tilt:${tilt}deg;--phase:${phase}">
      <div class="ticket-code">
        <span>${dream.code}</span>
        <span>${dream.date}</span>
      </div>
      <div class="organic-stage" aria-hidden="true">
        <div class="organic-solid">
          <span></span><span></span><span></span>
        </div>
      </div>
      <div class="ticket-copy">
        <small>${topRow.label} · ${topRow.percent}% 情绪浓度</small>
        <h2>${dream.title}</h2>
        <p>${dream.text.slice(0, 46)}${dream.text.length > 46 ? "…" : ""}</p>
      </div>
      <div class="ticket-actions">
        <button data-replay="${index}" class="ticket-enter">进入这场梦 ↗</button>
        <button data-delete="${index}" class="ticket-delete" aria-label="删除这场梦">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M4 7H20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <path d="M9 7V5.5C9 4.67 9.67 4 10.5 4H13.5C14.33 4 15 4.67 15 5.5V7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <path d="M6.5 7L7.2 19.2C7.27 20.32 8.2 21.2 9.32 21.2H14.68C15.8 21.2 16.73 20.32 16.8 19.2L17.5 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M10 11V17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <path d="M14 11V17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </button>
      </div>
    </article>
  `;
}

function playDream(index) {
  const dream = dreams[index];
  if (!dream) return;
  currentDreamIndex = index;
  const colors = dream.colors || lexicon[dream.category]?.colors || ["#ed93b1", "#d85a30", "#378add"];
  const variant = dream.variant ?? index;
  const gradient = `linear-gradient(135deg, ${colors[0]}, ${colors[1]}, ${colors[2]})`;
  const mesh = `radial-gradient(circle at 24% 22%, ${colors[0]}, transparent 34%), radial-gradient(circle at 78% 36%, ${colors[2]}, transparent 30%), radial-gradient(circle at 48% 82%, ${colors[1]}, transparent 38%)`;
  const tilt = [-7, 5, -3, 8, -5][variant % 5];
  const phase = ["0s", "-1.2s", "-2.4s", "-3.1s", "-4.2s"][variant % 5];

  playerCode.textContent = dream.code;
  playerMood.textContent = dream.mood;
  renderReviewPanel(dream);

  [app, document.querySelector(".view-player")].forEach((node) => {
    if (!node) return;
    node.style.setProperty("--player-a", colors[0]);
    node.style.setProperty("--player-b", colors[1]);
    node.style.setProperty("--player-c", colors[2]);
  });

  if (playerCover) {
    playerCover.className = `player-cover organic-ticket organic-ticket-${variant % 5}`;
    playerCover.style.setProperty("--ticket-gradient", gradient);
    playerCover.style.setProperty("--ticket-mesh", mesh);
    playerCover.style.setProperty("--c1", colors[0]);
    playerCover.style.setProperty("--c2", colors[1]);
    playerCover.style.setProperty("--c3", colors[2]);
    playerCover.style.setProperty("--tilt", `${tilt}deg`);
    playerCover.style.setProperty("--phase", phase);
  }

  state.colors = colors;
  state.speed = 0.8;
  state.gravity = lexicon[dream.category]?.gravity || 0.05;
  activeCategory = dream.category;
  setView("player");
}

dreamInput.addEventListener("input", () => updateCaption(dreamInput.value));
recordButton.addEventListener("click", (event) => {
  event.preventDefault();
  if (recording) stopRecording();
  else startRecording("click");
});
recordFrame.addEventListener("dblclick", () => {
  if (recording) stopRecording();
  else startRecording("double_tap");
});

window.addEventListener("pointermove", (event) => {
  const rect = app.getBoundingClientRect();
  const localX = Math.min(Math.max(event.clientX - rect.left, 0), rect.width);
  const localY = Math.min(Math.max(event.clientY - rect.top, 0), rect.height);
  state.pointerX = localX / Math.max(1, rect.width);
  state.pointerY = localY / Math.max(1, rect.height);
  const ratio = window.devicePixelRatio || 1;
  shaderMouse = [localX * ratio, (rect.height - localY) * ratio, localX * ratio, (rect.height - localY) * ratio];
  document.documentElement.style.setProperty("--fx", `${state.pointerX * 100}%`);
  document.documentElement.style.setProperty("--fy", `${state.pointerY * 100}%`);
});

document.getElementById("openMuseum")?.addEventListener("click", () => setView("museum"));
document.getElementById("openMuseumBottom").addEventListener("click", () => setView("museum"));
document.getElementById("openMuseumFromAnalysis")?.addEventListener("click", () => setView("museum"));
document.getElementById("backRecordFromAnalysis")?.addEventListener("click", () => setView("record"));
document.getElementById("backHome").addEventListener("click", () => setView("record"));
document.getElementById("closePlayer").addEventListener("click", () => setView("museum"));

const museumView = document.getElementById("museumView");
if (museumView) {
  museumView.addEventListener("scroll", () => {
    museumView.classList.toggle("is-scrolled", museumView.scrollTop > 2);
  }, { passive: true });
}

document.getElementById("radarButton")?.addEventListener("click", () => {
  noiseTip.textContent = "潜意识雷达：语义越清晰，票根色谱越稳定";
  noiseTip.classList.add("show");
  setTimeout(() => {
    noiseTip.classList.remove("show");
    noiseTip.textContent = "环境有些喧嚣，建议将手机靠近嘴边";
  }, 2200);
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
if (gl) {
  try {
    createShaderProgram();
  } catch (error) {
    console.error(error);
  }
}
renderTickets();
draw();

function saveDreamEdits() {
  const current = dreams[currentDreamIndex];
  if (!current) return;

  const nextTitle = dreamTitleInput?.value.trim() || current.title;
  const nextText = dreamEditor?.value.trim() || current.text;
  const category = classify(nextText).title ? activeCategory : current.category;
  const profile = lexicon[category];
  const updated = normalizeDream({
    ...current,
    title: nextTitle,
    text: nextText,
    category,
    colors: profile.colors,
    mood: profile.mood,
    music: profile.music,
    analysis: analyzeDreamText(nextText, category, `${current.code}-${current.variant ?? currentDreamIndex}`),
  }, currentDreamIndex);

  dreams[currentDreamIndex] = updated;
  persistDreams();
  renderTickets();
  renderReviewPanel(updated);
  renderAnalysis(updated);
  playDream(currentDreamIndex);
}

function deleteDreamAtIndex(index) {
  const current = dreams[index];
  if (!current) return;

  const confirmed = window.confirm(`确定删除「${current.title}」吗？这场梦会从收藏馆里移除。`);
  if (!confirmed) return;

  dreams.splice(index, 1);
  if (currentDreamIndex > index) currentDreamIndex -= 1;
  else if (currentDreamIndex === index) currentDreamIndex = Math.min(index, Math.max(0, dreams.length - 1));

  persistDreams();
  renderTickets();

  if (!dreams.length) {
    currentDreamIndex = 0;
    return;
  }

  if (app.dataset.view === "player") {
    playDream(currentDreamIndex);
  } else {
    renderReviewPanel(dreams[currentDreamIndex]);
    renderAnalysis(dreams[currentDreamIndex]);
  }
}

function queueAutoSave() {
  window.clearTimeout(autoSaveTimer);
  autoSaveTimer = window.setTimeout(() => {
    saveDreamEdits();
  }, 220);
}

dreamEditor?.addEventListener("input", () => {
  queueAutoSave();
});

dreamTitleInput?.addEventListener("input", () => {
  queueAutoSave();
});
