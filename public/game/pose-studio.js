(() => {
  'use strict';

  const W = 144, H = 104, SCALE = 10, ORIGIN_X = 72, ORIGIN_Y = 47;
  const FPS = 24, LAST = 2 * FPS, DEG = 180 / Math.PI;
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const time = (frame) => (frame / FPS).toFixed(2);
  const label = (id) => id.replace(/^[a-z]/, (first) => first.toUpperCase())
    .replace(/L$/, ' · Left').replace(/R$/, ' · Right');

  window.createPoseStudio = function createPoseStudio({ dialog, parts, joints, draw, activeCharacter }) {
    dialog.setAttribute('aria-labelledby', 'pose-studio-title');
    dialog.innerHTML = `
      <div class="studio-shell">
        <header class="studio-header">
          <div>
            <p class="studio-kicker">Character editor</p>
            <h2 id="pose-studio-title">Pose Studio</h2>
            <p data-pose="character"></p>
          </div>
          <button type="button" class="studio-button" data-pose="close">Close</button>
        </header>
        <div class="studio-body">
          <div class="studio-viewport">
            <canvas class="pose-preview" width="144" height="104" role="img"
              aria-label="Pixel character pose preview" aria-describedby="pose-viewport-note"
              style="display:block;width:100%;height:auto;image-rendering:pixelated;touch-action:none"></canvas>
            <p id="pose-viewport-note" class="pose-viewport-note">Drag the stage to move the torso. Pick a joint marker, then drag its square handle to rotate.</p>
          </div>
          <section class="studio-inspector" aria-labelledby="pose-inspector-title">
            <h3 id="pose-inspector-title" class="pose-control-heading">Joint inspector</h3>
            <div class="studio-controls">
              <label class="pose-field">Joint <select data-pose="joint" autofocus></select></label>
              <label class="pose-field">Rotation <span data-pose="angle-value" aria-hidden="true"></span>
                <input type="range" data-pose="angle" step="any">
              </label>
              <label class="pose-field">Torso X <span data-pose="x-value" aria-hidden="true"></span>
                <input type="range" data-pose="x" min="-3" max="3" step="0.05">
              </label>
              <label class="pose-field">Torso Y <span data-pose="y-value" aria-hidden="true"></span>
                <input type="range" data-pose="y" min="-2" max="2" step="0.05">
              </label>
              <label class="pose-field">Torso tilt <span data-pose="tilt-value" aria-hidden="true"></span>
                <input type="range" data-pose="tilt" min="-180" max="180" step="1">
              </label>
              <button type="button" class="studio-button" data-pose="reset">Rest pose</button>
            </div>
          </section>
        </div>
        <section class="studio-timeline" aria-labelledby="pose-timeline-title">
          <h3 id="pose-timeline-title" class="pose-control-heading">Timeline</h3>
          <div class="pose-transport">
            <button type="button" class="studio-button" data-pose="play">Play</button>
            <label><input type="checkbox" data-pose="loop" checked> Loop</label>
          </div>
          <label class="pose-field">Playhead <span class="pose-time" data-pose="time" aria-hidden="true"></span>
            <input type="range" data-pose="scrub" min="0" max="48" step="1" value="0">
          </label>
          <div class="pose-key-list" data-pose="keys" role="group" aria-label="Keyframes"></div>
          <div class="pose-transport">
            <button type="button" class="studio-button" data-pose="add">Add key</button>
            <button type="button" class="studio-button" data-pose="remove">Remove key</button>
          </div>
          <p>Edits automatically add or update a key at the playhead. Save to keep this character’s keys on this device.</p>
        </section>
        <footer class="studio-actions">
          <button type="button" class="studio-button studio-button--primary" data-pose="save">Save on this device</button>
          <p class="studio-status" data-pose="status" role="status"></p>
        </footer>
      </div>`;

    const get = (name) => dialog.querySelector(`[data-pose="${name}"]`);
    const canvas = dialog.querySelector('.pose-preview');
    const ctx = canvas.getContext('2d', { alpha: false });
    const image = ctx.createImageData(W, H);
    const pixels = new Uint32Array(image.data.buffer);
    const backdrop = new Uint32Array(W * H);
    const jointIndex = new Map(joints.map((j, i) => [j.id, i]));
    const children = new Set(joints.map((j) => j.b));
    const roots = Object.keys(parts).filter((id) => !children.has(id));
    const sessions = new Map();
    const keyButtons = new Map();
    const scrub = get('scrub'), select = get('joint'), angle = get('angle');
    const xInput = get('x'), yInput = get('y'), tilt = get('tilt'), loop = get('loop');
    const playButton = get('play'), add = get('add'), remove = get('remove');
    const status = get('status');
    let session, characterKey, textures, pose, handles, rotateHandle;
    let frame = 0, selected = 0, playback = null, drag = null;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const grid = (x - ORIGIN_X) % SCALE === 0 || (y - ORIGIN_Y) % SCALE === 0;
        backdrop[y * W + x] = grid ? 0xff352b24 : 0xff271e19;
        if (x === ORIGIN_X || y === ORIGIN_Y) {
          backdrop[y * W + x] = 0xff46392e;
        }
      }
    }
    joints.forEach((joint, i) => {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = label(joint.id);
      select.append(option);
    });
    select.disabled = joints.length === 0;
    angle.disabled = joints.length === 0;

    function rest() {
      return { x: 0, y: 0, tilt: 0, angles: joints.map((joint) => clamp(0, joint.lo, joint.hi)) };
    }

    function initial() {
      const wave = rest();
      const setAngle = (id, value) => {
        const i = jointIndex.get(id);
        if (i !== undefined) {
          wave.angles[i] = clamp(value, joints[i].lo, joints[i].hi);
        }
      };
      setAngle('shoulderR', 2.32);
      setAngle('elbowR', 0.54);
      setAngle('shoulderL', 0.26);
      setAngle('neck', -0.14);
      return [{ frame: 0, pose: rest() }, { frame: LAST / 2, pose: wave }, { frame: LAST, pose: rest() }];
    }

    function storageKey() {
      return `ragdoll.pose-studio.v1.${characterKey}`;
    }

    function load() {
      const fallback = { keys: initial(), loop: true, dirty: false, saved: false };
      try {
        const data = JSON.parse(window.localStorage.getItem(storageKey()));
        if (!Array.isArray(data?.keys) || data.keys.length === 0 || data.keys.length > LAST + 1) {
          return fallback;
        }
        const frames = new Set();
        for (const key of data.keys) {
          const p = key?.pose;
          if (!Number.isInteger(key?.frame) || key.frame < 0 || key.frame > LAST || frames.has(key.frame)
            || !Number.isFinite(p?.x) || Math.abs(p.x) > 3 || !Number.isFinite(p?.y) || Math.abs(p.y) > 2
            || (p.tilt !== undefined && (!Number.isFinite(p.tilt) || Math.abs(p.tilt) > Math.PI))
            || !Array.isArray(p.angles) || p.angles.length !== joints.length
            || !p.angles.every((value, i) => Number.isFinite(value) && value >= joints[i].lo && value <= joints[i].hi)) {
            return fallback;
          }
          p.tilt ??= 0;
          frames.add(key.frame);
        }
        return { keys: data.keys.sort((a, b) => a.frame - b.frame), loop: data.loop !== false, dirty: false, saved: true };
      } catch {
        return fallback;
      }
    }

    function sample(at) {
      const right = session.keys.findIndex((key) => key.frame >= at);
      if (right === -1) {
        return session.keys[session.keys.length - 1].pose;
      }
      const b = session.keys[right];
      if (right === 0 || at === b.frame) {
        return b.pose;
      }
      const a = session.keys[right - 1];
      const t = (at - a.frame) / (b.frame - a.frame);
      return { x: mix(a.pose.x, b.pose.x, t), y: mix(a.pose.y, b.pose.y, t),
        tilt: mix(a.pose.tilt, b.pose.tilt, t), angles: a.pose.angles.map((value, i) => mix(value, b.pose.angles[i], t)) };
    }

    function forward(p) {
      const rig = Object.create(null);
      const anchors = [];
      const rootCos = Math.cos(p.tilt), rootSin = Math.sin(p.tilt);
      for (const id of roots) {
        const { x, y } = parts[id];
        rig[id] = { x: p.x + x * rootCos - y * rootSin, y: p.y + x * rootSin + y * rootCos, angle: p.tilt };
      }
      // Transform the parent-local anchor, then locate the rotated child around it.
      joints.forEach((j, i) => {
        const a = rig[j.a];
        const ax = j.x - parts[j.a].x, ay = j.y - parts[j.a].y;
        const c = Math.cos(a.angle), s = Math.sin(a.angle);
        const x = a.x + ax * c - ay * s, y = a.y + ax * s + ay * c;
        const rotation = a.angle + p.angles[i];
        const bx = parts[j.b].x - j.x, by = parts[j.b].y - j.y;
        const bc = Math.cos(rotation), bs = Math.sin(rotation);
        rig[j.b] = { x: x + bx * bc - by * bs, y: y + bx * bs + by * bc, angle: rotation };
        anchors.push({ x: ORIGIN_X + x * SCALE, y: ORIGIN_Y - y * SCALE });
      });
      return { rig, anchors };
    }

    function put(x, y, color) {
      if (x >= 0 && x < W && y >= 0 && y < H) {
        const index = y * W + x;
        const alpha = color >>> 24;
        if (alpha === 255) {
          pixels[index] = color;
        } else if (alpha !== 0) {
          const bg = pixels[index], t = alpha / 255;
          pixels[index] = 0xff000000
            | (Math.round(mix(bg >>> 16 & 255, color >>> 16 & 255, t)) << 16)
            | (Math.round(mix(bg >>> 8 & 255, color >>> 8 & 255, t)) << 8)
            | Math.round(mix(bg & 255, color & 255, t));
        }
      }
    }

    function sprite(id, transform) {
      const def = parts[id], tex = textures[id];
      if (!tex || tex.length !== def.w * def.h) {
        return;
      }
      const cx = ORIGIN_X + transform.x * SCALE, cy = ORIGIN_Y - transform.y * SCALE;
      const hw = def.hw * SCALE, hh = def.hh * SCALE;
      const c = Math.cos(transform.angle), s = Math.sin(transform.angle);
      const rx = hw * Math.abs(c) + hh * Math.abs(s), ry = hw * Math.abs(s) + hh * Math.abs(c);
      // Inverse-map destination pixel centers; no subpixel filtering on rotation.
      for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(H, cy + ry); y++) {
        for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(W, cx + rx); x++) {
          const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
          const u = Math.floor((dx * c - dy * s + hw) * def.w / (2 * hw));
          const v = Math.floor((dx * s + dy * c + hh) * def.h / (2 * hh));
          if (u >= 0 && u < def.w && v >= 0 && v < def.h) {
            put(x, y, tex[v * def.w + u]);
          }
        }
      }
    }

    function cap(anchor, joint) {
      const def = parts[joint.b], tex = textures[joint.b];
      const fill = tex?.[Math.floor(def.h / 2) * def.w + Math.floor(def.w / 2)] || 0xff78818a;
      const edge = tex?.[Math.floor(def.h / 2) * def.w] || 0xff323236;
      const cx = Math.round(anchor.x), cy = Math.round(anchor.y);
      for (let y = -5; y <= 5; y++) {
        for (let x = -5; x <= 5; x++) {
          const radius = x * x + y * y;
          if (radius <= 25) {
            put(cx + x, cy + y, radius > 16 ? edge : fill);
          }
        }
      }
    }

    function square(point, radius, color) {
      const x = Math.round(point.x), y = Math.round(point.y);
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          put(x + dx, y + dy, color);
        }
      }
    }

    function render() {
      const { rig, anchors } = forward(pose);
      handles = anchors;
      rotateHandle = null;
      pixels.set(backdrop);
      for (const item of draw) {
        if (item.part && rig[item.part]) {
          sprite(item.part, rig[item.part]);
        } else if (item.cap && jointIndex.has(item.cap)) {
          const i = jointIndex.get(item.cap);
          cap(anchors[i], joints[i]);
        }
      }
      if (playback === null && anchors[selected]) {
        const anchor = anchors[selected], joint = joints[selected], child = rig[joint.b];
        const phase = child.angle + Math.atan2(parts[joint.b].y - joint.y, parts[joint.b].x - joint.x) + Math.PI / 4;
        const stepX = Math.cos(phase), stepY = -Math.sin(phase);
        rotateHandle = { x: anchor.x + 12 * stepX, y: anchor.y + 12 * stepY };
        for (let d = 3; d < 12; d += 2) {
          put(Math.round(anchor.x + d * stepX), Math.round(anchor.y + d * stepY), 0xff8bdbff);
        }
        for (const marker of anchors) {
          square(marker, 1, 0xff302f2a);
          square(marker, 0, 0xffc4b79e);
        }
        square(anchor, 2, 0xff302f2a);
        square(anchor, 1, 0xff8bdbff);
        square(rotateHandle, 2, 0xff302f2a);
        square(rotateHandle, 1, 0xff8bdbff);
      }
      ctx.putImageData(image, 0, 0);
    }

    function setStatus(message) {
      if (status.textContent !== message) {
        status.textContent = message;
      }
    }

    function syncKeys() {
      const list = get('keys');
      const times = new Set(session.keys.map((key) => key.frame));
      for (const [at, button] of keyButtons) {
        if (!times.has(at)) {
          button.remove();
          keyButtons.delete(at);
        }
      }
      session.keys.forEach(({ frame: at }, index) => {
        if (!keyButtons.has(at)) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'studio-button pose-key';
          button.textContent = `${time(at)} s`;
          button.setAttribute('aria-label', `Key at ${time(at)} seconds`);
          button.addEventListener('click', () => {
            seek(at);
            if (session.dirty) {
              setStatus('Unsaved changes are kept in this session.');
            }
          });
          list.insertBefore(button, list.children[index] ?? null);
          keyButtons.set(at, button);
        }
      });
    }

    function refresh() {
      pose = sample(frame);
      scrub.value = String(frame);
      get('time').textContent = `${time(frame)} / ${time(LAST)} s`;
      const keyed = keyButtons.has(frame);
      scrub.setAttribute('aria-valuetext', `${time(frame)} seconds${keyed ? ', keyed' : ''}`);
      for (const [at, button] of keyButtons) {
        button.setAttribute('aria-current', at === frame ? 'true' : 'false');
      }
      add.disabled = keyed;
      remove.disabled = !keyed || session.keys.length <= 1;
      xInput.value = String(pose.x);
      yInput.value = String(pose.y);
      get('x-value').textContent = pose.x.toFixed(2);
      get('y-value').textContent = pose.y.toFixed(2);
      const tiltDegrees = Math.round(pose.tilt * DEG);
      tilt.value = String(tiltDegrees);
      get('tilt-value').textContent = `${tiltDegrees}°`;
      tilt.setAttribute('aria-valuetext', `${tiltDegrees} degrees`);
      if (joints[selected]) {
        angle.min = String(joints[selected].lo * DEG);
        angle.max = String(joints[selected].hi * DEG);
        angle.value = String(pose.angles[selected] * DEG);
        const readout = Math.round(pose.angles[selected] * DEG);
        get('angle-value').textContent = `${readout}°`;
        angle.setAttribute('aria-valuetext', `${readout} degrees`);
      }
      render();
    }

    function stop() {
      if (playback !== null) {
        window.cancelAnimationFrame(playback.raf);
        playback = null;
        playButton.textContent = 'Play';
      }
    }

    function seek(at) {
      stop();
      endDrag();
      frame = at;
      refresh();
    }

    function edit(next) {
      stop();
      const keyed = keyButtons.has(frame);
      const entry = session.keys.find((key) => key.frame === frame);
      if (entry) {
        entry.pose = next;
      } else {
        session.keys.push({ frame, pose: next });
        session.keys.sort((a, b) => a.frame - b.frame);
        syncKeys();
      }
      session.dirty = true;
      refresh();
      setStatus(`Key ${keyed ? 'updated' : 'added'} at ${time(frame)} s. Not saved to this device.`);
    }

    function rotate(value) {
      const joint = joints[selected];
      if (joint) {
        const angles = pose.angles.slice();
        angles[selected] = clamp(value, joint.lo, joint.hi);
        edit({ ...pose, angles });
      }
    }

    function play() {
      if (playback !== null) {
        stop();
        refresh();
        return;
      }
      endDrag();
      const from = frame === LAST ? 0 : frame;
      const start = window.performance.now();
      playback = { raf: 0 };
      playButton.textContent = 'Pause';
      frame = from;
      refresh();
      const tick = (now) => {
        if (playback === null) {
          return;
        }
        if (!dialog.open) {
          stop();
          return;
        }
        const elapsed = from + Math.max(0, Math.floor((now - start) * FPS / 1000));
        if (elapsed >= LAST && !loop.checked) {
          seek(LAST);
          return;
        }
        const next = elapsed % LAST;
        if (next !== frame) {
          frame = next;
          refresh();
        }
        playback.raf = window.requestAnimationFrame(tick);
      };
      playback.raf = window.requestAnimationFrame(tick);
    }

    function position(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left - canvas.clientLeft) * W / canvas.clientWidth,
        y: (event.clientY - rect.top - canvas.clientTop) * H / canvas.clientHeight,
      };
    }

    function endDrag() {
      if (drag !== null) {
        const { id } = drag;
        drag = null;
        if (canvas.hasPointerCapture(id)) {
          canvas.releasePointerCapture(id);
        }
      }
    }

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || drag !== null) {
        return;
      }
      stop();
      refresh();
      const point = position(event);
      const radius = event.pointerType === 'touch' ? 6 : 4;
      const distance = (marker) => Math.hypot(point.x - marker.x, point.y - marker.y);
      if (rotateHandle !== null && distance(rotateHandle) <= radius) {
        const anchor = handles[selected];
        drag = { id: event.pointerId, anchor, phase: Math.atan2(anchor.y - point.y, point.x - anchor.x) };
      } else {
        let hit = -1, nearest = radius;
        handles.forEach((marker, i) => {
          const dist = distance(marker);
          if (dist < nearest) {
            hit = i;
            nearest = dist;
          }
        });
        if (hit !== -1) {
          selected = hit;
          select.value = String(hit);
          refresh();
          return;
        }
        drag = { id: event.pointerId, point, x: pose.x, y: pose.y };
      }
      canvas.setPointerCapture(event.pointerId);
    });

    canvas.addEventListener('pointermove', (event) => {
      if (drag === null || drag.id !== event.pointerId) {
        return;
      }
      const point = position(event);
      if (drag.anchor) {
        const dx = point.x - drag.anchor.x, dy = drag.anchor.y - point.y;
        if (Math.hypot(dx, dy) >= 2) {
          const phase = Math.atan2(dy, dx), delta = phase - drag.phase;
          drag.phase = phase;
          rotate(pose.angles[selected] + Math.atan2(Math.sin(delta), Math.cos(delta)));
        }
      } else {
        const x = clamp(Math.round((drag.x + (point.x - drag.point.x) / SCALE) * 20) / 20, -3, 3);
        const y = clamp(Math.round((drag.y - (point.y - drag.point.y) / SCALE) * 20) / 20, -2, 2);
        if (x !== pose.x || y !== pose.y) {
          edit({ ...pose, x, y });
        }
      }
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, (event) => {
        if (drag?.id === event.pointerId) {
          endDrag();
        }
      });
    }
    select.addEventListener('change', () => {
      endDrag();
      selected = Number(select.value);
      refresh();
    });
    angle.addEventListener('input', () => rotate(Number(angle.value) / DEG));
    xInput.addEventListener('input', () => edit({ ...pose, x: Number(xInput.value) }));
    yInput.addEventListener('input', () => edit({ ...pose, y: Number(yInput.value) }));
    tilt.addEventListener('input', () => edit({ ...pose, tilt: Number(tilt.value) / DEG }));
    get('reset').addEventListener('click', () => edit(rest()));
    scrub.addEventListener('input', () => seek(Number(scrub.value)));
    playButton.addEventListener('click', play);
    loop.addEventListener('change', () => {
      session.loop = loop.checked;
      session.dirty = true;
      setStatus('Loop setting changed. Not saved to this device.');
    });
    add.addEventListener('click', () => {
      edit(pose);
      scrub.focus();
    });
    remove.addEventListener('click', () => {
      stop();
      if (!keyButtons.has(frame) || session.keys.length <= 1) {
        refresh();
        return;
      }
      session.keys = session.keys.filter((key) => key.frame !== frame);
      session.dirty = true;
      syncKeys();
      refresh();
      setStatus(`Key removed at ${time(frame)} s. Not saved to this device.`);
      scrub.focus();
    });
    get('save').addEventListener('click', () => {
      try {
        window.localStorage.setItem(storageKey(), JSON.stringify({ keys: session.keys, loop: session.loop }));
        session.dirty = false;
        session.saved = true;
        setStatus('Saved on this device.');
      } catch {
        setStatus('Could not save on this device. Changes are kept in this session.');
      }
    });
    get('close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      if (!dialog.open) {
        stop();
        endDrag();
      }
    });

    return {
      open() {
        if (dialog.open) {
          return;
        }
        stop();
        endDrag();
        const character = activeCharacter();
        characterKey = character.key;
        textures = character.textures;
        get('character').textContent = character.name;
        if (!sessions.has(characterKey)) {
          sessions.set(characterKey, load());
        }
        session = sessions.get(characterKey);
        loop.checked = session.loop;
        selected = jointIndex.get('shoulderR') ?? 0;
        select.value = String(selected);
        frame = 0;
        syncKeys();
        refresh();
        setStatus(session.dirty ? 'Unsaved changes are kept in this session.'
          : session.saved ? 'Loaded saved poses.' : 'Ready to pose.');
        dialog.showModal();
      },
    };
  };
})();
