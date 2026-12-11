import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BuildingInfo,
  CameraPose,
  CameraPresetId,
  CampusAssets,
  ParkAssets,
  computeBuildingFocusPose,
  computeCameraPreset,
} from '../utils/campusModel';
import { buildCampusScene, BuiltCampusScene } from '../scene/buildCampusScene';

export interface CampusViewportHandle {
  flyToPreset: (presetId: CameraPresetId) => void;
  focusBuilding: (building: BuildingInfo) => void;
  zoomBy: (factor: number) => void;
}

interface CampusViewportProps {
  assets: CampusAssets;
  parkAssets: ParkAssets;
  showNumbers: boolean;
  autoRotate: boolean;
  selectedBuildingIndex: number | null;
  onSelectBuilding: (buildingIndex: number | null) => void;
  onSelectParkItem: (parkName: string | null) => void;
  onSceneReady?: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const _rayMouse = new THREE.Vector2();
const _zoomOffset = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

export const CampusViewport = forwardRef<CampusViewportHandle, CampusViewportProps>(
  function CampusViewport(
    {
      assets,
      parkAssets,
      showNumbers,
      autoRotate,
      selectedBuildingIndex,
      onSelectBuilding,
      onSelectParkItem,
      onSceneReady,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const onSelectRef = useRef(onSelectBuilding);
    const onSelectParkRef = useRef(onSelectParkItem);
    const onReadyRef = useRef(onSceneReady);
    const showNumbersRef = useRef(showNumbers);
    const autoRotateRef = useRef(autoRotate);
    const selectedIndexRef = useRef(selectedBuildingIndex);

    onSelectRef.current = onSelectBuilding;
    onSelectParkRef.current = onSelectParkItem;
    onReadyRef.current = onSceneReady;
    showNumbersRef.current = showNumbers;
    autoRotateRef.current = autoRotate;
    selectedIndexRef.current = selectedBuildingIndex;

    const controllerRef = useRef<{
      applyPose: (pose: CameraPose, instant?: boolean) => void;
      zoomBy: (factor: number) => void;
      setNumbersVisible: (visible: boolean) => void;
      setAutoRotate: (enabled: boolean) => void;
      setSelectedBuilding: (idx: number | null) => void;
      getAspect: () => number;
    } | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        flyToPreset: (presetId: CameraPresetId) => {
          const ctrl = controllerRef.current;
          if (!ctrl) return;
          const pose = computeCameraPreset(
            presetId,
            assets.buildings,
            ctrl.getAspect(),
          );
          ctrl.applyPose(pose);
        },
        focusBuilding: (building: BuildingInfo) => {
          const ctrl = controllerRef.current;
          if (!ctrl) return;
          const pose = computeBuildingFocusPose(
            building,
            assets.buildings,
            ctrl.getAspect(),
          );
          ctrl.applyPose(pose);
        },
        zoomBy: (factor: number) => {
          controllerRef.current?.zoomBy(factor);
        },
      }),
      [assets],
    );

    useEffect(() => {
      controllerRef.current?.setNumbersVisible(showNumbers);
    }, [showNumbers]);

    useEffect(() => {
      controllerRef.current?.setAutoRotate(autoRotate);
    }, [autoRotate]);

    useEffect(() => {
      controllerRef.current?.setSelectedBuilding(selectedBuildingIndex);
    }, [selectedBuildingIndex]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
      );
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();

      // Procedural studio environment reflections
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.35;
      pmremGenerator.dispose();

      const getSize = () => ({
        width: Math.max(1, container.clientWidth),
        height: Math.max(1, container.clientHeight),
      });

      const initialSize = getSize();
      const camera = new THREE.PerspectiveCamera(
        40,
        initialSize.width / initialSize.height,
        1,
        16000,
      );
      renderer.setSize(initialSize.width, initialSize.height, false);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.maxPolarAngle = 1.45;
      controls.minDistance = 80;
      controls.maxDistance = 5400;
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.autoRotate = false;
      controls.autoRotateSpeed = 1.2;

      let disposed = false;
      let frameId = 0;
      let timerId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let transitionActive = false;
      let lastFrameTime = performance.now();

      const afterDraw = (cb: () => void) => {
        if (disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          timerId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            timerId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 80);
          }
        };
        timerId = window.setTimeout(poll, 5);
      };

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame((now) => {
          if (disposed) return;
          renderDirty = false;
          const dt = Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000));
          lastFrameTime = now;

          if (transitionActive) {
            const lambda = 7.5;
            camera.position.x = THREE.MathUtils.damp(
              camera.position.x,
              _targetPos.x,
              lambda,
              dt,
            );
            camera.position.y = THREE.MathUtils.damp(
              camera.position.y,
              _targetPos.y,
              lambda,
              dt,
            );
            camera.position.z = THREE.MathUtils.damp(
              camera.position.z,
              _targetPos.z,
              lambda,
              dt,
            );
            controls.target.x = THREE.MathUtils.damp(
              controls.target.x,
              _targetLook.x,
              lambda,
              dt,
            );
            controls.target.y = THREE.MathUtils.damp(
              controls.target.y,
              _targetLook.y,
              lambda,
              dt,
            );
            controls.target.z = THREE.MathUtils.damp(
              controls.target.z,
              _targetLook.z,
              lambda,
              dt,
            );

            const posDist = camera.position.distanceTo(_targetPos);
            const tgtDist = controls.target.distanceTo(_targetLook);
            if (posDist < 0.75 && tgtDist < 0.75) {
              camera.position.copy(_targetPos);
              controls.target.copy(_targetLook);
              transitionActive = false;
            }
          }

          if (autoRotateRef.current) {
            if (isSoftwareGl) {
              // Step orbital angle cleanly on software WebGL
              _zoomOffset.copy(camera.position).sub(controls.target);
              const angle = 0.04;
              const cos = Math.cos(angle);
              const sin = Math.sin(angle);
              const nx = _zoomOffset.x * cos - _zoomOffset.z * sin;
              const nz = _zoomOffset.x * sin + _zoomOffset.z * cos;
              _zoomOffset.x = nx;
              _zoomOffset.z = nz;
              camera.position.copy(controls.target).add(_zoomOffset);
            } else {
              controls.autoRotate = true;
            }
          } else {
            controls.autoRotate = false;
          }

          controls.update();
          renderer.render(scene, camera);

          const needsMore =
            renderDirty || transitionActive || autoRotateRef.current;

          const done = () => {
            renderBusy = false;
            if (disposed) return;
            if (needsMore || renderDirty) {
              requestRender();
            }
          };

          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      let readyNotified = false;
      const notifyReadyAfterRender = () => {
        if (readyNotified || disposed) return;
        readyNotified = true;
        requestRender();
        const notify = () => {
          if (!disposed) onReadyRef.current?.();
        };
        if (isSoftwareGl) afterDraw(notify);
        else requestAnimationFrame(notify);
      };

      const maxAnisotropy = Math.min(
        8,
        renderer.capabilities.getMaxAnisotropy() || 1,
      );
      const built: BuiltCampusScene = buildCampusScene(
        scene,
        assets,
        parkAssets,
        maxAnisotropy,
        () => requestRender(),
        notifyReadyAfterRender,
      );

      // Safety fallback in case all textures were cached synchronously
      const readyFallbackTimer = window.setTimeout(notifyReadyAfterRender, 2500);

      built.setNumbersVisible(showNumbersRef.current);
      built.setSelectedBuilding(selectedIndexRef.current);

      const applyPose = (pose: CameraPose, instant = false) => {
        _targetPos.set(pose.position.x, pose.position.y, pose.position.z);
        _targetLook.set(pose.target.x, pose.target.y, pose.target.z);
        if (instant || isSoftwareGl) {
          transitionActive = false;
          camera.position.copy(_targetPos);
          controls.target.copy(_targetLook);
          controls.update();
        } else {
          transitionActive = true;
          lastFrameTime = performance.now();
        }
        requestRender();
      };

      // Initial overview camera pose
      const initialPose = computeCameraPreset(
        'overview',
        assets.buildings,
        initialSize.width / initialSize.height,
      );
      applyPose(initialPose, true);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      controls.addEventListener('start', () => {
        transitionActive = false;
      });
      controls.addEventListener('change', () => {
        requestRender();
      });

      // Resize handling
      const handleResize = () => {
        const { width, height } = getSize();
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        requestRender();
      };
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
      window.addEventListener('resize', handleResize);

      // Raycasting for click selection & hover pointer
      const raycaster = new THREE.Raycaster();
      let pointerDownPos: [number, number] | null = null;
      let lastHoverCheck = 0;

      const updateMouseNdc = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos = [e.clientX, e.clientY];
      };

      const onPointerUp = (e: PointerEvent) => {
        if (
          !pointerDownPos ||
          Math.hypot(e.clientX - pointerDownPos[0], e.clientY - pointerDownPos[1]) > 6
        ) {
          pointerDownPos = null;
          return;
        }
        pointerDownPos = null;
        updateMouseNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(_rayMouse, camera);
        const hits = raycaster.intersectObjects(built.hitMeshes, false);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const idx = hitObj.userData.buildingIndex;
          if (typeof idx === 'number') {
            onSelectParkRef.current(null);
            onSelectRef.current(idx);
            return;
          }
          const parkName = hitObj.userData.parkName;
          if (typeof parkName === 'string' && parkName.length > 0) {
            onSelectRef.current(null);
            onSelectParkRef.current(parkName);
            return;
          }
        }
        onSelectRef.current(null);
        onSelectParkRef.current(null);
      };

      const onPointerMove = (e: PointerEvent) => {
        if (pointerDownPos) return;
        const now = performance.now();
        if (now - lastHoverCheck < 80) return;
        lastHoverCheck = now;
        updateMouseNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(_rayMouse, camera);
        const hits = raycaster.intersectObjects(built.hitMeshes, false);
        renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointermove', onPointerMove);

      controllerRef.current = {
        applyPose,
        zoomBy: (factor: number) => {
          transitionActive = false;
          _zoomOffset.copy(camera.position).sub(controls.target);
          const nextLen = THREE.MathUtils.clamp(
            _zoomOffset.length() * factor,
            controls.minDistance,
            controls.maxDistance,
          );
          _zoomOffset.setLength(nextLen);
          camera.position.copy(controls.target).add(_zoomOffset);
          controls.update();
          requestRender();
        },
        setNumbersVisible: (visible: boolean) => {
          built.setNumbersVisible(visible);
          requestRender();
        },
        setAutoRotate: (enabled: boolean) => {
          autoRotateRef.current = enabled;
          controls.autoRotate = !isSoftwareGl && enabled;
          if (enabled) {
            lastFrameTime = performance.now();
          }
          requestRender();
        },
        setSelectedBuilding: (idx: number | null) => {
          built.setSelectedBuilding(idx);
          requestRender();
        },
        getAspect: () => {
          const { width, height } = getSize();
          return width / height;
        },
      };

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(timerId);
        clearTimeout(readyFallbackTimer);
        controllerRef.current = null;
        resizeObserver.disconnect();
        window.removeEventListener('resize', handleResize);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        controls.dispose();
        built.dispose();
        envRT.dispose();
        renderer.dispose();
      };
    }, [assets, parkAssets]);

    return (
      <div
        ref={mountRef}
        data-testid="campus-webgl-viewport"
        className="w-full h-full relative touch-none cursor-grab active:cursor-grabbing"
      />
    );
  },
);
