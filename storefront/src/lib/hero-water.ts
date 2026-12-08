import * as THREE from 'three';
import { Sky } from 'three-stdlib/objects/Sky';
import { Water } from 'three-stdlib/objects/Water';

export function startHeroWater(canvas: HTMLCanvasElement, host: HTMLElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
  } catch {
    canvas.hidden = true;
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 1000);
  camera.position.set(1, 1, 1);

  const firstLight = new THREE.PointLight();
  firstLight.position.set(100, 100, 100);
  scene.add(firstLight);

  const secondLight = new THREE.PointLight();
  secondLight.position.set(-100, -100, -100);
  scene.add(secondLight);

  const sky = new Sky();
  sky.scale.setScalar(500);
  const skyMaterial = sky.material as THREE.ShaderMaterial;
  skyMaterial.uniforms.turbidity.value = 300;
  skyMaterial.uniforms.sunPosition.value.set(100, 500, -100);
  skyMaterial.uniforms.mieCoefficient.value = 0.005;
  skyMaterial.uniforms.mieDirectionalG.value = 0.8;
  skyMaterial.uniforms.rayleigh.value = 0.5;
  scene.add(sky);

  const waterNormals = new THREE.TextureLoader().load(
    '/waternormals.jpeg',
    () => renderer.render(scene, camera),
    undefined,
    () => { canvas.hidden = true; },
  );
  waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;
  const waterGeometry = new THREE.PlaneGeometry(2000, 2000);
  const water = new Water(waterGeometry, {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals,
    sunDirection: new THREE.Vector3(),
    sunColor: 0x000000,
    waterColor: 0xffffff,
    distortionScale: 3.7,
    fog: false,
  });
  water.rotation.x = -Math.PI / 2;
  scene.add(water);
  const waterMaterial = water.material as THREE.ShaderMaterial;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compact = window.matchMedia('(max-width: 700px)');
  const frameInterval = 1000 / 60;
  let visible = true;
  let playing = false;
  let frameId = 0;
  let lastFrame = 0;
  let startTime = 0;
  let elapsed = 0;

  const resize = () => {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact.matches ? 1 : 1.35));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    waterMaterial.uniforms.eye.value.copy(camera.position);
    renderer.render(scene, camera);
  };

  const animate = (now: number) => {
    if (!playing) return;
    frameId = window.requestAnimationFrame(animate);
    if (now - lastFrame < frameInterval) return;
    const delta = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    elapsed = (now - startTime) / 1000;

    // Keep the original camera's slow approach to the water plane.
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, window.scrollY * -0.5, 0.1) - 5;
    camera.position.y = Math.sin(elapsed) + 16;
    camera.lookAt(0, 0, 0);
    waterMaterial.uniforms.time.value += delta;
    waterMaterial.uniforms.eye.value.copy(camera.position);
    renderer.render(scene, camera);
  };

  const renderStaticFrame = () => {
    camera.position.set(0, 16, -50);
    camera.lookAt(0, 0, 0);
    waterMaterial.uniforms.time.value = 0;
    waterMaterial.uniforms.eye.value.copy(camera.position);
    renderer.render(scene, camera);
  };

  const syncPlayback = () => {
    const shouldPlay = !reduceMotion.matches && visible && !document.hidden;
    if (shouldPlay && !playing) {
      playing = true;
      lastFrame = performance.now();
      startTime = lastFrame;
      frameId = window.requestAnimationFrame(animate);
    } else if (!shouldPlay && playing) {
      playing = false;
      window.cancelAnimationFrame(frameId);
      if (reduceMotion.matches) renderStaticFrame();
    }
  };

  const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(host);
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', syncPlayback);
  reduceMotion.addEventListener('change', syncPlayback);

  const intersectionObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        syncPlayback();
      }, { rootMargin: '120px 0px' })
    : null;
  intersectionObserver?.observe(host);

  resize();
  renderStaticFrame();
  syncPlayback();

  const dispose = () => {
    playing = false;
    window.cancelAnimationFrame(frameId);
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', syncPlayback);
    reduceMotion.removeEventListener('change', syncPlayback);
    waterGeometry.dispose();
    waterNormals.dispose();
    waterMaterial.dispose();
    sky.geometry.dispose();
    skyMaterial.dispose();
    renderer.dispose();
  };
  window.addEventListener('pagehide', dispose, { once: true });
}
