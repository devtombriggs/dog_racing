import * as THREE from 'three';
import { settings } from '../settings.js';

// The 3D view of a race: the scene, its camera, lights and the renderer drawing into the page
export class RaceScene {
  constructor(container, map) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);

    this.camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);

    // (picture quality, src/settings.js: smooth edges are decided here; how many pixels are drawn follows the setting as it changes)
    this.renderer = new THREE.WebGLRenderer({ antialias: settings.quality.smooth, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(settings.pixelRatio());
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.stopSettings = settings.subscribe(() => {
      if (this.renderer.getPixelRatio() === settings.pixelRatio()) return;
      this.renderer.setPixelRatio(settings.pixelRatio());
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
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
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
      renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
      renderer.render(scene, camera);
    } catch (error) {
      console.warn('[Race] warm-up failed:', error);
    } finally {
      renderer.setViewport(view); renderer.setScissor(scissor); renderer.setScissorTest(test);
      for (const object of hidden) object.visible = false;
      for (const object of culled) object.frustumCulled = true;
    }
  }

  dispose() {
    this.resizeObserver.disconnect();
    this.stopSettings?.();
    const canvas = this.renderer.domElement;
    if (canvas.parentNode === this.container) this.container.removeChild(canvas);
    this.renderer.dispose();
  }
}
