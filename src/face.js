// Live face parts for the real teddy: glossy bead eyes (blink, happy ^^ squint, wide, brows)
// and a drawn mouth layer that changes expression. Both ride on the head bone, so touching
// the fur never smears them.
import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';

const INK = '#2a1a17';
const MOUTH_IN = '#6e1f2d';
const TONGUE = '#ff8aa5';

export class Face {
  constructor(model, info, { low = false } = {}) {
    const head = model.bones.head;
    model.root.updateMatrixWorld(true);
    // ---- eyes ----
    const eyeMat = new THREE.MeshPhongMaterial({ color: 0x0d0a0b, specular: 0xffffff, shininess: 70 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const inkMat = new THREE.MeshLambertMaterial({ color: 0x24161a });
    const beadG = new THREE.SphereGeometry(1, low ? 14 : 22, low ? 10 : 16);
    const glintG = new THREE.SphereGeometry(1, 8, 6);
    const arcG = new THREE.TorusGeometry(1, 0.16, 6, 20, Math.PI);
    const browG = new THREE.CapsuleGeometry(0.11, 1.2, 3, 6);
    this.eyes = [];
    for (const e of info.eyes || []) {
      const r = e.r || 0.066, side = Math.sign(e.c[0]) || 1;
      const g = new THREE.Group();
      g.position.set(...e.c);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...e.n).normalize());
      const bead = new THREE.Mesh(beadG, eyeMat);
      bead.scale.set(r, r * 1.05, r * 0.55);
      bead.position.z = r * 0.05;
      const glint = new THREE.Mesh(glintG, glintMat);
      glint.scale.setScalar(r * 0.2);
      glint.position.set(r * 0.34, r * 0.4, r * 0.5);
      const arc = new THREE.Mesh(arcG, inkMat);
      arc.scale.setScalar(r * 0.8);
      arc.position.set(0, -r * 0.3, r * 0.32);
      arc.visible = false;
      const brow = new THREE.Mesh(browG, inkMat);
      brow.scale.setScalar(r);
      brow.position.set(0, r * 1.6, r * 0.3);
      brow.rotation.z = Math.PI / 2;
      brow.visible = false;
      g.add(bead, glint, arc, brow);
      model.root.add(g);
      g.updateMatrixWorld(true);
      head.attach(g);
      this.eyes.push({ g, bead, glint, arc, brow, r, side });
    }
    // ---- mouth: a decal hugging the muzzle, drawn on a small canvas ----
    this.cv = document.createElement('canvas');
    this.cv.width = 512; this.cv.height = 300;
    this.ctx = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = low ? 1 : 4;
    const m = info.mouth || { c: [0, 0.99, 0.52], tilt: 0.36, size: [0.36, 0.21, 0.3] };
    const dg = new DecalGeometry(model.mesh, new THREE.Vector3(...m.c), new THREE.Euler(m.tilt || 0, 0, 0), new THREE.Vector3(...m.size));
    this.mouth = new THREE.Mesh(dg, new THREE.MeshLambertMaterial({
      map: this.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    this.mouth.renderOrder = 2;
    model.root.add(this.mouth);
    this.mouth.updateMatrixWorld(true);
    head.attach(this.mouth);
    this.expr = '';
    this.setMouth('smile');
    // state
    this.squint = 0; this.wide = 0; this.blinkAt = performance.now() + 2500; this.blinkEnd = 0;
  }

  setMouth(kind) {
    if (kind === this.expr) return;
    this.expr = kind;
    const g = this.ctx, X = 256, top = 34;
    g.clearRect(0, 0, 512, 300);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 10;
    const line = (y1) => { g.beginPath(); g.moveTo(X, top); g.lineTo(X, y1); g.stroke(); };
    const curve = (x0, y0, cx, cy, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); };
    const open = (path, tongue) => {
      g.save(); path(); g.fillStyle = MOUTH_IN; g.fill(); g.clip();
      if (tongue) { g.fillStyle = TONGUE; g.beginPath(); g.ellipse(tongue[0], tongue[1], tongue[2], tongue[3], 0, 0, Math.PI * 2); g.fill(); }
      g.restore(); path(); g.lineWidth = 9; g.stroke();
    };
    switch (kind) {
      case 'happy': line(206); g.lineWidth = 11; curve(52, 140, X, 330, 460, 140); break;
      case 'cat': line(168); curve(116, 148, 186, 238, X, 170); curve(X, 170, 326, 238, 396, 148); break; // ω, purring
      case 'laugh':
        line(112);
        open(() => { g.beginPath(); g.moveTo(108, 122); g.quadraticCurveTo(X, 140, 404, 122); g.quadraticCurveTo(X, 372, 108, 122); g.closePath(); }, [X, 232, 74, 42]);
        break;
      case 'o': line(142); open(() => { g.beginPath(); g.ellipse(X, 196, 30, 36, 0, 0, Math.PI * 2); }); break;
      case 'talk1': case 'talk2': case 'talk3': { // saying his voice note
        const o = { talk1: 16, talk2: 32, talk3: 50 }[kind];
        line(130); open(() => { g.beginPath(); g.ellipse(X, 150 + o, 62 - o * 0.35, o, 0, 0, Math.PI * 2); }, [X, 166 + o * 1.5, 40, o * 0.6]);
        break;
      }
      case 'sleep': line(164); open(() => { g.beginPath(); g.ellipse(X, 190, 19, 21, 0, 0, Math.PI * 2); }); break;
      case 'yawn': line(112); open(() => { g.beginPath(); g.ellipse(X, 200, 58, 76, 0, 0, Math.PI * 2); }, [X, 254, 42, 30]); break;
      case 'pout': line(160); curve(204, 214, X, 182, 308, 214); break;
      case 'frown': line(172); curve(108, 252, X, 136, 404, 252); break;
      case 'hmph': line(170); g.beginPath(); g.moveTo(150, 216); g.bezierCurveTo(200, 190, 228, 242, X, 212); g.bezierCurveTo(284, 186, 312, 240, 362, 216); g.stroke(); break;
      default: line(226); curve(64, 162, X, 300, 448, 162); // the toy's own smile
    }
    this.tex.needsUpdate = true;
  }

  // s: { squint 0..1, wide 0..1, brows: ''|'sad'|'mad', droop, sleep }
  update(t, dt, s) {
    const k = 1 - Math.exp(-14 * dt);
    this.squint += ((s.squint || 0) - this.squint) * k;
    this.wide += ((s.wide || 0) - this.wide) * k;
    if (t > this.blinkAt) { this.blinkEnd = t + 120; this.blinkAt = t + 2200 + Math.random() * 3800; }
    const blink = t < this.blinkEnd ? 0.08 : 1;
    const happy = this.squint > 0.5;
    for (const e of this.eyes) {
      const w = 1 + this.wide * 0.28, droop = s.droop ? 0.78 : 1;
      e.bead.visible = !happy;
      e.glint.visible = !happy && blink > 0.5;
      e.bead.scale.set(e.r * w, e.r * 1.05 * w * blink * droop, e.r * 0.55);
      e.arc.visible = happy;
      if (happy) {
        e.arc.scale.setScalar(e.r * 0.8 * Math.min(1, (this.squint - 0.5) * 4 + 0.6));
        // ^^ when happy, ‿‿ when asleep
        e.arc.rotation.z = s.sleep ? Math.PI : 0;
        e.arc.position.y = e.r * (s.sleep ? 0.25 : -0.3);
      }
      e.brow.visible = !!s.brows;
      if (s.brows) e.brow.rotation.z = Math.PI / 2 + (s.brows === 'sad' ? -0.38 : 0.42) * e.side;
    }
  }
}
