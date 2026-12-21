"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import type * as THREE from "three";

// What the pack opening asks of the 3D pack.
export type PackApi = { tear: (tl: gsap.core.Timeline) => void };

type Props = { banner?: string; code: string; name: string; color: string; secret?: boolean; onReady: (api: PackApi | null) => void };

const W = 1024, H = 1690; // the face texture, same shape as the model (1 x 1.65)
const CRIMP = 0.075, TEAR = 0.15; // as in scripts/pack-model.py

const loadImage = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const img = new Image();
  img.crossOrigin = "anonymous"; // the wiki allows it, so the logo can go on a WebGL texture
  img.referrerPolicy = "no-referrer";
  img.onload = () => ok(img); img.onerror = () => ok(null);
  img.src = src;
});

// Fine vertical ridges where the foil is heat-sealed.
function crimp(g: CanvasRenderingContext2D, y: number, h: number) {
  for (let x = 0; x < W; x += 12) {
    const grad = g.createLinearGradient(x, 0, x + 12, 0);
    grad.addColorStop(0, "rgba(255,255,255,.22)"); grad.addColorStop(0.5, "rgba(0,0,0,.25)"); grad.addColorStop(1, "rgba(255,255,255,.22)");
    g.fillStyle = grad; g.fillRect(x, y, 12, h);
  }
}

async function paintFront(p: Props, font: string) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, W, H);
  if (p.secret) { bg.addColorStop(0, "#a16207"); bg.addColorStop(0.4, "#0a0a0a"); bg.addColorStop(0.6, "#0a0a0a"); bg.addColorStop(1, "#fbbf24"); }
  else { bg.addColorStop(0, p.color); bg.addColorStop(0.55, "#18181b"); bg.addColorStop(1, p.color); }
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // A burst of light behind the logo.
  g.save(); g.translate(W / 2, H * 0.47);
  for (let i = 0; i < 24; i++) { g.rotate(Math.PI / 12); g.fillStyle = i % 2 ? "rgba(255,255,255,.05)" : "rgba(252,211,77,.07)"; g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -H); g.lineTo(60, -H); g.fill(); }
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, W * 0.55); glow.addColorStop(0, p.secret ? "rgba(252,211,77,.45)" : "rgba(255,255,255,.18)"); glow.addColorStop(1, "transparent");
  g.fillStyle = glow; g.fillRect(-W, -H, W * 2, H * 2); g.restore();
  // Seals and the tear notch line.
  crimp(g, 0, H * CRIMP); crimp(g, H * (1 - CRIMP), H * CRIMP);
  g.setLineDash([14, 10]); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, H * TEAR); g.lineTo(W, H * TEAR); g.stroke(); g.setLineDash([]);
  g.textAlign = "center"; g.fillStyle = p.secret ? "#fcd34d" : "rgba(255,255,255,.8)";
  g.font = `600 40px ${font}`; g.letterSpacing = "14px";
  g.fillText(p.secret ? "★ SECRET PACK ★" : "FUTURE CARD BUDDYFIGHT", W / 2, H * 0.215);
  const logo = p.banner ? await loadImage(p.banner) : null;
  if (logo) {
    const s = Math.min((W * 0.86) / logo.width, (H * 0.34) / logo.height);
    g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 30; g.shadowOffsetY = 10;
    g.drawImage(logo, (W - logo.width * s) / 2, H * 0.47 - (logo.height * s) / 2, logo.width * s, logo.height * s);
    g.shadowColor = "transparent";
  } else { g.fillStyle = "#fff"; g.font = `800 160px ${font}`; g.letterSpacing = "0px"; g.fillText(p.code, W / 2, H * 0.5); }
  g.letterSpacing = "0px"; g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 12;
  let size = 64; g.font = `700 ${size}px ${font}`;
  while (g.measureText(p.name).width > W * 0.88 && size > 30) g.font = `700 ${--size}px ${font}`;
  g.fillText(p.name, W / 2, H * 0.8);
  g.shadowColor = "transparent"; g.fillStyle = "rgba(255,255,255,.65)"; g.font = `500 34px ${font}`; g.letterSpacing = "8px";
  g.fillText(`${p.code} · ${p.secret ? "ALL SECRET" : "5 CARDS"}`, W / 2, H * 0.855);
  return c;
}

function paintBack(p: Props, font: string) {
  const c = document.createElement("canvas"); c.width = W / 2; c.height = H / 2;
  const g = c.getContext("2d")!, w = c.width, h = c.height;
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, "#27272a"); bg.addColorStop(0.5, p.secret ? "#3f2a05" : "#3f3f46"); bg.addColorStop(1, "#18181b");
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.textAlign = "center"; g.fillStyle = "#fcd34d"; g.font = `800 64px ${font}`; g.fillText("KittyDecks", w / 2, h * 0.42);
  g.fillStyle = "rgba(255,255,255,.55)"; g.font = `500 20px ${font}`;
  ["A free fan site pack. Not a real product.", "Contains 5 random cards.", p.code].forEach((t, i) => g.fillText(t, w / 2, h * 0.5 + i * 30));
  g.fillStyle = "#fff"; g.fillRect(w * 0.3, h * 0.7, w * 0.4, h * 0.08);
  for (let x = w * 0.32; x < w * 0.68; x += 3 + ((x * 7) % 5)) { g.fillStyle = "#000"; g.fillRect(x, h * 0.71, 1 + ((x * 3) % 3), h * 0.06); }
  return c;
}

// The booster pack as a real 3D foil pouch (modelled in Blender: scripts/pack-model.py), drawn with three.js.
export function Pack3D(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });

  useEffect(() => {
    const el = box.current, stage = el?.parentElement;
    if (!el || !stage) return;
    let alive = true, cleanup = () => {};
    (async () => {
      const [T, { GLTFLoader }] = await Promise.all([import("three"), import("three/examples/jsm/loaders/GLTFLoader.js")]);
      let renderer: THREE.WebGLRenderer;
      try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; } // no WebGL: keep the flat pack
      const p = latest.current;
      const font = getComputedStyle(document.documentElement).getPropertyValue("--font-oxanium").trim() || "sans-serif";
      await document.fonts.load(`700 40px ${font}`).catch(() => {});
      const [gltf, front] = await Promise.all([new GLTFLoader().loadAsync("/models/pack.glb"), paintFront(p, font)]);
      if (!alive) { renderer.dispose(); return; }

      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
      renderer.domElement.className = "absolute inset-0 h-full w-full"; renderer.domElement.style.opacity = "0";
      el.appendChild(renderer.domElement);
      const scene = new T.Scene();
      const pmrem = new T.PMREMGenerator(renderer);
      // A dark photo studio with three long softboxes: the foil reflects them as clean bands of light.
      const studio = new T.Scene();
      studio.add(new T.Mesh(new T.BoxGeometry(20, 20, 20), new T.MeshBasicMaterial({ color: 0x0b0b0f, side: T.BackSide })));
      for (const [w, h, x, y, z, ry, rz, c] of [[14, 1.2, 0, 6, -2, 0, 0, 0xffffff], [1, 10, -7, 1, 2, Math.PI / 2, 0, 0xfff3d6], [1, 9, 8, 0, 4, -Math.PI / 2.4, 0.3, 0xd6e4ff]] as const) {
        const box = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }));
        box.position.set(x, y, z); box.rotation.set(Math.PI / 2 * (y > 4 ? 1 : 0), ry, rz); studio.add(box);
      }
      scene.environment = pmrem.fromScene(studio, 0.02).texture;
      studio.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
      scene.environmentIntensity = 1.4;
      const camera = new T.PerspectiveCamera(30, 1, 0.1, 50);
      camera.position.z = 5;
      const glint = new T.PointLight(0xfff1c1, 6, 6); glint.position.set(0.8, 0.8, 1.6); scene.add(glint);
      scene.add(new T.DirectionalLight(0xffffff, 1.2).translateX(-2).translateY(2).translateZ(3));

      const tex = (cv: HTMLCanvasElement) => { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.flipY = false; return t; };
      // Laminated foil: glossy clear coat over a slightly metallic print, with a rainbow sheen at grazing angles.
      const foil = (map: THREE.Texture, metal: number) => new T.MeshPhysicalMaterial({ map, metalness: metal, roughness: 0.55, clearcoat: 0.7, clearcoatRoughness: 0.08, iridescence: 0.3, iridescenceIOR: 1.35, side: T.DoubleSide, transparent: true });
      const faceMat = foil(tex(front), 0.3), backMat = foil(tex(paintBack(p, font)), 0.45);
      const pack = new T.Group();
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.material = (m.material as THREE.Material).name === "Back" ? backMat : faceMat;
      });
      const strip = gltf.scene.getObjectByName("Strip")!, body = gltf.scene.getObjectByName("Body")!;
      pack.add(gltf.scene); scene.add(pack);

      const fit = () => {
        const w = el.clientWidth, h = el.clientHeight;
        renderer.setSize(w, h, false); camera.aspect = w / h;
        // As big as the old flat pack: 14rem wide on bigger screens, 10rem on phones, never taller than the stage allows.
        const packPx = Math.min(w >= 640 ? 200 : 160, h * 0.5) * 1.65;
        camera.position.z = (h / packPx) * 1.65 / 2 / Math.tan((camera.fov * Math.PI) / 360);
        camera.updateProjectionMatrix();
      };
      fit();
      const ro = new ResizeObserver(fit); ro.observe(el);
      const render = () => renderer.render(scene, camera);
      gsap.ticker.add(render);

      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const idle = reduce ? null : gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: "sine.inOut", duration: 1.8 } })
        .to(pack.position, { y: 0.05 }, 0).to(pack.rotation, { z: 0.03 }, 0);
      // Tilt toward the pointer, and move the glint so the foil catches the light.
      const tiltX = gsap.quickTo(pack.rotation, "x", { duration: 0.6, ease: "power3" }), tiltY = gsap.quickTo(pack.rotation, "y", { duration: 0.6, ease: "power3" });
      const gx = gsap.quickTo(glint.position, "x", { duration: 0.4 }), gy = gsap.quickTo(glint.position, "y", { duration: 0.4 });
      const move = (e: PointerEvent) => {
        const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        if (!reduce) { tiltY(x * 0.9); tiltX(y * 0.6); }
        gx(x * 3); gy(-y * 3);
      };
      const leave = () => { tiltX(0); tiltY(reduce ? 0 : 0.25); };
      stage.addEventListener("pointermove", move); stage.addEventListener("pointerleave", leave);
      if (!reduce) { pack.rotation.y = -0.6; gsap.to(pack.rotation, { y: 0.25, duration: 1.4, ease: "power3.out" }); }
      gsap.to(renderer.domElement, { opacity: 1, duration: 0.4 });
      latest.current.onReady({
        tear: (tl) => {
          idle?.kill(); stage.removeEventListener("pointermove", move);
          if (reduce) { tl.set([faceMat, backMat], { opacity: 0 }); return; }
          tl.to(pack.rotation, { x: 0, y: 0, z: 0, duration: 0.2 })
            .to(pack.position, { x: 0.03, duration: 0.05, repeat: 7, yoyo: true, ease: "none" })
            .to(glint, { intensity: 40, duration: 0.15 }).set(glint.position, { x: 0, y: 0.825 - 1.65 * TEAR, z: 0.4 }, "<")
            // The strip rips off and spins away; the body drops out of view.
            .to(strip.position, { x: 0.9, y: 1.4, z: 0.4, duration: 0.8, ease: "power2.out" }, ">-0.05")
            .to(strip.rotation, { z: -1.1, x: 0.8, y: 0.6, duration: 0.8, ease: "power2.out" }, "<")
            .to(glint, { intensity: 6, duration: 0.4 }, "<")
            .to(body.position, { y: -2.6, duration: 0.7, ease: "power2.in" }, "<0.25")
            .to(body.rotation, { z: 0.15, x: -0.3, duration: 0.7, ease: "power2.in" }, "<")
            .to([faceMat, backMat], { opacity: 0, duration: 0.3 }, "<0.4");
        },
      });

      cleanup = () => {
        idle?.kill(); gsap.ticker.remove(render); ro.disconnect();
        stage.removeEventListener("pointermove", move); stage.removeEventListener("pointerleave", leave);
        gltf.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        [faceMat, backMat].forEach((m) => { m.map?.dispose(); m.dispose(); });
        scene.environment?.dispose(); pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
        latest.current.onReady(null);
      };
    })().catch(() => {}); // the model failed to load: the flat pack stays
    return () => { alive = false; cleanup(); };
  }, []);

  // Above the cards (they rise out from behind it) but never in the way of a tap.
  return <div ref={box} className="pointer-events-none absolute inset-0 z-[25]" aria-hidden />;
}
