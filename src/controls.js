import * as T from 'three';
import { audio } from './audio.js';
const { clamp, lerp } = T.MathUtils;
const $ = (id) => document.getElementById(id);
const buttons = (selector) => [...document.querySelectorAll(selector)];
function pressed(el, on) {
  el.setAttribute('aria-pressed', on);
}
function icon(el, name, label) {
  el.querySelector('use').setAttribute('href', '#' + name);
  el.setAttribute('aria-label', label);
}
let timeout;
function toast(text) {
  $('notice').textContent = text;
  $('notice').classList.add('visible');
  clearTimeout(timeout);
  timeout = setTimeout(() => $('notice').classList.remove('visible'), 1850);
}

export function controls(canvas, camera, mesh, motion, azimuth) {
  const sound = audio(),
    coats = buttons('.coat'),
    gaits = buttons('.gaits button'),
    rates = buttons('[data-rate]');
  const ui = { paused: false, speed: 1, color: 0, capture: false, hoof: sound.hoof };
  let spin = false,
    clearance = 0;
  const setSpin = (b) => {
    spin = b;
    pressed($('orbit'), b);
  };
  const pause = (b) => {
    ui.paused = b;
    icon($('toggle'), b ? 'play' : 'pause', b ? 'Play' : 'Pause');
  };
  const setGait = (i) => {
    gaits.forEach((b, j) => pressed(b, i === j));
    motion.gait = i;
    pause(false);
  };
  pause(matchMedia('(prefers-reduced-motion: reduce)').matches);
  $('toggle').onclick = () => pause(!ui.paused);
  gaits.forEach((b, i) => (b.onclick = () => setGait(i)));
  coats.forEach(
    (b, i) =>
      (b.onclick = () => {
        ui.color = i;
        coats.forEach((c, j) => pressed(c, i === j));
        $('color').textContent = b.getAttribute('aria-label');
      }),
  );
  function showRates(b) {
    $('rates').hidden = !b;
    $('speed').setAttribute('aria-expanded', b);
  }
  $('speed').onclick = () => showRates($('rates').hidden);
  rates.forEach(
    (b) =>
      (b.onclick = () => {
        ui.speed = Number(b.dataset.rate);
        $('speed').querySelector('span').textContent = b.textContent;
        rates.forEach((r) => pressed(r, b === r));
        showRates(false);
        $('speed').focus({ preventScroll: true });
      }),
  );
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.rate')) showRates(false);
  });
  document.addEventListener('click', (e) => {
    if (e.detail > 0 && e.target.matches('button')) e.target.blur();
  });
  document.addEventListener('focusin', (e) => {
    if (!e.target.closest('.rate')) showRates(false);
  });
  $('about').onclick = () => $('aboutDialog').showModal();
  $('close').onclick = () => $('aboutDialog').close();
  $('aboutDialog').onclick = (e) => {
    const box = e.target.getBoundingClientRect();
    if (
      e.target === $('aboutDialog') &&
      (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
    )
      e.target.close();
  };
  $('audio').onclick = async () => {
    try {
      const on = await sound.toggle();
      pressed($('audio'), on);
      icon($('audio'), on ? 'sound' : 'muted', on ? 'Mute sound' : 'Enable sound');
    } catch {
      toast('Sound unavailable in this browser');
    }
  };
  $('photo').onclick = () => {
    ui.capture = true;
  };
  ui.save = () => {
    canvas.toBlob((blob) => {
      if (!blob) return toast('Image unavailable');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'Equus-Arabian-' + gaits[motion.gait].textContent + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }, 'image/png');
  };
  if (!document.fullscreenEnabled) $('fullscreen').hidden = true;
  $('fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast('Full screen unavailable');
    }
  };
  document.addEventListener('fullscreenchange', () => {
    const active = !!document.fullscreenElement;
    icon($('fullscreen'), active ? 'shrink' : 'expand', active ? 'Exit full screen' : 'Full screen');
  });

  const origin = new T.Vector3(0, 0.956, 0),
    target = origin.clone(),
    center = origin.clone();
  const ray = new T.Raycaster(),
    pointer = new T.Vector2(),
    plane = new T.Plane(),
    dir = new T.Vector3(),
    hit = new T.Vector3();
  let yaw = azimuth,
    pitch = 0.0344,
    distance = 6.8,
    angle = yaw,
    elevation = pitch,
    radius = distance;
  function reset() {
    setSpin(false);
    yaw = angle + Math.atan2(Math.sin(azimuth - angle), Math.cos(azimuth - angle));
    pitch = 0.0344;
    distance = 6.8;
    target.copy(origin);
  }
  const cast = (x, y) => {
    pointer.set((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight);
    ray.setFromCamera(pointer, camera);
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(dir), center);
    return ray.ray.intersectPlane(plane, hit);
  };
  function zoom(factor, x = innerWidth / 2, y = innerHeight / 2) {
    const next = clamp(distance * factor, 1.32, 9.6);
    if (next < distance) {
      const point = cast(x, y);
      if (point) target.addScaledVector(point.sub(center), 1 - next / distance);
    } else target.lerp(origin, clamp((next - distance) / Math.max(0.05, 6.8 - distance), 0, 1));
    distance = next;
  }
  function pan(dx, dy) {
    const f = (2 * radius * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
    target.addScaledVector(dir.setFromMatrixColumn(camera.matrixWorld, 0), -dx * f);
    target.addScaledVector(dir.setFromMatrixColumn(camera.matrixWorld, 1), dy * f);
  }
  $('home').onclick = reset;
  $('orbit').onclick = () => setSpin(!spin);
  $('closer').onclick = () => zoom(0.8);
  $('further').onclick = () => zoom(1.25);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(
        Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 0.035 : 0.0016), -0.4, 0.4)),
        e.clientX,
        e.clientY,
      );
    },
    { passive: false },
  );
  canvas.oncontextmenu = (e) => e.preventDefault();
  let moved = false;
  const pointers = new Map();
  function fingers() {
    const [a, b] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: Math.max(5, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    const x = e.clientX,
      y = e.clientY;
    pointers.set(e.pointerId, { x, y, x0: x, y0: y, pan: e.shiftKey || e.button !== 0 });
    moved = pointers.size !== 1;
  };
  canvas.onpointermove = (e) => {
    const point = pointers.get(e.pointerId);
    if (!point) return;
    const x = e.clientX,
      y = e.clientY;
    if (Math.hypot(x - point.x0, y - point.y0) > 4) moved = true;
    if (!moved) return;
    setSpin(false);
    if (pointers.size > 1) {
      const a = fingers();
      Object.assign(point, { x, y });
      const b = fingers();
      zoom(a.r / b.r, b.x, b.y);
      pan(b.x - a.x, b.y - a.y);
    } else {
      if (point.pan) pan(x - point.x, y - point.y);
      else {
        yaw -= ((x - point.x) * 4.6) / innerWidth;
        pitch = clamp(pitch + ((y - point.y) * 2.4) / innerHeight, -0.14, 1.28);
      }
      Object.assign(point, { x, y });
    }
  };
  // Ray against a small group of volumes, so petting doesn't require CPU skinning the whole mesh.
  const proxies = [
    ['spine_03', 0, -0.18, 0.13, 0.39],
    ['hips', 0, 0, 0, 0.33],
    ['chest', 0, 0, 0.09, 0.34],
    ['neck_02', 0, 0, 0, 0.255],
    ['neck1', 0, 0, 0, 0.19],
    ['neck_06', 0, 0, 0.05, 0.186],
    ['head', 0, 0, 0.05, 0.15],
    ['tail3', 0, 0, 0, 0.222],
    ['tail4', 0, 0, 0, 0.195],
  ].map(([id, x, y, z, r]) => [
    mesh.skeleton.getBoneByName(id),
    new T.Vector3(x, y, z),
    new T.Sphere(new T.Vector3(), r),
  ]);
  function pet(x, y) {
    cast(x, y);
    if (
      proxies.some(([bone, v, s]) => {
        s.center.copy(v).applyMatrix4(bone.matrixWorld);
        return ray.ray.intersectsSphere(s);
      })
    ) {
      pause(false);
      motion.respond(camera.position.x >= 0 ? 1 : -1);
    }
  }
  canvas.onpointerup = (e) => {
    if (!moved && e.button === 0) pet(e.clientX, e.clientY);
    pointers.delete(e.pointerId);
  };
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => pointers.delete(e.pointerId);
  canvas.ondblclick = (e) => {
    setSpin(false);
    if (distance < 4.9) reset();
    else zoom(0.47, e.clientX, e.clientY);
  };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || $('aboutDialog').open) return;
    if (e.key === 'Escape') {
      showRates(false);
      document.body.classList.remove('clean');
      return;
    }
    if (
      e.key === ' ' &&
      document.activeElement.tagName === 'BUTTON' &&
      document.activeElement.matches(':focus-visible')
    )
      return;
    switch (e.key.toLowerCase()) {
      case ' ':
        pause(!ui.paused);
        break;
      case 'h':
        document.body.classList.toggle('clean');
        showRates(false);
        canvas.focus();
        break;
      case 'r':
        reset();
        break;
      case 'arrowright':
        setSpin(false);
        yaw += 0.13;
        break;
      case 'arrowleft':
        setSpin(false);
        yaw -= 0.13;
        break;
      case 'arrowup':
        pitch += 0.09;
        break;
      case 'arrowdown':
        pitch -= 0.09;
        break;
      case '=':
      case '+':
        zoom(0.85);
        break;
      case '-':
        zoom(1 / 0.85);
        break;
      case '1':
      case '2':
      case '3':
      case '4':
        setGait(Number(e.key) - 1);
        break;
      default:
        return;
    }
    e.preventDefault();
  });
  ui.update = (dt) => {
    if (spin) yaw += dt * 0.23;
    target.x = clamp(target.x, -0.74, 0.74);
    target.z = clamp(target.z, -1.34, 1.34);
    target.y = clamp(target.y, 0.13, 2.065);
    pitch = clamp(pitch, -0.14, 1.28);
    const k = 1 - Math.exp(-dt * 13);
    center.lerp(target, k);
    angle = lerp(angle, yaw, k);
    elevation = lerp(elevation, pitch, k);
    radius = lerp(radius, distance, k);
    const ratio = innerWidth / innerHeight;
    const clearanceGoal = motion.gait === 3 ? 0.058 : motion.gait ? 0.032 : 0;
    clearance = lerp(clearance, clearanceGoal, 1 - Math.exp(-dt * 5));
    let effective =
      radius *
      (1 + clearance + 0.15 * Math.sin(Math.max(0, elevation) * 2) ** 2 + 0.075 * Math.sin(angle) ** 4);
    if (innerHeight >= 550 && innerWidth > 700) {
      effective *= 1 + 0.065 * clamp((880 - innerHeight) / 160, 0, 1);
    }
    if (ratio < 0.8) effective *= 1 + 0.11 * clamp((0.8 - ratio) / 0.35, 0, 1);
    if (innerHeight < 550 && ratio > 1) effective *= 1.1;
    if (innerWidth <= 700 && innerHeight >= 550 && ratio > 0.66) {
      effective *= 1 + 0.18 * clamp((ratio - 0.66) / 0.22, 0, 1);
    }
    // Keep a close orbit outside the body when focusing on either end of the horse.
    const direction = dir.set(
      Math.cos(angle) * Math.cos(elevation),
      Math.sin(elevation),
      Math.sin(angle) * Math.cos(elevation),
    );
    const axial = direction.dot(hit.copy(origin).sub(center));
    if (axial > 0) effective = Math.max(effective, axial + 1.35);
    const r = Math.cos(elevation) * effective;
    camera.position
      .set(r * Math.cos(angle), effective * Math.sin(elevation), r * Math.sin(angle))
      .add(center);
    camera.position.y = Math.max(0.31, camera.position.y);
    camera.lookAt(center);
    // Leave room for the leading hoof above the controls on elevated front views.
    const lift =
      T.MathUtils.smoothstep(elevation, 0.04, 0.31) *
      (1 - T.MathUtils.smoothstep(elevation, 0.85, 1.25));
    camera.rotateX(-0.021 * lift * clamp((radius - 4) / 2, 0, 1) * Math.sin(angle) ** 2);
    $('closer').disabled = distance <= 1.32;
    $('further').disabled = distance >= 9.6;
    return (
      spin ||
      Math.abs(angle - yaw) +
        Math.abs(elevation - pitch) +
        Math.abs(distance - radius) +
        target.distanceTo(center) +
        Math.abs(clearance - clearanceGoal) >
        0.0001
    );
  };
  return ui;
}
