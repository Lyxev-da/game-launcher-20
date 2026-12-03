(function () {
  'use strict';

  const STORAGE_KEY = 'ragdoll-noob-workshop';
  const NAME_LIMIT = 24;
  const LINE_LIMIT = 64;
  const PARTS = { head: 'Head', torso: 'Torso', arms: 'Arms', legs: 'Legs' };
  const TRIGGERS = {
    spawn: 'On spawn',
    grab: 'When grabbed',
    toss: 'When tossed',
    light: 'On a light hit',
    heavy: 'On a heavy hit',
    idle: 'While idle',
    bounce: 'On a bounce',
  };
  // Match the existing game variants' health and damage reduction.
  const PRESET_STATS = {
    normal: [100, 0],
    armored: [200, 50],
    cyber: [140, 20],
    ninja: [90, 30],
    slime: [130, 45],
    magma: [150, 35],
    ghost: [80, 55],
  };

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function cleanText(text, limit) {
    return Array.from(text.replace(/\s+/gu, ' ').replace(/[<>\u0000-\u001f\u007f-\u009f؜‎‏‪-‮⁦-⁩]/gu, '')
      .replace(/ +/g, ' ').trim()).slice(0, limit).join('').trimEnd();
  }

  function appendOption(select, value, label) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.append(option);
  }

  function createField(container, labelText, control) {
    const label = document.createElement('label');
    label.className = 'workshop-field';
    const caption = document.createElement('span');
    caption.textContent = labelText;
    label.append(caption, control);
    container.append(label);
    return control;
  }

  window.createNoobWorkshop = function ({ dialog, presets, renderPreview, deploy, previewVoice }) {
    const styles = new Map();
    if (Array.isArray(presets)) {
      for (const preset of presets) {
        if (isRecord(preset) && typeof preset.key === 'string' &&
            typeof preset.name === 'string' && Object.hasOwn(PRESET_STATS, preset.key)) {
          styles.set(preset.key, cleanText(preset.name, 48) || preset.key);
        }
      }
    }
    if (styles.size === 0) {
      styles.set('normal', 'Normal Noob');
    }
    const defaultStyle = styles.has('normal') ? 'normal' : styles.keys().next().value;

    function createDefault() {
      return {
        name: 'Custom Noob',
        appearance: Object.fromEntries(Object.keys(PARTS).map((part) => [part, defaultStyle])),
        maxHp: 100,
        defense: 0,
        voice: defaultStyle,
        pitch: 1,
        lines: {},
      };
    }

    function validateSaved(value) {
      if (!isRecord(value) || typeof value.name !== 'string' ||
          !isRecord(value.appearance) || !isRecord(value.lines) ||
          !Number.isInteger(value.maxHp) || value.maxHp < 25 || value.maxHp > 500 ||
          !Number.isInteger(value.defense) || value.defense < 0 || value.defense > 60 ||
          (!styles.has(value.voice) && value.voice !== 'quiet') ||
          !Number.isFinite(value.pitch) || value.pitch < 0.65 || value.pitch > 1.45) {
        return null;
      }
      const config = createDefault();
      config.name = cleanText(value.name, NAME_LIMIT) || config.name;
      for (const part of Object.keys(PARTS)) {
        if (!styles.has(value.appearance[part])) {
          return null;
        }
        config.appearance[part] = value.appearance[part];
      }
      for (const trigger of Object.keys(TRIGGERS)) {
        if (Object.hasOwn(value.lines, trigger)) {
          if (typeof value.lines[trigger] !== 'string') {
            return null;
          }
          const text = cleanText(value.lines[trigger], LINE_LIMIT);
          if (text !== '') {
            config.lines[trigger] = text;
          }
        }
      }
      config.maxHp = value.maxHp;
      config.defense = value.defense;
      config.voice = value.voice;
      config.pitch = value.pitch;
      return config;
    }

    let saved = null;
    let savedForSessionOnly = false;
    try {
      saved = validateSaved(JSON.parse(window.localStorage.getItem(STORAGE_KEY)));
    } catch {
      // Storage can be unavailable or contain invalid JSON.
    }

    function getSaved() {
      return saved === null ? null : {
        ...saved,
        appearance: { ...saved.appearance },
        lines: { ...saved.lines },
      };
    }

    // Only this literal is parsed as HTML; names and lines are always written as text.
    dialog.innerHTML = `
      <form class="studio-shell workshop-shell">
        <header class="studio-header">
          <div>
            <p class="studio-kicker">Character Studio</p>
            <h2 id="noob-workshop-title">Noob Workshop</h2>
          </div>
          <button class="studio-button" type="button" data-workshop-close aria-label="Close Noob Workshop">Close</button>
        </header>
        <div class="studio-body">
          <section class="studio-viewport workshop-viewport" aria-label="Character preview">
            <canvas class="workshop-canvas" width="320" height="240" role="img" aria-label="Custom noob preview">Custom noob preview</canvas>
            <p class="workshop-bubble" hidden></p>
            <div class="studio-controls workshop-preview-controls">
              <label class="workshop-field"><span>Preview bubble</span><select name="previewTrigger"></select></label>
              <button class="studio-button" type="button" data-workshop-voice>Test voice</button>
            </div>
          </section>
          <div class="studio-inspector workshop-inspector">
            <fieldset class="studio-controls workshop-fields workshop-slots">
              <legend>Workshop slots</legend>
              <button class="studio-button" type="button" data-workshop-default>Start from defaults</button>
              <button class="studio-button" type="button" data-workshop-saved disabled>Saved slot: empty</button>
            </fieldset>
            <fieldset class="studio-controls workshop-fields">
              <legend>Appearance</legend>
              <label class="workshop-field"><span>Name</span><input name="noobName" type="text" maxlength="24" placeholder="Custom Noob" autocomplete="off" /></label>
              <label class="workshop-field"><span>Apply preset</span><select name="applyPreset" aria-describedby="noob-workshop-preset-help"></select></label>
              <p class="workshop-hint" id="noob-workshop-preset-help">Sets all parts, stats and voice. Keeps your name and bubble lines.</p>
              <div class="workshop-parts"></div>
            </fieldset>
            <fieldset class="studio-controls workshop-fields">
              <legend>Stats</legend>
              <label class="workshop-field"><span>Max health</span><input name="maxHp" type="number" required min="25" max="500" step="1" /></label>
              <label class="workshop-field"><span>Defense (%)</span><input name="defense" type="number" required min="0" max="60" step="1" /></label>
            </fieldset>
            <fieldset class="studio-controls workshop-fields">
              <legend>Voice</legend>
              <label class="workshop-field"><span>Voice preset</span><select name="voice"></select></label>
              <label class="workshop-field"><span>Pitch</span><input id="noob-workshop-pitch" name="pitch" type="range" min="0.65" max="1.45" step="any" /></label>
              <output class="workshop-pitch" for="noob-workshop-pitch" aria-live="off"></output>
              <p class="workshop-hint">Quiet silences grunts. Speech bubbles still appear.</p>
            </fieldset>
            <fieldset class="studio-controls workshop-fields">
              <legend>Speech bubbles</legend>
              <p class="workshop-hint" id="noob-workshop-lines-help">Blank lines use the voice preset's defaults, or Normal defaults for Quiet.</p>
              <div class="workshop-lines"></div>
            </fieldset>
          </div>
        </div>
        <footer class="studio-actions">
          <p class="studio-status" role="status"></p>
          <button class="studio-button studio-button--primary" type="submit">Save &amp; Spawn</button>
        </footer>
      </form>`;
    dialog.setAttribute('aria-labelledby', 'noob-workshop-title');

    const form = dialog.querySelector('form');
    const canvas = dialog.querySelector('canvas');
    const bubble = dialog.querySelector('.workshop-bubble');
    const status = dialog.querySelector('.studio-status');
    const savedButton = dialog.querySelector('[data-workshop-saved]');
    const nameInput = form.elements.namedItem('noobName');
    const hpInput = form.elements.namedItem('maxHp');
    const defenseInput = form.elements.namedItem('defense');
    const voiceInput = form.elements.namedItem('voice');
    const pitchInput = form.elements.namedItem('pitch');
    const pitchOutput = form.querySelector('output');
    const presetInput = form.elements.namedItem('applyPreset');
    const triggerInput = form.elements.namedItem('previewTrigger');
    const partInputs = {};
    const lineInputs = {};

    appendOption(presetInput, '', 'Choose a preset…');
    for (const [key, label] of styles) {
      appendOption(presetInput, key, label);
      appendOption(voiceInput, key, label);
    }
    appendOption(voiceInput, 'quiet', 'Quiet (no grunts)');

    const partsContainer = form.querySelector('.workshop-parts');
    for (const [part, label] of Object.entries(PARTS)) {
      const select = document.createElement('select');
      select.name = part;
      for (const [key, style] of styles) {
        appendOption(select, key, style);
      }
      partInputs[part] = createField(partsContainer, label, select);
    }
    const linesContainer = form.querySelector('.workshop-lines');
    for (const [trigger, label] of Object.entries(TRIGGERS)) {
      appendOption(triggerInput, trigger, label);
      const input = document.createElement('input');
      input.type = 'text';
      input.name = `line-${trigger}`;
      input.maxLength = LINE_LIMIT;
      input.placeholder = 'Use preset line';
      input.autocomplete = 'off';
      input.setAttribute('aria-describedby', 'noob-workshop-lines-help');
      lineInputs[trigger] = createField(linesContainer, label, input);
    }

    function readDraft() {
      const config = createDefault();
      config.name = cleanText(nameInput.value, NAME_LIMIT) || config.name;
      for (const [part, input] of Object.entries(partInputs)) {
        config.appearance[part] = input.value;
      }
      if (hpInput.validity.valid) {
        config.maxHp = hpInput.valueAsNumber;
      }
      if (defenseInput.validity.valid) {
        config.defense = defenseInput.valueAsNumber;
      }
      config.voice = voiceInput.value;
      config.pitch = pitchInput.valueAsNumber;
      for (const [trigger, input] of Object.entries(lineInputs)) {
        const line = cleanText(input.value, LINE_LIMIT);
        if (line !== '') {
          config.lines[trigger] = line;
        }
      }
      return config;
    }

    function writeDraft(config) {
      nameInput.value = config.name;
      for (const [part, input] of Object.entries(partInputs)) {
        input.value = config.appearance[part];
      }
      hpInput.value = String(config.maxHp);
      defenseInput.value = String(config.defense);
      voiceInput.value = config.voice;
      pitchInput.value = String(config.pitch);
      for (const [trigger, input] of Object.entries(lineInputs)) {
        input.value = config.lines[trigger] ?? '';
      }
    }

    function updateSavedSlot() {
      savedButton.disabled = saved === null;
      savedButton.textContent = saved === null ? 'Saved slot: empty' : `Load saved: ${saved.name}`;
    }

    function updatePreview() {
      const config = readDraft();
      const line = config.lines[triggerInput.value];
      bubble.textContent = line ?? '';
      bubble.hidden = line === undefined;
      pitchOutput.value = `${config.pitch.toFixed(2)}×`;
      renderPreview(canvas, config);
    }

    function open() {
      if (dialog.open) {
        return;
      }
      writeDraft(getSaved() ?? createDefault());
      updateSavedSlot();
      presetInput.value = '';
      triggerInput.value = 'spawn';
      status.textContent = savedForSessionOnly ? 'The saved slot is available for this session only.' : '';
      dialog.showModal();
      updatePreview();
    }

    form.querySelector('[data-workshop-close]').addEventListener('click', () => dialog.close());
    form.querySelector('[data-workshop-default]').addEventListener('click', () => {
      writeDraft(createDefault());
      updatePreview();
      status.textContent = 'Defaults loaded into the draft.';
    });
    savedButton.addEventListener('click', () => {
      const config = getSaved();
      if (config !== null) {
        writeDraft(config);
        updatePreview();
        status.textContent = 'Saved slot loaded into the draft.';
      }
    });
    presetInput.addEventListener('change', () => {
      const preset = presetInput.value;
      if (!styles.has(preset)) {
        return;
      }
      const config = readDraft();
      const [maxHp, defense] = PRESET_STATS[preset];
      for (const part of Object.keys(PARTS)) {
        config.appearance[part] = preset;
      }
      writeDraft({ ...config, maxHp, defense, voice: preset, pitch: 1 });
      presetInput.value = '';
      updatePreview();
      status.textContent = `${styles.get(preset)} applied to the draft.`;
    });
    form.addEventListener('input', (event) => {
      if (event.target !== presetInput) {
        for (const [trigger, input] of Object.entries(lineInputs)) {
          if (event.target === input) {
            triggerInput.value = trigger;
            break;
          }
        }
        updatePreview();
      }
    });
    form.querySelector('[data-workshop-voice]').addEventListener('click', () => {
      const config = readDraft();
      if (config.voice === 'quiet') {
        status.textContent = 'Quiet has no grunt sound.';
        return;
      }
      status.textContent = previewVoice(config) === false
        ? 'Voice preview is unavailable right now.'
        : 'Voice preview requested.';
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const config = validateSaved(readDraft());
      if (!form.reportValidity() || config === null) {
        return;
      }
      try {
        deploy({ ...config, appearance: { ...config.appearance }, lines: { ...config.lines } });
      } catch {
        status.textContent = 'Could not spawn your noob. Your draft is still here.';
        return;
      }
      saved = config;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
        savedForSessionOnly = false;
      } catch {
        savedForSessionOnly = true;
      }
      updateSavedSlot();
      dialog.close();
    });

    writeDraft(getSaved() ?? createDefault());
    updateSavedSlot();
    return { open, getSaved, createDefault };
  };
})();
