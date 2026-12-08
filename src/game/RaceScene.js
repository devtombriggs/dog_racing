import * as THREE from 'three';
import { settings } from '../settings.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Glow (High and Ultra, src/settings.js): only what is brighter than white bleeds (lamps, sparks, boost flames, neon), and
// only a little.  The picture is drawn at full range first, so the threshold is in light, not in screen colour: a sunlit
// white wall is about 1, and is left alone.
const GLOW = { strength: 0.32, radius: 0.55, threshold: 1.25 };
// (a map at night: its lights are the picture, and none of it is sunlit, so much more of it may shine)
const GLOW_BY_MAP = { neon_nexus: { strength: 0.5, radius: 0.6, threshold: 0.5 } };

// The 3D view of a race: the scene, its camera, lights and the renderer drawing into the page
export class RaceScene {
  constructor(container, map, mapId = null) {
    this.container = container;
    this.glow = GLOW_BY_MAP[mapId] ?? GLOW;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);

    this.camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);

    // (picture quality, src/settings.js: smooth edges are decided here; how many pixels are drawn follows the setting as it changes)
    this.renderer = new THREE.WebGLRenderer({ antialias: settings.quality.smooth, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(settings.pixelRatio());
    this.renderer.info.autoReset = false;
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.stopSettings = settings.subscribe(() => {
      this.#glowOrNot();
      if (this.renderer.getPixelRatio() === settings.pixelRatio()) return;
      this.renderer.setPixelRatio(settings.pixelRatio());
      this.composer?.setPixelRatio(settings.pixelRatio());
      this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    });
    container.appendChild(this.renderer.domElement);

    // Keep the view the size of its box: going fullscreen, resizing the window, or a share of a split screen
    // changing size (otherwise the canvas keeps the size the race started at, with a strip of background below it)
    this.resizeObserver = new ResizeObserver(() => this.fit());
    this.resizeObserver.observe(container);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 1);
    this.scene.add(this.ambientLight);

    this.sunlight = new THREE.DirectionalLight(0xffffff, 2);
    this.sunlight.position.set(5, 10, 5);
    this.scene.add(this.sunlight);

    if (map.lighting) this.#applyMapLighting(map.lighting);
    this.#glowOrNot();
  }

  // The glow pass, made when the settings ask for it and thrown away when they stop
  #glowOrNot() {
    const wanted = Boolean(settings.quality.glow && settings.state.glow);
    if (wanted === Boolean(this.composer)) return;
    if (!wanted) { this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.bloom.dispose(); this.composer = null; this.bloom = null; return; }
    try {
      const { renderer } = this, size = renderer.getSize(new THREE.Vector2());
      // (the picture at full range, with smooth edges kept)
      const target = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, samples: settings.quality.smooth ? 4 : 0 });
      this.composer = new EffectComposer(renderer, target);
      this.composer.setPixelRatio(renderer.getPixelRatio());
      this.composer.setSize(Math.max(1, size.x), Math.max(1, size.y));
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), this.glow.strength, this.glow.radius, this.glow.threshold);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());          // (the renderer's own tone mapping and colours, applied last)
    } catch (error) {
      console.warn('[Race] no glow on this device:', error);
      this.composer = null; this.bloom = null;
    }
  }

  // A map with its own sky, fog and sun (shared/maps.js)
  #applyMapLighting(light) {
    const { scene, camera, renderer, sunlight } = this;
    scene.background = new THREE.Color(light.background);
    scene.fog = new THREE.Fog(light.fogColor, light.fogNear, light.fogFar);
    camera.far = 2200;
    camera.updateProjectionMatrix();
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = light.exposure;
    scene.remove(this.ambientLight);
    scene.add(new THREE.HemisphereLight(light.hemisphereSky, light.hemisphereGround, light.hemisphereIntensity));
    sunlight.color.set(light.sunColor);
    sunlight.intensity = light.sunIntensity;
    sunlight.position.fromArray(light.sunDirection).multiplyScalar(250);
  }

  // A generated world brings its own lights and sky: take the default ones away and see further
  removeDefaultLights() {
    this.scene.remove(this.ambientLight, this.sunlight);
    this.camera.far = 20000;
    this.camera.updateProjectionMatrix();
  }

  fit() {
    const width = this.container.clientWidth, height = this.container.clientHeight;
    if (!width || !height) return;
    const size = this.renderer.getSize(this.sizeNow ??= new THREE.Vector2());
    if (size.x === width && size.y === height) return;
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render() {
    // (the counts of what was drawn are for the whole frame, the glow's passes included: game/perfOverlay.js)
    this.renderer.info.reset();
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // Everything in the scene drawn once, into one pixel, whether or not it is showing or in view: so that every shader is
  // built and every model and picture is on the graphics card before the race, and not the first time each is seen.
  // (2026-12-08: the first use of each dog's special froze the race for half a second and more while its effect was built)
  warmUp() {
    const { renderer, scene, camera } = this, hidden = [], culled = [];
    scene.traverse((object) => {
      if (!object.visible) { hidden.push(object); object.visible = true; }
      if (object.frustumCulled) { culled.push(object); object.frustumCulled = false; }
    });
    const view = renderer.getViewport(new THREE.Vector4()), scissor = renderer.getScissor(new THREE.Vector4()), test = renderer.getScissorTest();
    try {
      // (with the glow on, the picture is drawn into its own buffer, and the shaders for that are not the ones for the
      // screen: warm those)
      if (this.composer) renderer.setRenderTarget(this.composer.renderTarget1);
      renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
      renderer.render(scene, camera);
    } catch (error) {
      console.warn('[Race] warm-up failed:', error);
    } finally {
      renderer.setRenderTarget(null);
      renderer.setViewport(view); renderer.setScissor(scissor); renderer.setScissorTest(test);
      for (const object of hidden) object.visible = false;
      for (const object of culled) object.frustumCulled = true;
    }
  }

  dispose() {
    this.resizeObserver.disconnect();
    this.stopSettings?.();
    if (this.composer) { this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.bloom.dispose(); this.composer = null; }
    const canvas = this.renderer.domElement;
    if (canvas.parentNode === this.container) this.container.removeChild(canvas);
    this.renderer.dispose();
  }
}
