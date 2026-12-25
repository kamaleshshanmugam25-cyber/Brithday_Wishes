import * as THREE from 'three';

const R = Math.random;
const TAU = Math.PI * 2;
const clamp = (v) => Math.max(0, Math.min(1, v));
const sm = (v) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};

// Painterly jewel-toned palette matching Image 2 (deep indigo/violet -> berry magenta -> coral rose -> golden amber)
const RAMP = [
  [0.2, 0.09, 0.4],
  [0.78, 0.16, 0.42],
  [0.95, 0.44, 0.42],
  [1.0, 0.78, 0.44],
];

const grade = (l) => {
  const x = clamp(l) * 2.999;
  const i = x | 0;
  return RAMP[i].map((v, m) => v + (RAMP[i + 1][m] - v) * (x - i));
};

const makeTex = (w, h, drawFn) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'));
  return new THREE.CanvasTexture(c);
};

const radialGrad = (ctx, cx, cy, r, stops) => {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  stops.forEach((s) => g.addColorStop(...s));
  return g;
};

// 4-flower rich multi-layered atlas (1024x256) with velvety petals & glowing centers
function createFlowerAtlas() {
  return makeTex(1024, 256, (x) => {
    const ring = (n, len, w, brightness, offset = 0, rim = 255) => {
      for (let i = 0; i < n; i++) {
        x.save();
        x.rotate(offset + (i * TAU) / n);
        const g = x.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, `rgb(${(brightness * 0.32) | 0},0,0)`);
        g.addColorStop(0.7, `rgb(${brightness},0,0)`);
        g.addColorStop(1, `rgb(${rim},0,0)`);
        x.fillStyle = g;
        x.beginPath();
        x.ellipse(len * 0.5, 0, len * 0.5, w * 0.5, 0, 0, TAU);
        x.fill();
        x.restore();
      }
    };
    const eye = (r) => {
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, 'rgb(255,255,0)');
      g.addColorStop(0.7, 'rgb(235,235,0)');
      g.addColorStop(1, 'rgba(200,180,0,0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(0, 0, r, 0, TAU);
      x.fill();
    };

    [
      // 0: Lush multi-layered Rose
      () => {
        ring(8, 122, 92, 230, 0, 255);
        ring(7, 98, 76, 185, 0.45, 245);
        ring(6, 74, 62, 235, 0.2, 255);
        ring(5, 50, 44, 195, 0.85, 250);
        ring(4, 28, 24, 250, 0.3, 255);
        eye(12);
      },
      // 1: White Daisy with bright golden eye
      () => {
        ring(20, 122, 24, 245, 0, 255);
        ring(16, 102, 22, 210, 0.2, 245);
        eye(28);
      },
      // 2: Broad glowing 6-petal Cosmos / Star flower
      () => {
        ring(6, 122, 94, 245, 0, 255);
        ring(6, 76, 56, 200, 0.52, 245);
        eye(22);
      },
      // 3: Velvet 8-petal Ranunculus
      () => {
        ring(9, 122, 62, 225, 0, 255);
        ring(8, 86, 48, 245, 0.38, 255);
        ring(6, 52, 34, 215, 0.15, 250);
        eye(18);
      },
    ].forEach((fn, i) => {
      x.save();
      x.translate(128 + i * 256, 128);
      fn();
      x.restore();
    });
  });
}

// Parametric shape outline helpers for the opening aerial garden
function sampleShapePoint(shape, t, scale = 1.0) {
  if (shape === 'circle') {
    return [Math.cos(t) * 16 * scale, Math.sin(t) * 16 * scale];
  }
  if (shape === 'star') {
    const r = (12.5 + 5.8 * Math.cos(5 * t)) * scale;
    return [Math.cos(t - Math.PI / 2) * r, Math.sin(t - Math.PI / 2) * r];
  }
  if (shape === 'infinity') {
    const denom = 1 + Math.sin(t) * Math.sin(t);
    const x = (19 * Math.cos(t)) / denom;
    const z = (19 * Math.sin(t) * Math.cos(t)) / denom;
    return [x * scale, z * scale];
  }
  if (shape === 'butterfly') {
    const s = (Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t) - Math.pow(Math.sin(t / 12), 5)) * 4.4 * scale;
    return [Math.sin(t) * s, -Math.cos(t) * s];
  }
  // Default: Heart
  const x = 16 * Math.pow(Math.sin(t), 3);
  const z = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
  return [x * scale, z * scale];
}

// GPU Vertex Shader:
// - Meadow growth wave + fairy-light twinkle + breeze
// - Swirling pink/gold vortex transition into the 3D petal-made portrait
// - Gentle living waves & sparkle shimmer across the completed portrait
const VS = `
attribute vec3 aT,aC,aP;
attribute float aS,aK,aZ,aFace;
uniform float uT,uB,uScale,uGlow;
varying vec3 vC;
varying float vK,vA,vM;
void main(){
  float k=smoothstep(0.,1.,clamp((uT-10.2-aS*2.6)/3.6,0.,1.)),s=sin(k*3.14159);
  vec3 p=position;
  float d=length(p.xz)-mod(uT*16.,70.);
  float wind=sin(uT*1.4+p.x*.16+p.z*.16)*.14;
  p.y+=sin(uT*1.8+aS*32.)*.16+exp(-d*d/8.)*1.2;
  p.x+=wind*(1.-k);

  // Swirling vortex morph into portrait
  p=mix(p,aT,k);
  float edge=smoothstep(0.28,0.55,1.-aFace);
  p.xy+=k*edge*vec2(sin(uT*1.1+aS*40.),cos(uT*.9+aS*70.))*0.85;
  p.z+=k*sin(uT*1.9+aT.x*.28+aT.y*.22)*0.42;
  float swirl=s*(2.8+aS*3.4);
  p.xz=mat2(cos(swirl),sin(swirl),-sin(swirl),cos(swirl))*p.xz;
  p.y+=s*(8.+aS*16.);

  vec4 mv=modelViewMatrix*vec4(p,1.);

  // Fairy-light flicker in the meadow
  float flicker=0.72+0.28*sin(uT*4.6+aS*65.);
  vec3 meadowCol=aC*mix(0.62,1.15,flicker);
  vec3 portraitCol=aP*(1.+k*(0.12+0.65*edge)*(0.35*pow(max(0.,sin(uT*2.2-aT.y*.22)),6.)+0.95*pow(max(0.,sin(uT*2.4+aS*90.)),20.)));
  vC=mix(meadowCol,portraitCol,smoothstep(0.32,0.84,k));

  vM=1.-k;
  vK=aK;
  vA=mix(0.95,mix(0.75,0.42,aFace),k);

  // Seamless gallery-grade floral mosaic: crisp fine petals on eyes/lips, lush velvety petals on hair
  float faceSize=mix(0.56,0.30,aFace);
  float z=mix(aZ,faceSize*(0.85+0.3*fract(aS*11.7)),k);

  float growDelay=0.4+length(position.xz)/30.+aS*0.28;
  float g=clamp((uB-growDelay)/0.65,0.,1.);
  z*=g*(2.1-1.1*g);

  gl_Position=projectionMatrix*mv;
  if(g<=0.)gl_Position=vec4(2.,2.,2.,1.);

  if(uGlow>0.){
    // Never place blurry glow blobs over the eyes, nose, or smile
    if(aFace>0.32||fract(aS*7.31)>0.18+edge*k*0.22){z=0.;gl_Position=vec4(2.,2.,2.,1.);}
    z*=3.0;
  }
  gl_PointSize=min(z*uScale/max(1.,-mv.z),uGlow>0.?180.:240.);
}`;

const FS = `
uniform sampler2D map;
uniform float uGlow;
varying vec3 vC;
varying float vK,vA,vM;
void main(){
  if(uGlow>0.){
    float r=max(0.,1.-length(gl_PointCoord-.5)*2.);
    gl_FragColor=vec4(vC,r*r*0.09*vA);
    return;
  }
  vec4 t=texture2D(map,vec2((gl_PointCoord.x+vK)/4.,1.-gl_PointCoord.y));
  if(t.a<.42)discard;
  vec3 petal=vC*(0.34+0.78*t.r)+pow(t.r,6.)*0.08;
  gl_FragColor=vec4(mix(petal,vec3(1.,.82,.34),t.g*vM),1.);
}`;

const SKYV = `varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const SKYF = `
uniform float uB;
varying vec3 d;
void main(){
  float a=atan(d.z,d.x);
  // Deep velvety midnight navy so the glowing floral portrait pops with cinema contrast
  vec3 c=mix(vec3(.045,.02,.095),vec3(.008,.012,.042),smoothstep(-.25,.85,d.y));
  for(int i=0;i<3;i++){
    float n=float(i);
    float w=d.y-.06-.18*n-.09*sin(a*(2.+n)+uB*.45+n*2.)-.03*sin(a*6.-uB*.8);
    c+=mix(vec3(.04,.38,.44),vec3(.45,.10,.42),n*.5)*exp(-w*w*115.)*(.16+.09*sin(a*18.+uB+n));
  }
  gl_FragColor=vec4(c,1.);
}`;

export class GiftGardenScene {
  constructor(canvas, { onCaptionChange } = {}) {
    this.canvas = canvas;
    this.onCaptionChange = onCaptionChange;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.scene = null;
    this.camera = null;
    this.uniforms = null;
    this.keyframes = [];
    this.rafId = null;
    this.t0 = 0;
    this.msg = '';
    this.lastCaption = '';
    this.disposed = false;

    this._onResize = () => {
      if (this.camera && this.uniforms) this._updateSize();
    };
    window.addEventListener('resize', this._onResize);
  }

  _cloud(pos, size, color, map, opacity) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const p = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size,
        color,
        map,
        opacity,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(p);
    return p;
  }

  // Subtle photographic base under the dense flower petals with soft bottom & side fade
  // so cropped photo borders never show a hard line
  _bakePortraitBase(photo, crop, fx, fy) {
    const tex = makeTex(768, 960, (x) => {
      x.drawImage(photo, ...crop, 0, 0, 768, 960);
      x.globalCompositeOperation = 'destination-in';

      // Soft bottom fade to eliminate flat horizontal crop edge
      const bGrad = x.createLinearGradient(0, 560, 0, 955);
      bGrad.addColorStop(0, '#000');
      bGrad.addColorStop(0.65, 'rgba(0,0,0,0.45)');
      bGrad.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = bGrad;
      x.fillRect(0, 0, 768, 960);

      // Soft elliptical outer feather around head & shoulders
      x.save();
      x.translate(fx * 768, Math.min(fy * 960 + 115, 480));
      x.scale(1, 1.2);
      x.fillStyle = radialGrad(x, 0, 0, 380, [
        [0, '#000'],
        [0.62, '#000'],
        [1, '#0000'],
      ]);
      x.fillRect(-768, -768, 1536, 1536);
      x.restore();
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _updateSize() {
    const d = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.renderer.setPixelRatio(d);
    this.renderer.setSize(W, H, false);
    this.camera.aspect = W / H;
    this.camera.updateProjectionMatrix();
    this.uniforms.uScale.value = (H * d) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    const D = Math.max(54, 34 / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect));

    // 4-Act Camera Choreography matching the reference video:
    // 0s-3.2s: High top-down glowing heart garden
    // 3.2s-7.4s: Spiral dive low right into the blooming fairy-light meadow
    // 7.4s-10.8s: Sweep low looking UP toward the moon & lifting butterflies
    // 10.8s-16.5s: Pull back as the swirling petal vortex forms the portrait
    this.keyframes = [
      [0.0, 0.0, 4, 80, 0],
      [2.8, 0.08, 12, 66, 0],
      [6.2, 3.8, 22, 6.5, 2.2],
      [9.4, 5.4, 18, 3.6, 11.5],
      [12.2, TAU, 44, 24, 26],
      [15.8, TAU, D, 36, 36.5],
    ];
  }

  _cam(t, c) {
    const K = this.keyframes;
    let i = 0;
    while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i];
    const b = K[i + 1];
    const h = b[0] - a[0];
    const u = clamp((t - a[0]) / h);
    const u2 = u * u;
    const u3 = u2 * u;
    const sl = (j) => (K[j + 1][c] - K[j][c]) / (K[j + 1][0] - K[j][0]);
    const m = (j) => {
      if (j < 1 || j > K.length - 2) return 0;
      const p = sl(j - 1);
      const n = sl(j);
      return p * n > 0 ? (2 * p * n) / (p + n) : 0;
    };
    return (
      (2 * u3 - 3 * u2 + 1) * a[c] +
      (u3 - 2 * u2 + u) * h * m(i) +
      (3 * u2 - 2 * u3) * b[c] +
      (u3 - u2) * h * m(i + 1)
    );
  }

  build({ photo, crop, fx, fy, name, message, shape = 'heart' }) {
    this.msg = message || 'every flower led me to you';
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060918);
    this.camera = new THREE.PerspectiveCamera(54, 1, 0.5, 850);
    this.uniforms = {
      uT: { value: 0 },
      uB: { value: 0 },
      uScale: { value: 1 },
      map: { value: createFlowerAtlas() },
    };

    // Rasterize friend's name cleanly with crisp strokes so every letter is sharp & readable
    const cleanName = (name || 'Friend').trim() || 'Friend';
    const mc = document.createElement('canvas');
    mc.width = 512;
    mc.height = 192;
    const mx = mc.getContext('2d');
    const makeFont = (sz) => `italic 700 ${sz}px Fraunces, Georgia, serif`;
    mx.font = makeFont(96);
    const measured = Math.max(1, mx.measureText(cleanName).width);
    const fontSize = Math.min(112, (96 * 400) / measured);
    mx.font = makeFont(fontSize);
    mx.textAlign = 'center';
    mx.textBaseline = 'middle';
    mx.fillStyle = '#fff';
    mx.fillText(cleanName, 256, 96);
    const md = mx.getImageData(0, 0, 512, 192).data;
    const namePts = [];
    for (let py = 0; py < 192; py++) {
      for (let px = 0; px < 512; px++) {
        if (md[(py * 512 + px) * 4 + 3] > 180) {
          namePts.push([px, py]);
        }
      }
    }

    const spreadX = shape === 'infinity' ? 28 : 34;
    const spreadZ = shape === 'infinity' ? 11 : 14;
    const nameOffsetZ = shape === 'heart' ? -1.5 : 0;

    // Clear zone helper so filler flowers frame the flower-spelled name cleanly
    const isNearName = (wx, wz) => {
      const lx = Math.floor(((wx / spreadX) + 0.5) * 512);
      const lz = Math.floor((((wz - nameOffsetZ) / spreadZ) + 0.5) * 192);
      if (lx < -14 || lx >= 526 || lz < -14 || lz >= 206) return false;
      for (let dz = -10; dz <= 10; dz += 5) {
        for (let dx = -10; dx <= 10; dx += 5) {
          const sx = lx + dx;
          const sz = lz + dz;
          if (sx >= 0 && sx < 512 && sz >= 0 && sz < 192 && md[(sz * 512 + sx) * 4 + 3] > 110) {
            return true;
          }
        }
      }
      return false;
    };
    this.namePlane = null;

    // High-density portrait sampling so the portrait reads as thousands of tiny crisp petals
    const cols = 172;
    const rows = 215;
    const pc = document.createElement('canvas');
    pc.width = cols;
    pc.height = rows;
    const px = pc.getContext('2d');
    px.drawImage(photo, ...crop, 0, 0, cols, rows);
    const pd = px.getImageData(0, 0, cols, rows).data;
    const solid = [];
    for (let p = 0; p < cols * rows; p++) {
      if (pd[p * 4 + 3] >= 128) solid.push(p);
    }
    const isCutout = solid.length < cols * rows * 0.92;

    // Auto-center portrait horizontally using the cutout's opaque pixel centroid
    let sumU = 0;
    for (let k = 0; k < solid.length; k++) {
      const idx = solid[k];
      sumU += ((idx % cols) + 0.5) / cols - 0.5;
    }
    const centerShiftU = solid.length > 0 ? sumU / solid.length : 0;

    // Auto-exposure detection: lift dark/shadowed portraits so face & hair glow radiantly
    let lumSum = 0;
    let lumCount = 0;
    for (let k = 0; k < solid.length; k += 4) {
      const n = solid[k] * 4;
      lumSum += (pd[n] * 0.299 + pd[n + 1] * 0.587 + pd[n + 2] * 0.114) / 255;
      lumCount++;
    }
    const avgLum = lumCount > 0 ? lumSum / lumCount : 0.45;
    // Gentle contrast-preserving lift so eyebrows, eyes, and dark hair stay rich & defined like Image 2
    const exposureGamma = avgLum < 0.34 ? Math.max(0.76, Math.min(0.95, avgLum / 0.35)) : 1.0;
    const liftChannel = (v) => Math.min(1, Math.pow(Math.max(0.015, v), exposureGamma));

    // Vivid floral palette for the meadow
    const hues = [
      [1.0, 0.34, 0.62], // Rose pink
      [0.82, 0.42, 1.0], // Lavender purple
      [0.36, 0.62, 1.0], // Periwinkle blue
      [1.0, 0.72, 0.42], // Warm peach gold
      [0.98, 0.92, 0.96], // Ivory daisy
      [0.98, 0.28, 0.55], // Magenta
    ];

    const A = { position: [], aT: [], aC: [], aP: [], aS: [], aK: [], aZ: [], aFace: [] };
    const st = [];

    let idxCounter = 0;
    let namePlaced = 0;
    const maxNameFlowers = 900; // Controlled count so individual flowers stay visible with zero white blowout!
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let u = (i + 0.5) / cols - 0.5;
        let v = (j + 0.5) / rows - 0.5;
        if (!isCutout && u * u * 1.15 + v * v * 0.92 > 0.25) continue;

        let cell = j * cols + i;
        if (pd[cell * 4 + 3] < 128) {
          if (solid.length && idxCounter % 4 === 0) {
            cell = solid[(R() * solid.length) | 0];
            u = ((cell % cols) + 0.5) / cols - 0.5;
            v = (((cell / cols) | 0) + 0.5) / rows - 0.5;
          } else {
            continue;
          }
        }

        // Organic edge dissolve: eliminate hard horizontal bottom cut & straight vertical side crop lines
        const bottomFade = sm((v - 0.24) / 0.25);
        const sideFade = sm((Math.abs(u) - 0.36) / 0.14);
        const edgeFade = Math.max(bottomFade, sideFade);
        if (edgeFade > 0.01 && R() < edgeFade * 0.88) continue;

        const scatterX = edgeFade * (R() - 0.5) * 3.4;
        const scatterY = -bottomFade * R() * 2.8 + sideFade * (R() - 0.5) * 1.6;

        idxCounter++;
        const isShapeBorder = idxCounter % 6 === 0;
        const isNameFlower = namePts.length > 0 && namePlaced < maxNameFlowers && idxCounter % 18 === 0;
        let x;
        let z;
        let y;
        let col;
        let size;

        if (isNameFlower) {
          const [npx, npy] = namePts[(R() * namePts.length) | 0];
          x = (npx / 512 - 0.5) * spreadX;
          z = (npy / 192 - 0.5) * spreadZ + nameOffsetZ;
          y = 2.6 + R() * 0.25;
          // Distinct warm gold-cream and soft blush flower blooms forming each letter
          col = R() < 0.68 ? [1.0, 0.92, 0.62] : [1.0, 0.72, 0.82];
          size = 0.66 + R() * 0.22;
          namePlaced++;
        } else if (isShapeBorder) {
          const t = R() * TAU;
          const jitter = 0.96 + R() * 0.08;
          [x, z] = sampleShapePoint(shape, t, 1.56 * jitter);
          y = 1.65 + R() * 0.45;
          col = R() < 0.55 ? [1.0, 0.9, 0.88] : [1.0, 0.62, 0.8];
          size = 1.15 + R() * 0.52;
        } else {
          let attempts = 0;
          do {
            const t = R() * TAU;
            const rFill = Math.pow(R(), 0.52);
            if (R() < 0.64) {
              [x, z] = sampleShapePoint(shape, t, 1.48 * rFill);
            } else {
              // Spread outer flowers widely edge-to-edge so desktop & mobile have zero empty side gaps
              const spreadW = 148;
              const spreadH = 104;
              x = (R() - 0.5) * spreadW;
              z = (R() - 0.5) * spreadH;
              // Keep outer scatter clear of the heart border band so the glowing outline pops
              if (Math.hypot(x / 27, z / 24) < 1.05) {
                const pushAngle = Math.atan2(z, x);
                x = Math.cos(pushAngle) * (28 + R() * 44);
                z = Math.sin(pushAngle) * (24 + R() * 32);
              }
            }
            attempts++;
          } while (isNearName(x, z) && attempts < 12);
          y = 0.4 + R() * 1.1;
          col = hues[(R() * hues.length) | 0].map((c) => c * (0.55 + R() * 0.42));
          size = 0.88 + R() * 0.78;
        }

        const n = cell * 4;
        // Refined jitter keeps skin & eyes smooth and crisp without noisy speckles
        const jx = (R() - 0.5) * 0.14;
        const jy = (R() - 0.5) * 0.14;
        A.position.push(x, y, z);
        A.aT.push((u - centerShiftU) * 30 + scatterX + jx, 36.5 - v * 37.5 + scatterY + jy, (R() - 0.5) * 0.45);
        A.aC.push(...col);

        // Harmonized velvet floral palette (warm natural face + berry/plum/indigo/subtle sapphire hair)
        const cRaw = [0, 1, 2].map((m) => pd[n + m] / 255);
        const c = cRaw.map(liftChannel);
        const l = Math.min(1, c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114);
        const faceDist = Math.hypot((u + 0.5 - fx) / 0.28, (v + 0.5 - fy) / 0.32);
        const faceWeight = 1.0 - sm((faceDist - 0.72) / 0.52);
        const tintAmt = 0.2 + (1.0 - faceWeight) * 0.46;
        const graded = grade(l).map((g, m) => g * tintAmt + c[m] * (1.0 - tintAmt));
        // Subtle velvety sapphire accents in deep hair shadows (blended, never confetti-like)
        if (faceWeight < 0.3 && l < 0.3 && R() < 0.14) {
          A.aP.push(0.24, 0.28, 0.62);
        } else {
          A.aP.push(...graded.map((v) => Math.min(1, v)));
        }

        A.aS.push(R());
        A.aK.push((R() * 4) | 0);
        A.aZ.push(size);
        A.aFace.push(faceWeight);

        if (R() < 0.18) st.push(x, 0, z, x, y, z);
      }
    }

    const geo = new THREE.BufferGeometry();
    for (const k in A) {
      geo.setAttribute(
        k,
        new THREE.Float32BufferAttribute(A[k], ['aS', 'aK', 'aZ', 'aFace'].includes(k) ? 1 : 3)
      );
    }

    // Crisp petal layer + soft additive bloom glow layer
    for (const glow of [0, 1]) {
      const p = new THREE.Points(
        geo,
        new THREE.ShaderMaterial({
          vertexShader: VS,
          fragmentShader: FS,
          uniforms: { ...this.uniforms, uGlow: { value: glow } },
          transparent: !!glow,
          depthWrite: !glow,
          blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
        })
      );
      p.frustumCulled = false;
      this.scene.add(p);
    }

    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(st, 3));
    this.stems = new THREE.LineSegments(
      sg,
      new THREE.LineBasicMaterial({ color: 0x2f7a4a, transparent: true, opacity: 0.65 })
    );
    this.scene.add(this.stems);

    // Rich, darker textured midnight garden floor (deep moss, grass tufts & dappled shadow)
    const groundTex = makeTex(512, 512, (ctx) => {
      ctx.fillStyle = radialGrad(ctx, 256, 256, 256, [
        [0, 'rgba(4, 24, 14, 0.96)'],
        [0.48, 'rgba(3, 18, 10, 0.88)'],
        [0.8, 'rgba(2, 12, 7, 0.42)'],
        [1, 'rgba(2, 8, 5, 0)'],
      ]);
      ctx.fillRect(0, 0, 512, 512);

      // Subtle dark moss & dappled moonlight patches so the floor feels like real garden soil/grass
      for (let i = 0; i < 420; i++) {
        const angle = R() * TAU;
        const rad = Math.sqrt(R()) * 235;
        const gx = 256 + Math.cos(angle) * rad;
        const gy = 256 + Math.sin(angle) * rad;
        const r = 4 + R() * 14;
        const shade = R();
        ctx.fillStyle =
          shade < 0.5
            ? `rgba(2, 14, 8, ${0.22 + R() * 0.25})`
            : `rgba(12, 46, 26, ${0.14 + R() * 0.18})`;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, TAU);
        ctx.fill();
      }

      // Soft fine grass blade strokes
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 900; i++) {
        const angle = R() * TAU;
        const rad = Math.sqrt(R()) * 225;
        const gx = 256 + Math.cos(angle) * rad;
        const gy = 256 + Math.sin(angle) * rad;
        const len = 3 + R() * 7;
        const a = R() * TAU;
        ctx.strokeStyle =
          R() < 0.65
            ? `rgba(14, 58, 32, ${0.2 + R() * 0.2})`
            : `rgba(3, 16, 9, ${0.3 + R() * 0.22})`;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + Math.cos(a) * len, gy + Math.sin(a) * len);
        ctx.stroke();
      }

      // Smooth outer alpha mask so the meadow blends invisibly into the night sky
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = radialGrad(ctx, 256, 256, 256, [
        [0, '#000'],
        [0.62, '#000'],
        [0.88, 'rgba(0,0,0,0.45)'],
        [1, '#0000'],
      ]);
      ctx.fillRect(0, 0, 512, 512);
    });
    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(105, 64),
      new THREE.MeshBasicMaterial({ map: groundTex, transparent: true, depthWrite: false })
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.scene.add(this.ground);

    const soft = makeTex(64, 64, (x) => {
      x.fillStyle = radialGrad(x, 32, 32, 32, [
        [0, '#fff'],
        [0.32, '#fff7'],
        [1, '#fff0'],
      ]);
      x.fillRect(0, 0, 64, 64);
    });

    const sprite = (color, s, op) =>
      new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: soft,
          color,
          opacity: op,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );

    // Radiant glowing Moon seen during Act 3 butterfly vortex
    [
      [42, 0.28],
      [16, 0.92],
      [10, 1.0],
    ].forEach(([s, o]) => {
      const m = sprite(0xfff4df, s, o);
      m.scale.set(s, s, 1);
      m.position.set(18, 58, -95);
      this.scene.add(m);
    });

    // Dense twinkling night sky (GPU shader with diamond sparkle twinkle)
    const starPos = [];
    const starCol = [];
    const starSize = [];
    const starPhase = [];
    const starPalette = [
      [1.0, 1.0, 1.0],
      [0.88, 0.78, 1.0],
      [0.72, 0.92, 1.0],
      [1.0, 0.82, 0.92],
      [1.0, 0.92, 0.7],
    ];
    for (let i = 0; i < 2400; i++) {
      const a = R() * TAU;
      const r = 160 + R() * 190;
      starPos.push(Math.cos(a) * r, R() * 290 - 70, Math.sin(a) * r);
      const sc = starPalette[(R() * starPalette.length) | 0];
      starCol.push(...sc);
      starSize.push(1.2 + Math.pow(R(), 2.2) * 4.2);
      starPhase.push(R() * TAU);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.Float32BufferAttribute(starCol, 3));
    starGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(starSize, 1));
    starGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(starPhase, 1));
    const starPoints = new THREE.Points(
      starGeo,
      new THREE.ShaderMaterial({
        uniforms: { uB: this.uniforms.uB },
        vertexShader: `
          attribute float aSize, aPhase;
          varying vec3 vCol;
          varying float vTw;
          uniform float uB;
          void main() {
            vCol = color;
            vTw = 0.55 + 0.45 * sin(uB * 1.9 + aPhase);
            gl_PointSize = aSize * (0.85 + 0.3 * vTw);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vCol;
          varying float vTw;
          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;
            float glow = pow(1.0 - d * 2.0, 2.2);
            gl_FragColor = vec4(vCol, glow * vTw * 0.95);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
      })
    );
    this.scene.add(starPoints);

    // Subtle, ultra-soft distant bokeh orbs (24 clean far-background accents, no clutter)
    const bokehPos = [];
    const bokehCol = [];
    const bokehPhase = [];
    const bokehPalette = [
      [0.85, 0.42, 0.72],
      [0.52, 0.36, 0.92],
      [0.28, 0.62, 0.92],
    ];
    for (let i = 0; i < 24; i++) {
      bokehPos.push(R() * 140 - 70, R() * 80 - 2, -55 - R() * 45);
      bokehCol.push(...bokehPalette[(R() * bokehPalette.length) | 0]);
      bokehPhase.push(R() * TAU);
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.Float32BufferAttribute(bokehPos, 3));
    bokehGeo.setAttribute('color', new THREE.Float32BufferAttribute(bokehCol, 3));
    bokehGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(bokehPhase, 1));
    this.bokeh = new THREE.Points(
      bokehGeo,
      new THREE.ShaderMaterial({
        uniforms: { uB: this.uniforms.uB, uScale: this.uniforms.uScale, map: { value: soft } },
        vertexShader: `
          attribute float aPhase;
          varying vec3 vCol;
          varying float vAlpha;
          uniform float uB, uScale;
          void main() {
            vCol = color;
            vAlpha = 0.035 + 0.03 * sin(uB * 0.7 + aPhase);
            vec3 pos = position;
            pos.y += sin(uB * 0.25 + aPhase) * 2.2;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = min(12.0 * uScale / max(1.0, -mv.z), 120.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform sampler2D map;
          varying vec3 vCol;
          varying float vAlpha;
          void main() {
            vec4 t = texture2D(map, gl_PointCoord);
            gl_FragColor = vec4(vCol, t.a * vAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
      })
    );
    this.bokeh.frustumCulled = false;
    this.scene.add(this.bokeh);

    const ff = [];
    for (let i = 0; i < 360; i++) ff.push(R() * 80 - 40, 1 + R() * 52, R() * 80 - 40);
    this.flies = this._cloud(ff, 0.98, 0xffe29a, soft, 0.92);

    // Detailed glowing butterfly wings
    const wing = makeTex(128, 128, (x) => {
      x.fillStyle = radialGrad(x, 0, 64, 125, [
        [0, '#444'],
        [0.35, '#fff'],
        [0.75, '#ddd'],
        [1, '#777'],
      ]);
      x.beginPath();
      x.moveTo(0, 60);
      x.bezierCurveTo(30, -10, 130, -5, 122, 35);
      x.bezierCurveTo(115, 65, 60, 66, 8, 65);
      x.bezierCurveTo(80, 70, 105, 98, 78, 120);
      x.bezierCurveTo(50, 132, 12, 105, 0, 72);
      x.fill();
      x.strokeStyle = '#111';
      x.lineWidth = 4;
      x.stroke();
      x.lineWidth = 1.4;
      for (const [a, b] of [
        [105, 20],
        [108, 45],
        [75, 105],
        [45, 112],
      ]) {
        x.beginPath();
        x.moveTo(0, 65);
        x.lineTo(a, b);
        x.stroke();
      }
      x.fillStyle = '#fff';
      for (const [a, b] of [
        [110, 28],
        [100, 48],
        [80, 108],
        [62, 115],
      ]) {
        x.beginPath();
        x.arc(a, b, 3.2, 0, TAU);
        x.fill();
      }
    });

    const wg = new THREE.PlaneGeometry(1.5, 1.9);
    wg.translate(0.75, 0, 0);
    wg.rotateX(-Math.PI / 2);

    this.bf = [];
    // Cohesive pink, magenta, rose-gold & lavender butterfly palette matching the reference image
    const bfColors = [0xff5fa8, 0xff8fc0, 0xffc864, 0xd878ff, 0xff4d88, 0xffb38a];
    for (let i = 0; i < 42; i++) {
      const color = bfColors[i % bfColors.length];
      const o = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({
        map: wing,
        color,
        side: THREE.DoubleSide,
        alphaTest: 0.4,
      });
      const r = new THREE.Mesh(wg, m);
      const l = new THREE.Mesh(wg, m);
      l.scale.x = -1;
      const g = sprite(color, 4.0, 0.28);
      g.scale.set(4.0, 4.0, 1);
      o.add(r, l, g);
      o.scale.setScalar(0.65 + R() * 0.65);
      this.scene.add(o);
      this.bf.push({
        o,
        r,
        l,
        a: R() * TAU,
        v: (R() < 0.5 ? -1 : 1) * (0.14 + R() * 0.28),
        d: 5 + R() * 26,
        h: 2.5 + R() * 13,
        D: 16.5 + R() * 8.5,
      });
    }

    // Soft halo behind the portrait
    this.portraitHalo = sprite(0xff8fc8, 56, 0);
    this.portraitHalo.position.set(0, 36.5, -2.0);
    this.scene.add(this.portraitHalo);

    // Put photo well behind the 3D waving flower petals so zero raw photo pokes through
    const ft = this._bakePortraitBase(photo, crop, fx, fy);
    this.face = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 37.5),
      new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, opacity: 0 })
    );
    this.face.position.set(-centerShiftU * 30, 36.5, -1.25);
    this.scene.add(this.face);

    // Clean gentle background motion: removed cluttered rings & large dots behind face
    this.orbitRings = null;

    // Bright twinkling golden & rose sparkles drifting softly in the background
    const risePos = [];
    const riseCol = [];
    const risePhase = [];
    for (let i = 0; i < 160; i++) {
      risePos.push(R() * 110 - 55, R() * 80 - 10, -28 - R() * 45);
      const rc = i % 2 === 0 ? [1.0, 0.86, 0.56] : [1.0, 0.62, 0.85];
      riseCol.push(...rc);
      risePhase.push(R() * TAU);
    }
    const riseGeo = new THREE.BufferGeometry();
    riseGeo.setAttribute('position', new THREE.Float32BufferAttribute(risePos, 3));
    riseGeo.setAttribute('color', new THREE.Float32BufferAttribute(riseCol, 3));
    riseGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(risePhase, 1));
    this.risingLanterns = new THREE.Points(
      riseGeo,
      new THREE.ShaderMaterial({
        uniforms: { uB: this.uniforms.uB, uScale: this.uniforms.uScale, map: { value: soft } },
        vertexShader: `
          attribute float aPhase;
          varying vec3 vCol;
          varying float vTw;
          uniform float uB, uScale;
          void main() {
            vCol = color;
            vTw = 0.45 + 0.55 * sin(uB * 1.6 + aPhase);
            vec3 pos = position;
            pos.y = mod(pos.y + uB * 2.4, 85.0) - 5.0;
            pos.x += sin(uB * 0.65 + aPhase) * 1.8;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = min(1.3 * uScale / max(1.0, -mv.z), 24.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform sampler2D map;
          varying vec3 vCol;
          varying float vTw;
          void main() {
            vec4 t = texture2D(map, gl_PointCoord);
            gl_FragColor = vec4(vCol, t.a * vTw * 0.85);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
      })
    );
    this.risingLanterns.frustumCulled = false;
    this.scene.add(this.risingLanterns);

    // Aurora Sky Dome
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(420, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uB: this.uniforms.uB },
        vertexShader: SKYV,
        fragmentShader: SKYF,
      })
    );
    sky.renderOrder = -1;
    this.scene.add(sky);

    const glowSprite = (color, w, h) => {
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: soft,
          color,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      m.scale.set(w, h, 1);
      this.scene.add(m);
      return m;
    };

    this.meteors = [0, 1].map(() => {
      const m = glowSprite(0xbfe0ff, 22, 0.55);
      m.material.rotation = -0.46;
      return m;
    });

    // GPU-driven gentle falling petals (cleaner, refined density)
    const petalPos = [];
    const petalPhase = [];
    for (let i = 0; i < 320; i++) {
      petalPos.push(R() * 96 - 48, R() * 72, R() * 70 - 45);
      petalPhase.push(R() * TAU);
    }
    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute('position', new THREE.Float32BufferAttribute(petalPos, 3));
    petalGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(petalPhase, 1));
    this.petals = new THREE.Points(
      petalGeo,
      new THREE.ShaderMaterial({
        uniforms: {
          uB: this.uniforms.uB,
          uScale: this.uniforms.uScale,
          map: { value: soft },
        },
        vertexShader: `
          attribute float aPhase;
          uniform float uB;
          uniform float uScale;
          void main() {
            vec3 pos = position;
            pos.y = mod(pos.y - uB * 2.3, 72.0);
            pos.x += sin(uB * 0.85 + aPhase) * 1.5;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = min(0.95 * uScale / max(1.0, -mv.z), 42.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform sampler2D map;
          void main() {
            vec4 t = texture2D(map, gl_PointCoord);
            gl_FragColor = vec4(1.0, 0.56, 0.78, t.a * 0.8);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.petals.frustumCulled = false;
    this.scene.add(this.petals);

    // Lush drifting outer-border flower blossoms framing top, bottom, left & right margins
    // without touching or crowding the center portrait
    const framePos = [];
    const frameCol = [];
    const framePhase = [];
    const frameKind = [];
    const frameSize = [];
    const framePalette = [
      [0.98, 0.42, 0.68], // rose pink
      [0.72, 0.42, 0.96], // lavender
      [0.98, 0.72, 0.46], // warm gold peach
      [0.42, 0.68, 0.98], // soft periwinkle
      [0.92, 0.28, 0.56], // berry magenta
    ];
    for (let i = 0; i < 240; i++) {
      let fxPos;
      let fyPos;
      do {
        fxPos = (R() - 0.5) * 96;
        fyPos = 36.5 + (R() - 0.5) * 92;
      } while (Math.hypot(fxPos / 17.5, (fyPos - 36.5) / 21.5) < 1.0);
      framePos.push(fxPos, fyPos, -6 + R() * 14);
      frameCol.push(...framePalette[(R() * framePalette.length) | 0]);
      framePhase.push(R() * TAU);
      frameKind.push((R() * 4) | 0);
      frameSize.push(0.85 + R() * 1.15);
    }
    const frameGeo = new THREE.BufferGeometry();
    frameGeo.setAttribute('position', new THREE.Float32BufferAttribute(framePos, 3));
    frameGeo.setAttribute('color', new THREE.Float32BufferAttribute(frameCol, 3));
    frameGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(framePhase, 1));
    frameGeo.setAttribute('aK', new THREE.Float32BufferAttribute(frameKind, 1));
    frameGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(frameSize, 1));
    this.outerBlossoms = new THREE.Points(
      frameGeo,
      new THREE.ShaderMaterial({
        uniforms: {
          uB: this.uniforms.uB,
          uScale: this.uniforms.uScale,
          uOpacity: { value: 0 },
          map: this.uniforms.map,
        },
        vertexShader: `
          attribute float aPhase, aK, aSize;
          varying vec3 vCol;
          varying float vK;
          uniform float uB, uScale;
          void main() {
            vCol = color;
            vK = aK;
            vec3 pos = position;
            pos.y += sin(uB * 0.55 + aPhase) * 2.2;
            pos.x += cos(uB * 0.42 + aPhase) * 1.8;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = min(aSize * uScale / max(1.0, -mv.z), 48.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform sampler2D map;
          uniform float uOpacity;
          varying vec3 vCol;
          varying float vK;
          void main() {
            vec4 t = texture2D(map, vec2((gl_PointCoord.x + vK) / 4.0, 1.0 - gl_PointCoord.y));
            if (t.a < 0.35) discard;
            vec3 c = vCol * (0.42 + 0.72 * t.r);
            gl_FragColor = vec4(mix(c, vec3(1.0, 0.84, 0.42), t.g * 0.65), t.a * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
      })
    );
    this.outerBlossoms.frustumCulled = false;
    this.scene.add(this.outerBlossoms);

    // Organic wide sparkle field around portrait (no round donut ring!)
    const q = [];
    for (let i = 0; i < 420; i++) {
      let sx = (R() - 0.5) * 64;
      let sy = 36.5 + (R() - 0.5) * 58;
      // Gently scatter sparkles outside the inner face so they twinkle naturally all around
      const dist = Math.hypot(sx / 12, (sy - 36.5) / 15);
      if (dist < 1.0) {
        const ang = Math.atan2(sy - 36.5, sx);
        sx = Math.cos(ang) * (13 + R() * 18);
        sy = 36.5 + Math.sin(ang) * (16 + R() * 16);
      }
      q.push(sx, sy, -4 + R() * 7);
    }
    this.spark = this._cloud(q, 1.85, 0xfff0c8, soft, 0);

    this.nameLabel = name;
    this._updateSize();
  }

  play() {
    cancelAnimationFrame(this.rafId);
    this.t0 = performance.now();
    this.lastCaption = '';
    this.onCaptionChange?.('');
    this.rafId = requestAnimationFrame(this._frame);
  }

  pause() {
    cancelAnimationFrame(this.rafId);
  }

  _frame = (now) => {
    if (this.disposed || !this.scene) return;

    const s = Math.max(0, (now - this.t0) / 1000);
    const t = Math.max(0, s);
    const late = Math.max(0, t - 15.8);

    this.uniforms.uB.value = s;
    this.uniforms.uT.value = t;

    const a = this._cam(t, 1) + 0.045 * Math.sin(late * 0.4);
    const r = this._cam(t, 2);
    const h = this._cam(t, 3) + Math.sin(late * 0.55) * 1.2;

    this.camera.position.set(Math.sin(a) * r, h, Math.cos(a) * r);
    this.camera.lookAt(0, this._cam(t, 4), 0);
    this.camera.updateMatrixWorld();

    // Keep shooting meteors high in the upper sky so they never cut across the portrait face
    this.meteors.forEach((m, i) => {
      const u = ((s + i * 2.4) % 6.0) / 1.4;
      m.visible = u < 1;
      m.material.opacity = Math.sin(Math.min(u, 1) * Math.PI) * 0.72;
      m.position.copy(
        this.camera.localToWorld(
          new THREE.Vector3(-85 + u * 90 + i * 35, 92 - u * 28 - i * 8, -165)
        )
      );
    });

    const revealAlpha = sm((t - 13.8) / 2.6);
    // Soft seamless base depth underneath painterly flower petals for crisp eyes & smile
    this.face.material.opacity = revealAlpha * 0.28;
    this.portraitHalo.material.opacity = revealAlpha * (0.09 + 0.03 * Math.sin(s * 1.8));
    this.spark.material.opacity = revealAlpha * (0.76 + 0.24 * Math.sin(s * 4.5));
    if (this.outerBlossoms) {
      this.outerBlossoms.material.uniforms.uOpacity.value = revealAlpha * 0.72;
    }
    if (this.orbitRings) {
      this.orbitRings.material.opacity = revealAlpha * 0.32;
      this.orbitRings.rotation.y = s * 0.2;
      this.orbitRings.rotation.z = -0.22 + Math.sin(s * 0.4) * 0.06;
    }
    this.stems.material.opacity = this.ground.material.opacity =
      (1 - sm((t - 10.5) / 2.2)) * sm(s / 1.5);
    // Smoothly fade in, gently float & pulse the crisp 3D name inside the garden shape,
    // then fade it out gracefully as the flowers swirl up into the portrait
    if (this.namePlane) {
      const nameFade = sm((s - 0.6) / 1.4) * (1 - sm((t - 7.4) / 1.8));
      this.namePlane.material.opacity = nameFade;
      this.namePlane.position.y = 3.3 + Math.sin(s * 1.8) * 0.35;
      const pulse = 1 + Math.sin(s * 2.2) * 0.035;
      this.namePlane.scale.set(pulse, pulse, 1);
    }
    this.flies.rotation.y = t * 0.06;
    this.flies.position.y = Math.sin(t * 0.9) * 1.2;

    const targetFaceQuat = new THREE.Quaternion();
    const euler = new THREE.Euler();

    for (const b of this.bf) {
      // Lift butterflies in a vortex starting around 7.5s, then frame the portrait
      const lift = sm((t - 7.5 - b.a / 9) / 3.0);
      const frameBlend = sm((t - 11.5 - b.a / 8) / 3.0);
      const at = (time) => {
        const q = b.a + time * b.v;
        const meadowPos = new THREE.Vector3(
          Math.cos(q) * b.d,
          b.h + Math.sin(time * 1.3 + b.a) * 1.4,
          Math.sin(q) * b.d
        );
        const vortexPos = new THREE.Vector3(
          Math.cos(q * 1.2) * (8 + b.d * 0.45),
          14 + lift * 22 + Math.sin(q * 2) * 3,
          Math.sin(q * 1.2) * (8 + b.d * 0.45) - 6
        );
        const portraitPos = new THREE.Vector3(
          Math.cos(q) * b.D,
          36.5 + Math.sin(q) * b.D * 1.25,
          2.2 + Math.sin(q * 2) * 3.2
        );
        return meadowPos.lerp(vortexPos, lift).lerp(portraitPos, frameBlend);
      };

      b.o.position.copy(at(t));
      b.o.lookAt(at(t + 0.1));
      if (frameBlend > 0.01) {
        euler.set(Math.PI / 2, 0, Math.sin(b.a + t) * 0.5);
        targetFaceQuat.setFromEuler(euler);
        b.o.quaternion.slerp(targetFaceQuat, frameBlend);
      }
      const f = 0.25 + Math.sin(t * 14 + b.a * 3) * 0.95;
      b.r.rotation.z = f;
      b.l.rotation.z = -f;
    }

    const cap =
      t > 0.6 && t < 8.8
        ? 'POV: you said you wanted flowers.\nI turned a whole garden into you 🦋'
        : t > 14.8
        ? this.msg
        : '';
    if (cap !== this.lastCaption) {
      this.lastCaption = cap;
      this.onCaptionChange?.(cap);
    }

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this._frame);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
