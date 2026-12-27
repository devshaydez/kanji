"use client";
import { useEffect, useRef, useState } from "react";
import { logo } from "@/frontend/data";
import { clampPercent, trailPoint } from "@/frontend/trail";

/**
 * Real articulated 3D Lofi, built in code with Three.js geometry
 * (no external model service) and rendered only over the supplied
 * 2D mountain image. Hips, knees, ankles, shoulders, elbows and
 * neck are separate joints: he steps with alternating legs, knee
 * bend and foot lift, and the walk phase is driven by distance
 * travelled along the trail so translation matches stride length
 * and his feet plant instead of gliding. Each foot plant leaves a
 * footprint behind him; there is no trail line. At a checkpoint he
 * eases to a stop, settles into idle breathing, opens his book and
 * reads, turning a page now and then. He scales smaller as he
 * climbs and turns to face his direction of travel. Breeze: snow,
 * drifting clouds, flickering checkpoint lanterns, a waving summit
 * flag and a fluttering scarf tail. Reduced motion renders one
 * static pose. No WebGL falls back to the original supplied logo.
 */

// One full walk cycle (two foot plants) per 8 percent of trail.
const CYCLE_PERCENT = 8;
const PLANT_PERCENT = CYCLE_PERCENT / 2;

export default function Yeti3D({
  percent,
  walking,
  resting,
  checkpoints,
  label,
}: {
  percent: number;
  walking: boolean;
  resting: boolean;
  checkpoints: number[];
  label: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ percent, walking, resting, checkpoints });
  stateRef.current = { percent, walking, resting, checkpoints };
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      let THREE: typeof import("three");
      try {
        THREE = await import("three");
      } catch {
        if (!disposed) setFailed(true);
        return;
      }
      if (disposed) return;

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      } catch {
        if (!disposed) setFailed(true);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.domElement.className = "yeti-3d-canvas";
      renderer.domElement.setAttribute("role", "img");
      renderer.domElement.setAttribute("aria-label", label);
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      // Percent coordinates over the mountain art (576x720, ratio 1.25).
      const camera = new THREE.OrthographicCamera(-50, 50, 62.5, -62.5, 0.1, 200);
      camera.position.set(0, 0, 80);
      const toWorld = (px: number, py: number): [number, number] => [px - 50, (50 - py) * 1.25];

      scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2350, 1.15));
      const sun = new THREE.DirectionalLight(0xffe3b3, 2.2);
      sun.position.set(-18, 30, 40);
      scene.add(sun);
      const rim = new THREE.DirectionalLight(0x9db8ff, 0.9);
      rim.position.set(25, 10, -20);
      scene.add(rim);

      const mat = (color: number, rough = 0.9) =>
        new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
      const FUR = mat(0xd8d0ff);
      const FUR_SHADE = mat(0xae9df0);
      const BELLY = mat(0xf6f2ff);
      const BLUE = mat(0x3f7fe0, 0.65);
      const BLUE_DARK = mat(0x2c5cb8, 0.65);
      const SCARF = mat(0x7c3aed, 0.95);
      const SCARF_DARK = mat(0x5b21b6, 0.95);
      const DARK = mat(0x14102e, 0.4);
      const WHITE = mat(0xffffff, 0.35);
      const COVER = mat(0x8a4b2a, 0.8);
      const PAGE = new THREE.MeshStandardMaterial({
        color: 0xfff3d6, roughness: 0.7, emissive: 0xffca7a, emissiveIntensity: 0.35,
        side: THREE.DoubleSide,
      });

      const ball = (m: import("three").Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0) => {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), m);
        mesh.scale.set(sx, sy, sz);
        mesh.position.set(x, y, z);
        return mesh;
      };
      const capsule = (m: import("three").Material, r: number, len: number, x = 0, y = 0, z = 0) => {
        const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m);
        mesh.position.set(x, y, z);
        return mesh;
      };
      const cone = (m: import("three").Material, r: number, h: number, x = 0, y = 0, z = 0) => {
        const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), m);
        mesh.position.set(x, y, z);
        return mesh;
      };

      /* ---------------- the yeti, joint by joint ---------------- */
      const yeti = new THREE.Group();
      const hips = new THREE.Group();
      hips.position.y = 2.35;
      yeti.add(hips);

      // Pear body and belly.
      const torso = new THREE.Group();
      torso.position.y = 0.15;
      hips.add(torso);
      torso.add(ball(FUR, 1.85, 2.05, 1.55, 0, 1.35, 0));
      torso.add(ball(BELLY, 1.25, 1.55, 0.75, 0, 1.05, 1.0));
      torso.add(ball(FUR_SHADE, 1.7, 1.1, 1.35, 0, 0.25, -0.25));
      // Fur tufts around the body silhouette.
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const tuft = cone(i % 2 ? FUR : FUR_SHADE, 0.34, 0.95,
          Math.sin(a) * 1.78, 1.35 + Math.cos(a) * 1.95, Math.cos(a) * 0.55 - 0.2);
        tuft.rotation.z = -Math.sin(a) * 1.25;
        tuft.rotation.x = Math.cos(a) * 0.5;
        torso.add(tuft);
      }

      // Legs: hip joint, thigh, knee joint, shin, ankle, foot, toes.
      const makeLeg = (side: 1 | -1) => {
        const hip = new THREE.Group();
        hip.position.set(0.82 * side, 0.1, 0);
        hips.add(hip);
        hip.add(capsule(FUR, 0.7, 0.8, 0, -0.62, 0));
        const knee = new THREE.Group();
        knee.position.y = -1.25;
        hip.add(knee);
        knee.add(ball(FUR_SHADE, 0.52, 0.5, 0.52, 0, 0, 0.05));
        knee.add(capsule(FUR, 0.5, 0.6, 0, -0.5, 0));
        const ankle = new THREE.Group();
        ankle.position.y = -1.05;
        knee.add(ankle);
        const foot = ball(BLUE, 0.66, 0.38, 1.1, 0, -0.12, 0.45);
        ankle.add(foot);
        for (let t = -1; t <= 1; t++) ankle.add(ball(BLUE_DARK, 0.2, 0.18, 0.24, t * 0.34, -0.2, 1.18));
        return { hip, knee, ankle };
      };
      const legL = makeLeg(1);
      const legR = makeLeg(-1);

      // Head on a neck joint.
      const neck = new THREE.Group();
      neck.position.y = 3.35;
      torso.add(neck);
      const head = new THREE.Group();
      head.position.y = 0.95;
      head.scale.setScalar(1.14);
      neck.add(head);
      head.add(ball(FUR, 1.62, 1.5, 1.42));
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        if (Math.cos(a) < -0.55) continue; // keep the face clear
        const tuft = cone(i % 2 ? FUR : FUR_SHADE, 0.3, 0.85,
          Math.sin(a) * 1.55, Math.cos(a) * 1.42, -0.15);
        tuft.rotation.z = -Math.sin(a) * 1.3;
        head.add(tuft);
      }
      // Blue face mask, muzzle, nose, smile.
      head.add(ball(BLUE, 1.18, 0.98, 0.72, 0, -0.08, 1.02));
      head.add(ball(BLUE, 0.72, 0.5, 0.55, 0, -0.52, 1.42));
      head.add(ball(BLUE_DARK, 0.3, 0.2, 0.22, 0, -0.34, 1.88));
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 20, Math.PI * 0.8), DARK);
      smile.position.set(0, -0.62, 1.86);
      smile.rotation.z = Math.PI * 1.1;
      head.add(smile);
      // Eyes with highlights and lavender lids for blinking.
      const eyes: import("three").Mesh[] = [];
      const lids: import("three").Mesh[] = [];
      for (const side of [1, -1]) {
        const eye = ball(DARK, 0.3, 0.38, 0.2, 0.52 * side, 0.28, 1.52);
        head.add(eye);
        eyes.push(eye);
        head.add(ball(WHITE, 0.1, 0.13, 0.06, 0.44 * side, 0.44, 1.7));
        const lid = ball(FUR, 0.36, 0.3, 0.24, 0.52 * side, 0.62, 1.5);
        head.add(lid);
        lids.push(lid);
        const brow = capsule(FUR_SHADE, 0.13, 0.4, 0.55 * side, 0.78, 1.42);
        brow.rotation.z = Math.PI / 2 - 0.25 * side;
        head.add(brow);
        // Ears and horns.
        head.add(ball(BLUE, 0.42, 0.5, 0.3, 1.58 * side, 0.35, 0));
        head.add(ball(BLUE_DARK, 0.24, 0.3, 0.16, 1.72 * side, 0.35, 0.14));
        const horn = cone(BLUE, 0.3, 0.95, 0.82 * side, 1.55, -0.1);
        horn.rotation.z = -0.38 * side;
        head.add(horn);
        const hornTip = cone(BLUE_DARK, 0.17, 0.6, 1.02 * side, 1.98, -0.1);
        hornTip.rotation.z = -0.62 * side;
        head.add(hornTip);
        head.add(ball(FUR_SHADE, 0.42, 0.34, 0.3, 1.05 * side, -0.72, 0.95)); // cheek fluff
      }

      // Scarf: wrap plus a fluttering segmented tail.
      const scarf = new THREE.Group();
      scarf.position.y = 3.28;
      torso.add(scarf);
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.5, 12, 28), SCARF);
      wrap.rotation.x = Math.PI / 2 - 0.18;
      scarf.add(wrap);
      const wrap2 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.34, 12, 28), SCARF_DARK);
      wrap2.rotation.x = Math.PI / 2 - 0.05;
      wrap2.position.y = -0.42;
      scarf.add(wrap2);
      const scarfTail: import("three").Group[] = [];
      let tailParent: import("three").Group = scarf;
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Group();
        seg.position.set(i === 0 ? -1.05 : -0.78, i === 0 ? -0.25 : -0.12, -0.35);
        const cloth = capsule(i % 2 ? SCARF_DARK : SCARF, 0.42 - i * 0.04, 0.78, -0.5, -0.12, 0);
        cloth.rotation.z = Math.PI / 2 - 0.35;
        seg.add(cloth);
        tailParent.add(seg);
        scarfTail.push(seg);
        tailParent = seg;
      }

      // Arms: shoulder, upper arm, elbow, forearm, hand with fingers.
      const makeArm = (side: 1 | -1) => {
        const shoulder = new THREE.Group();
        shoulder.position.set(1.62 * side, 2.75, 0.25);
        torso.add(shoulder);
        shoulder.add(ball(FUR, 0.62, 0.66, 0.62));
        shoulder.add(capsule(FUR, 0.5, 0.8, 0.22 * side, -0.62, 0.18));
        const elbow = new THREE.Group();
        elbow.position.set(0.42 * side, -1.25, 0.38);
        shoulder.add(elbow);
        elbow.add(capsule(FUR_SHADE, 0.44, 0.65, -0.3 * side, -0.28, 0.42));
        const hand = new THREE.Group();
        hand.position.set(-0.62 * side, -0.55, 0.85);
        elbow.add(hand);
        hand.add(ball(BLUE, 0.46, 0.42, 0.46));
        for (let f = 0; f < 3; f++) hand.add(ball(BLUE_DARK, 0.16, 0.2, 0.3, (f - 1) * 0.27, -0.18, 0.38));
        return { shoulder, elbow, hand };
      };
      const armL = makeArm(1);
      const armR = makeArm(-1);

      // Book held in both hands; covers hinge open for reading.
      const book = new THREE.Group();
      book.position.set(0, 1.62, 1.78);
      torso.add(book);
      const makeCover = (side: 1 | -1) => {
        const hinge = new THREE.Group();
        const cover = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.5, 0.14), COVER);
        cover.position.x = 0.59 * side;
        hinge.add(cover);
        const pages = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.36, 0.1), PAGE);
        pages.position.set(0.56 * side, 0, 0.11);
        hinge.add(pages);
        book.add(hinge);
        return hinge;
      };
      const coverL = makeCover(1);
      const coverR = makeCover(-1);
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.52, 0.22), COVER);
      book.add(spine);
      const turningPage = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.34, 8, 1), PAGE);
      turningPage.position.x = 0.52;
      const pagePivot = new THREE.Group();
      pagePivot.position.z = 0.2;
      pagePivot.add(turningPage);
      book.add(pagePivot);
      const bookGlow = new THREE.PointLight(0xffc98a, 5, 9);
      bookGlow.position.set(0, 0.4, 1.2);
      book.add(bookGlow);

      // Soft shadow blob under his feet.
      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(1, 28),
        new THREE.MeshBasicMaterial({ color: 0x05031a, transparent: true, opacity: 0.42, depthWrite: false }),
      );
      shadow.scale.set(3.6, 1.05, 1);
      scene.add(shadow);
      scene.add(yeti);

      /* ------------- footprints, not a line ------------- */
      const printCanvas = document.createElement("canvas");
      printCanvas.width = 64;
      printCanvas.height = 96;
      const ctx = printCanvas.getContext("2d")!;
      ctx.fillStyle = "#fff3cf";
      ctx.beginPath();
      ctx.ellipse(32, 62, 17, 27, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(32, 90, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const [tx, ty, tr] of [[12, 26, 8], [27, 18, 9], [43, 18, 9], [55, 27, 7]] as const) {
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.fill();
      }
      const printTexture = new THREE.CanvasTexture(printCanvas);
      const MAX_PRINTS = 28;
      const prints = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(1.7, 2.55),
        new THREE.MeshBasicMaterial({ map: printTexture, transparent: true, opacity: 0.78, depthWrite: false }),
        MAX_PRINTS,
      );
      prints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(prints);

      /* ------- checkpoint lanterns and summit flag ------- */
      const lanterns = new THREE.Group();
      scene.add(lanterns);
      let lanternMeshes: { glow: import("three").Mesh; light: import("three").PointLight; seed: number }[] = [];
      let flag: import("three").Mesh | null = null;
      let flagBase: Float32Array | null = null;
      const buildMarkers = (percents: number[]) => {
        lanterns.clear();
        lanternMeshes = [];
        percents.forEach((p, i) => {
          const [px, py] = trailPoint(p);
          const [wx, wy] = toWorld(px, py);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.4, 8), mat(0x3a2c1c, 0.9));
          pole.position.set(wx + 2.6, wy + 1.7, -2);
          lanterns.add(pole);
          const glowMat = new THREE.MeshStandardMaterial({
            color: 0xffd9a0, emissive: 0xffb45e, emissiveIntensity: 2.4, roughness: 0.4,
          });
          const glow = ball(glowMat, 0.48, 0.6, 0.48, wx + 2.6, wy + 3.7, -2);
          lanterns.add(glow);
          const cap = cone(mat(0x241a3e, 0.8), 0.95, 0.7, wx + 2.6, wy + 4.55, -2);
          lanterns.add(cap);
          const light = new THREE.PointLight(0xffc98a, 14, 13);
          light.position.copy(glow.position);
          lanterns.add(light);
          lanternMeshes.push({ glow, light, seed: i * 1.7 });
        });
        // Summit flag, waving in the breeze.
        const [sx, sy] = trailPoint(100);
        const [wx, wy] = toWorld(sx, sy);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.4, 8), mat(0x3a2c1c, 0.9));
        pole.position.set(wx - 2.8, wy + 3.2, -2);
        lanterns.add(pole);
        const flagGeo = new THREE.PlaneGeometry(3.1, 1.7, 10, 4);
        flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({
          color: 0xffc98a, emissive: 0xcc7a1e, emissiveIntensity: 0.35,
          side: THREE.DoubleSide, roughness: 0.85,
        }));
        flag.position.set(wx - 2.8 + 1.58, wy + 5.55, -2);
        flagBase = new Float32Array(flagGeo.attributes.position.array);
        lanterns.add(flag);
      };
      buildMarkers(stateRef.current.checkpoints);
      let markerKey = stateRef.current.checkpoints.join(",");

      /* ---------------- breeze: clouds and snow ---------------- */
      const clouds: import("three").Group[] = [];
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xf3d9ff, transparent: true, opacity: 0.2, roughness: 1, depthWrite: false,
      });
      for (let i = 0; i < 4; i++) {
        const cloud = new THREE.Group();
        for (let j = 0; j < 5; j++) {
          cloud.add(ball(cloudMat, 4.6 - Math.abs(j - 2) * 0.8, 1.5, 1.6, (j - 2) * 3.4, Math.sin(j * 1.7) * 0.7, 0));
        }
        cloud.position.set(-70 + i * 38, 44 - i * 13, -14);
        scene.add(cloud);
        clouds.push(cloud);
      }
      const SNOW = reduced ? 0 : 190;
      const snowGeo = new THREE.BufferGeometry();
      const snowPos = new Float32Array(Math.max(1, SNOW) * 3);
      for (let i = 0; i < SNOW; i++) {
        snowPos[i * 3] = -55 + Math.random() * 110;
        snowPos[i * 3 + 1] = -62 + Math.random() * 125;
        snowPos[i * 3 + 2] = -6 + Math.random() * 14;
      }
      snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
      const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
        color: 0xffffff, size: 0.55, transparent: true, opacity: 0.75, depthWrite: false,
      }));
      scene.add(snow);

      /* ---------------- animation ---------------- */
      const resize = () => {
        const w = host.clientWidth || 1;
        const h = host.clientHeight || 1;
        renderer.setSize(w, h, false);
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      let visible = true;
      const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
      io.observe(host);

      let raf = 0;
      let last = performance.now();
      let walkBlend = 0;
      let readBlend = 0;
      let yaw = -0.7;
      const dummy = new THREE.Object3D();
      const printColor = new THREE.Color();

      const poseLeg = (
        leg: { hip: import("three").Group; knee: import("three").Group; ankle: import("three").Group },
        phase: number,
        blend: number,
      ) => {
        // Swing: thigh swings, knee bends and the foot lifts while
        // the leg travels forward, then plants and pushes back.
        const swing = Math.sin(phase);
        const lift = Math.max(0, Math.sin(phase + Math.PI / 2));
        leg.hip.rotation.x = swing * 0.95 * blend;
        leg.knee.rotation.x = -lift * 1.25 * blend - 0.06;
        leg.ankle.rotation.x = (-swing * 0.5 + lift * 0.55) * blend;
      };

      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!visible || document.hidden) { last = now; return; }
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const t = now / 1000;
        const s = stateRef.current;
        const percent = clampPercent(s.percent);

        const key = s.checkpoints.join(",");
        if (key !== markerKey) { markerKey = key; buildMarkers(s.checkpoints); }

        walkBlend += ((s.walking && !reduced ? 1 : 0) - walkBlend) * Math.min(1, dt * 5);
        readBlend += ((s.walking ? 0 : 1) - readBlend) * Math.min(1, dt * 2.2);
        const phase = (percent / CYCLE_PERCENT) * Math.PI * 2;

        // Position on the path, smaller as he climbs.
        const [px, py] = trailPoint(percent);
        const [wx, wy] = toWorld(px, py);
        const scale = 3.05 - (percent / 100) * 1.05;
        const bob = Math.abs(Math.cos(phase)) * 0.34 * walkBlend;
        yeti.position.set(wx, wy + bob * scale * 0.4, 0);
        yeti.scale.setScalar(scale);
        shadow.position.set(wx, wy + 0.15, -1.5);
        shadow.scale.set(3.7 * scale * (1 - bob * 0.12), 1.05 * scale, 1);

        // Face the direction of travel, three-quarter to camera.
        const [ax, ay] = trailPoint(Math.max(0, percent - 1.2));
        const [bx, by] = trailPoint(Math.min(100, percent + 1.2));
        const dirSign = bx - ax >= 0 ? 1 : -1;
        const targetYaw = dirSign * (0.88 + Math.min(0.38, Math.abs(bx - ax) * 0.09));
        yaw += (targetYaw - yaw) * Math.min(1, dt * 4);
        yeti.rotation.y = yaw;
        yeti.rotation.z = Math.sin(phase) * 0.055 * walkBlend;
        hips.rotation.y = Math.sin(phase) * 0.14 * walkBlend;
        hips.position.y = 2.35 + bob;

        poseLeg(legL, phase, walkBlend);
        poseLeg(legR, phase + Math.PI, walkBlend);

        // Breathing idle, head down into the book when reading.
        const breath = Math.sin(t * 1.7) * 0.035 * (1 - walkBlend);
        torso.scale.set(1 + breath, 1 + breath * 0.6, 1 + breath);
        neck.rotation.x = 0.42 * readBlend + Math.sin(phase * 2) * 0.05 * walkBlend;
        neck.rotation.y = Math.sin(t * 0.45) * 0.16 * readBlend;
        head.rotation.z = Math.sin(phase) * 0.05 * walkBlend;

        // Blink.
        const blinkCycle = t % 3.7;
        const blink = blinkCycle > 3.52 ? Math.sin(((blinkCycle - 3.52) / 0.18) * Math.PI) : 0;
        eyes.forEach((eye) => eye.scale.set(0.3, 0.38 * (1 - blink * 0.85), 0.2));
        lids.forEach((lid) => { lid.position.y = 0.62 - blink * 0.34; });

        // Arms hold the book, swaying against the stride; at a
        // checkpoint they lift it open to read.
        const sway = Math.sin(phase) * 0.16 * walkBlend;
        armL.shoulder.rotation.x = -0.5 - sway - readBlend * 0.22;
        armR.shoulder.rotation.x = -0.5 + sway - readBlend * 0.22;
        armL.shoulder.rotation.z = 0.34 + readBlend * 0.18;
        armR.shoulder.rotation.z = -0.34 - readBlend * 0.18;
        armL.elbow.rotation.x = -0.55 - readBlend * 0.3;
        armR.elbow.rotation.x = -0.55 - readBlend * 0.3;
        book.position.y = 1.62 + readBlend * 0.5 + Math.abs(Math.cos(phase)) * 0.09 * walkBlend;
        book.rotation.x = -0.28 - readBlend * 0.38;
        book.rotation.z = Math.sin(phase) * 0.06 * walkBlend;
        const open = 0.18 + readBlend * 0.62;
        coverL.rotation.y = -open;
        coverR.rotation.y = open;
        bookGlow.intensity = 3.5 + readBlend * 4 + Math.sin(t * 2.3) * 0.7;
        // A page turns every few seconds while reading.
        const pageCycle = (t % 4.6) / 4.6;
        const turning = readBlend > 0.7 && pageCycle > 0.82
          ? (pageCycle - 0.82) / 0.18 : 0;
        pagePivot.rotation.y = -turning * Math.PI * 0.92;
        pagePivot.visible = turning > 0;

        // Scarf tail flutters in the breeze, harder while walking.
        scarfTail.forEach((seg, i) => {
          seg.rotation.z = 0.32 + Math.sin(t * 3.1 - i * 0.95) * (0.16 + walkBlend * 0.14);
          seg.rotation.y = Math.sin(t * 2.2 - i * 0.8) * 0.22;
        });

        // Footprints at each plant behind him, fading with age.
        let count = 0;
        for (let p = PLANT_PERCENT; p < percent - 0.4 && count < MAX_PRINTS; p += PLANT_PERCENT) {
          const [fx, fy] = trailPoint(p);
          const [gx, gy] = trailPoint(Math.min(100, p + 1.2));
          const [hx, hy] = trailPoint(Math.max(0, p - 1.2));
          const [worldX, worldY] = toWorld(fx, fy);
          const dirX = gx - hx;
          const dirY = -(gy - hy) * 1.25;
          const len = Math.hypot(dirX, dirY) || 1;
          const side = (Math.round(p / PLANT_PERCENT) % 2 === 0 ? 1 : -1) * 0.95;
          dummy.position.set(
            worldX + (-dirY / len) * side,
            worldY + (dirX / len) * side + 0.1,
            -1.2,
          );
          dummy.rotation.set(0, 0, Math.atan2(dirY, dirX) - Math.PI / 2);
          const printScale = 1.12 - (p / 100) * 0.38;
          dummy.scale.setScalar(printScale);
          dummy.updateMatrix();
          prints.setMatrixAt(count, dummy.matrix);
          const age = Math.min(1, (percent - p) / 55);
          printColor.setScalar(1 - age * 0.72);
          prints.setColorAt(count, printColor);
          count++;
        }
        prints.count = count;
        prints.instanceMatrix.needsUpdate = true;
        if (prints.instanceColor) prints.instanceColor.needsUpdate = true;

        // Lantern flicker, flag wave, drifting clouds and snow.
        lanternMeshes.forEach(({ glow, light, seed }) => {
          const flicker = 0.82 + Math.sin(t * 9 + seed) * 0.1 + Math.sin(t * 23 + seed * 2) * 0.08;
          light.intensity = 14 * flicker;
          const g = 0.48 * (0.94 + flicker * 0.09);
          glow.scale.set(g, g * 1.26, g);
        });
        if (flag && flagBase) {
          const pos = flag.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const x = flagBase[i * 3];
            const wave = Math.sin(t * 6 - (x + 1.55) * 2.1) * 0.22 * ((x + 1.55) / 3.1);
            pos.setZ(i, wave);
            pos.setY(i, flagBase[i * 3 + 1] + Math.sin(t * 4.4 - (x + 1.55) * 1.6) * 0.09 * ((x + 1.55) / 3.1));
          }
          pos.needsUpdate = true;
        }
        if (!reduced) {
          clouds.forEach((cloud, i) => {
            cloud.position.x += dt * (1.1 + i * 0.35);
            if (cloud.position.x > 78) cloud.position.x = -78;
          });
          const pos = snow.geometry.attributes.position;
          for (let i = 0; i < SNOW; i++) {
            let y = pos.getY(i) - dt * (4.5 + (i % 5));
            let x = pos.getX(i) + dt * (2.6 + Math.sin(t + i) * 1.4);
            if (y < -63) y = 63;
            if (x > 56) x = -56;
            pos.setXY(i, x, y);
          }
          pos.needsUpdate = true;
        }

        renderer.render(scene, camera);
        if (reduced) cancelAnimationFrame(raf);
      };
      raf = requestAnimationFrame(frame);

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        scene.traverse((obj) => {
          const mesh = obj as import("three").Mesh;
          mesh.geometry?.dispose?.();
          const material = mesh.material as import("three").Material | import("three").Material[] | undefined;
          if (Array.isArray(material)) material.forEach((m) => m.dispose());
          else material?.dispose?.();
        });
        printTexture.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    // No WebGL: the original supplied logo stands at his place.
    const [x, y] = trailPoint(clampPercent(percent));
    return (
      <img
        className="yeti-3d-fallback"
        src={logo}
        alt={label}
        style={{ left: `${x}%`, top: `${y}%` }}
        draggable={false}
      />
    );
  }
  return <div ref={hostRef} className="yeti-3d" aria-hidden="false" />;
}
