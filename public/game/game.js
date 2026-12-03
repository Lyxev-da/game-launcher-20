(() => {
  const P = planck;

  const PPS = 10;
  const STEP = 1 / 120;
  const GRAVITY = 130;
  const MAP_W = 120, MAP_TOP = 44, MAP_BOTTOM = -12;
  const MW = MAP_W * PPS, MH = (MAP_TOP - MAP_BOTTOM) * PPS;
  const SPAWN_X = 30;
  const STAND_HEIGHT = 2.98;
  const PROBE = 6;
  // Limbs are a hair narrower than they are drawn so side-by-side parts rest without grinding.
  const LIMB_INSET = 0.04;
  const MAX_BLOOD = 700;

  const stage = document.getElementById('stage');
  const canvas = document.getElementById('game');
  const hintBox = document.getElementById('hint');
  const hint = hintBox.querySelector('[data-ui-hint-text]') || hintBox;
  const voice = document.getElementById('voice');
  const soundBtn = document.getElementById('sound');
  const sidebar = document.getElementById('sidebar');
  const sidebarToggle = document.getElementById('sidebar-toggle');
  const ctx = canvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HINT_IDLE = hint.textContent;

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const abgr = (h) => (0xff000000 | (h & 0xff) << 16 | (h & 0xff00) | (h >> 16 & 0xff)) >>> 0;

  function mix(a, b, t) {
    const r = (a & 255) + ((b & 255) - (a & 255)) * t;
    const g = (a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * t;
    const bl = (a >> 16 & 255) + ((b >> 16 & 255) - (a >> 16 & 255)) * t;
    return (0xff000000 | (bl & 255) << 16 | (g & 255) << 8 | (r & 255)) >>> 0;
  }

  function hash(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16;

  const C = {
    ink: abgr(0x1b1d22),
    // Terrain debris shares the concrete and dust colors.
    stoneL: abgr(0x9ea5a4), dirtD: abgr(0x62594e),
    blood: abgr(0xc8202a), bloodD: abgr(0x8a1220), bloodL: abgr(0xe8454a),
    meat: abgr(0x7c101d), meatD: abgr(0x4a0812), meatO: abgr(0x30050b),
    bruise: abgr(0x9a5a8c), bruiseD: abgr(0x5a3470), scuff: abgr(0x2c2a33),
    bone: abgr(0xefe6c8), boneL: abgr(0xfffbe8), boneD: abgr(0xb8aa87), boneO: abgr(0x382820),
    shadow: abgr(0x14161c),
    // UI palette — mirrors the tokens and pixel frames in ui.css / public/game/ui/.
    paper: abgr(0xf3ebd8), paperL: abgr(0xfaf5e8), paperD: abgr(0xe6dcc4),
    paperHi: abgr(0xfffdf8), paperBevel: abgr(0xc4b496), paperPin: abgr(0xa9997b), paperInk: abgr(0x1e1914),
    uiPanel: abgr(0x272e38), uiPanelL: abgr(0x2e3642), uiPanelD: abgr(0x202630),
    uiPanelEdge: abgr(0x111419), uiPanelLine: abgr(0x475363),
    uiBevelHi: abgr(0x738398), uiBevelMid: abgr(0x3a4350), uiBevelLo: abgr(0x1a1f27),
    uiRivetHi: abgr(0xf0c75e), uiRivetMid: abgr(0xd69a31), uiRivetLo: abgr(0x8e6118),
    uiTextOnDark: abgr(0xf2ead7), uiAccent: abgr(0xd69a31),
    hudEmpty: abgr(0x1a1f27), hudEmptyL: abgr(0x242b35),
    hudGood: abgr(0x58ab5a), hudGoodL: abgr(0x8cdd7f), hudGoodD: abgr(0x387c3e),
    hudWarn: abgr(0xd99e32), hudWarnL: abgr(0xffe184), hudWarnD: abgr(0x9a6516),
    hudBad: abgr(0xc2382b), hudBadL: abgr(0xf27d72), hudBadD: abgr(0x7e1b14),
    armorO: abgr(0x192932), armorD: abgr(0x304753), armorM: abgr(0x637d88),
    armorL: abgr(0x9fbac1), armorHi: abgr(0xd5deda), armorGold: abgr(0xc89a49),
    // Cyber Noob palette
    cyberO: abgr(0x0f1620), cyberD: abgr(0x1e2b3c), cyberM: abgr(0x32455c),
    cyberL: abgr(0x5b7694), cyberHi: abgr(0x9db7d1),
    cyberCyan: abgr(0x00e5ff), cyberCyanL: abgr(0xb3ffff), cyberCyanD: abgr(0x007c99),
    // Ninja Noob palette
    ninjaO: abgr(0x0d0e15), ninjaD: abgr(0x1b1d2b), ninjaM: abgr(0x2a2f44),
    ninjaL: abgr(0x475070), ninjaWrap: abgr(0x7c849e),
    ninjaRed: abgr(0xc8202a), ninjaRedL: abgr(0xf05158), ninjaGold: abgr(0xf5cd30),
    // Slime Noob palette
    slimeO: abgr(0x164a1c), slimeD: abgr(0x28782d), slimeM: abgr(0x48be44),
    slimeL: abgr(0x88f266), slimeHi: abgr(0xe6ffd1),
    // Magma Noob palette
    magmaO: abgr(0x1a0e12), magmaD: abgr(0x331d21), magmaM: abgr(0x523135),
    magmaL: abgr(0x75494d), magmaRed: abgr(0xe64818), magmaGlow: abgr(0xffa424), magmaCore: abgr(0xfff099),
    // Ghost Noob palette
    ghostO: abgr(0x24425c), ghostD: abgr(0x5a95b3), ghostM: abgr(0x95d0e6),
    ghostL: abgr(0xc9f0ff), ghostHi: abgr(0xf0fcff), ghostEye: abgr(0x102536),
    // Smoke particles
    smokeL: abgr(0xdde3ec), smokeM: abgr(0x96a1b0), smokeD: abgr(0x505966),
    // Trampoline palette: springy red pad, bright orange accents, dark metallic frame/legs
    trampMat: abgr(0xd32f2f),
    trampMatL: abgr(0xf05545),
    trampMatD: abgr(0x9b0000),
    trampSpring: abgr(0xffca28),
    trampFrame: abgr(0x455a64),
    trampFrameL: abgr(0x718792),
    trampLeg: abgr(0x263238),
  };

  const TORN_PAD = 6;

  // ---------------------------------------------------------------- voice and sound data

  // Original 5x9 pixel font: rows 0-6 are cap height, rows 7-8 hold descenders.
  const FONT_SRC = {
    'A': '.###./#...#/#...#/#####/#...#/#...#/#...#',
    'B': '####./#...#/#...#/####./#...#/#...#/####.',
    'C': '.###./#...#/#..../#..../#..../#...#/.###.',
    'D': '####./#...#/#...#/#...#/#...#/#...#/####.',
    'E': '#####/#..../#..../####./#..../#..../#####',
    'F': '#####/#..../#..../####./#..../#..../#....',
    'G': '.###./#...#/#..../#.###/#...#/#...#/.###.',
    'H': '#...#/#...#/#...#/#####/#...#/#...#/#...#',
    'I': '###/.#./.#./.#./.#./.#./###',
    'J': '..###/...#./...#./...#./...#./#..#./.##..',
    'K': '#...#/#..#./#.#../##.../#.#../#..#./#...#',
    'L': '#..../#..../#..../#..../#..../#..../#####',
    'M': '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
    'N': '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
    'O': '.###./#...#/#...#/#...#/#...#/#...#/.###.',
    'P': '####./#...#/#...#/####./#..../#..../#....',
    'Q': '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
    'R': '####./#...#/#...#/####./#.#../#..#./#...#',
    'S': '.####/#..../#..../.###./....#/....#/####.',
    'T': '#####/..#../..#../..#../..#../..#../..#..',
    'U': '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
    'V': '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
    'W': '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#',
    'X': '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
    'Y': '#...#/#...#/.#.#./..#../..#../..#../..#..',
    'Z': '#####/....#/...#./..#../.#.../#..../#####',
    'a': '...../...../.###./....#/.####/#...#/.####',
    'b': '#..../#..../####./#...#/#...#/#...#/####.',
    'c': '...../...../.###./#..../#..../#..../.###.',
    'd': '....#/....#/.####/#...#/#...#/#...#/.####',
    'e': '...../...../.###./#...#/#####/#..../.###.',
    'f': '..##/.#../###./.#../.#../.#../.#..',
    'g': '...../...../.####/#...#/#...#/#...#/.####/....#/.###.',
    'h': '#..../#..../####./#...#/#...#/#...#/#...#',
    'i': '#/./#/#/#/#/#',
    'j': '..#/.../..#/..#/..#/..#/..#/#.#/.#.',
    'k': '#.../#.../#..#/#.#./##../#.#./#..#',
    'l': '#./#./#./#./#./#./.#',
    'm': '...../...../##.#./#.#.#/#.#.#/#.#.#/#.#.#',
    'n': '...../...../####./#...#/#...#/#...#/#...#',
    'o': '...../...../.###./#...#/#...#/#...#/.###.',
    'p': '...../...../####./#...#/#...#/#...#/####./#..../#....',
    'q': '...../...../.####/#...#/#...#/#...#/.####/....#/....#',
    'r': '..../..../#.##/##../#.../#.../#...',
    's': '...../...../.####/#..../.###./....#/####.',
    't': '.#../.#../###./.#../.#../.#../..##',
    'u': '...../...../#...#/#...#/#...#/#...#/.####',
    'v': '...../...../#...#/#...#/#...#/.#.#./..#..',
    'w': '...../...../#...#/#...#/#.#.#/#.#.#/.#.#.',
    'x': '...../...../#...#/.#.#./..#../.#.#./#...#',
    'y': '...../...../#...#/#...#/#...#/#...#/.####/....#/.###.',
    'z': '...../...../#####/...#./..#../.#.../#####',
    '0': '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
    '1': '..#../.##../..#../..#../..#../..#../.###.',
    '2': '.###./#...#/....#/...#./..#../.#.../#####',
    '3': '####./....#/....#/.###./....#/....#/####.',
    '4': '...#./..##./.#.#./#..#./#####/...#./...#.',
    '5': '#####/#..../####./....#/....#/#...#/.###.',
    '6': '.###./#..../#..../####./#...#/#...#/.###.',
    '7': '#####/....#/...#./..#../..#../..#../..#..',
    '8': '.###./#...#/#...#/.###./#...#/#...#/.###.',
    '9': '.###./#...#/#...#/.####/....#/....#/.###.',
    '!': '#/#/#/#/#/./#',
    '?': '.###./#...#/....#/...#./..#../...../..#..',
    '.': '././././././#',
    ',': './././././.#/.#/#.',
    "'": '#/#/././././.',
    '-': '.../.../.../.../###/.../...',
    '_': '...../...../...../...../...../...../#####',
    ':': '././#/.//#/.',
    ' ': '.../.../.../.../.../.../...',
  };
  const FONT = {};
  for (const ch in FONT_SRC) {
    const rows = FONT_SRC[ch].split('/');
    const w = Math.max(...rows.map((r) => r.length));
    FONT[ch] = { w, rows: rows.map((r) => r.padEnd(w, '.')) };
  }
  const BUBBLE_PAD_X = 5, BUBBLE_PAD_Y = 3, BUBBLE_LINE = 10, BUBBLE_MAX_W = 104;

  const LINES = {
    grab: ['HEY!', 'LET GO!', 'WHOA!', 'PUT ME DOWN!', 'NOT AGAIN!'],
    drag: ['TOO HIGH!', 'PUT ME DOWN!', 'I HATE THIS!'],
    toss: ['WHEEE!', 'AAAAH!', 'OH NO-', 'INCOMING!'],
    light: ['OW', 'OOF', 'HEY!', 'MY BACK'],
    medium: ['OUCH!', 'OW!', 'THAT HURT!', 'MY RIBS!'],
    heavy: ['OWWW!', 'MY BONES!', 'I SEE STARS!', 'AAAH!'],
    arm: ['MY ARM!', 'NOT MY ARM!', 'I NEED THAT!'],
    leg: ['MY LEG!', 'NOT MY LEG!', 'I WAS USING THAT!'],
    skeleton: ['MY RIBS!', 'I CAN SEE MY BONES!', "THAT'S NOT NORMAL!"],
    stand: ["I'M FINE", "I'M OKAY", "THAT'S ALL?", 'STILL ALIVE!'],
    reset: ['AGAIN!', 'ONE MORE!', 'READY!', "LET'S GO!"],
    idle: ['DRAG ME!', 'HELLO?', 'ANYONE THERE?'],
    bounce: ['BOING!', 'WHEEE!', 'TO THE MOON!', 'UP WE GO!', 'SO HIGH!'],
  };

  // Every category is real recordings (see sfx/CREDITS.txt). peak = target peak level in dBFS before the
  // master gain, gap = minimum seconds between two plays of the same category.
  const SFX = {
    // Body contact, picked by impact force and surface.
    pat: { files: ['pat-0', 'pat-1', 'pat-2', 'pat-3', 'pat-4'], peak: -12, gap: 0.05 },
    thud: { files: ['thud-0', 'thud-1', 'thud-2'], peak: -10, gap: 0.06 },
    hard: { files: ['hard-0', 'hard-1', 'hard-2', 'hard-3', 'hard-4'], peak: -10, gap: 0.06 },
    slam: { files: ['slam-0', 'slam-1'], peak: -4, gap: 0.08 },
    slamHard: { files: ['slamHard-0', 'slamHard-1', 'slamHard-2'], peak: -4, gap: 0.08 },
    grass: { files: ['grass-0', 'grass-1', 'grass-2'], peak: -18, gap: 0.06 },
    wood: { files: ['wood-0', 'wood-1'], peak: -12, gap: 0.06 },
    // Torn limbs.
    tear: { files: ['tear-0', 'tear-1', 'tear-2'], peak: -7, gap: 0.08 },
    crack: { files: ['crack-0', 'crack-1', 'crack-2', 'crack-3', 'crack-4'], peak: -8, gap: 0.05 },
    crunch: { files: ['crunch-0', 'crunch-1'], peak: -8, gap: 0.08 },
    // Movement.
    cloth: { files: ['cloth-0', 'cloth-1', 'cloth-2'], peak: -20, gap: 0.08 },
    swish: { files: ['swish-0', 'swish-1', 'swish-2'], peak: -15, gap: 0.1 },
    whoosh: { files: ['whoosh-0', 'whoosh-1', 'whoosh-2'], peak: -12, gap: 0.1 },
    click: { files: ['click-0'], peak: -18, gap: 0.05 },
    // One voice actor; he only makes a sound when it hurts.
    gruntLight: { files: ['gruntLight-0', 'gruntLight-1', 'gruntLight-2', 'gruntLight-3'], peak: -11, gap: 0.2 },
    grunt: { files: ['grunt-0', 'grunt-1', 'grunt-2', 'grunt-3', 'grunt-4'], peak: -9, gap: 0.2 },
    gruntHeavy: { files: ['gruntHeavy-0', 'gruntHeavy-1'], peak: -7, gap: 0.2 },
    scream: { files: ['scream-0'], peak: -6, gap: 0.3 },
  };

  // ---------------------------------------------------------------- character art

  const RAMP = {
    skin: { l: abgr(0xffe36e), m: abgr(0xf5cd30), d: abgr(0xcf9d1c), o: abgr(0x6b4a0f) },
    shirt: { l: abgr(0x3a93d6), m: abgr(0x0d69ac), d: abgr(0x0a4b82), o: abgr(0x062c4f) },
    pants: { l: abgr(0xc3d96a), m: abgr(0xa4bd47), d: abgr(0x76922b), o: abgr(0x3d4f12) },
  };

  function shaded(w, h, ramp, topRows, bottomRows) {
    const d = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const fromRight = w - 1 - x;
        let c = ramp.m;
        if (y < topRows || x === 0) c = ramp.l;
        if (fromRight < 2 || (fromRight === 2 && (y & 1))) c = ramp.d;
        if (h - 1 - y < bottomRows) c = ramp.d;
        d[y * w + x] = c;
      }
    }
    return d;
  }

  const FACES = {
    happy: [[3, 4], [3, 5], [8, 4], [8, 5], [3, 8], [4, 9], [5, 9], [6, 9], [7, 9], [8, 8]],
    worried: [[3, 4], [3, 5], [8, 4], [8, 5], [3, 2], [2, 3], [8, 2], [9, 3], [4, 9], [5, 9], [6, 9], [7, 9]],
    hurt: [[2, 5], [3, 5], [4, 5], [8, 4], [8, 5], [3, 2], [2, 3], [8, 2], [9, 3], [3, 9], [4, 8], [5, 8], [6, 8], [7, 8], [8, 9]],
    dizzy: [[2, 3], [3, 4], [2, 5], [9, 3], [8, 4], [9, 5], [5, 8], [6, 8], [5, 9], [6, 9]],
    dead: [[2, 3], [4, 3], [3, 4], [2, 5], [4, 5], [7, 3], [9, 3], [8, 4], [7, 5], [9, 5], [4, 9], [5, 9], [6, 9], [7, 9]],
  };

  function headBase(face, mouthOpen) {
    const d = shaded(12, 12, RAMP.skin, 1, 1);
    for (const [x, y] of [[0, 0], [11, 0], [0, 11], [11, 11]]) d[y * 12 + x] = 0;
    for (const [x, y] of [[1, 0], [0, 1], [10, 0], [11, 1], [0, 10], [1, 11], [11, 10], [10, 11]]) d[y * 12 + x] = RAMP.skin.o;
    for (const [x, y] of FACES[face]) d[y * 12 + x] = RAMP.skin.o;
    if (mouthOpen) {
      // Talking: wipe the mouth area and draw a small open mouth that flaps with each syllable.
      for (let y = 7; y <= 10; y++) for (let x = 3; x <= 8; x++) d[y * 12 + x] = RAMP.skin.m;
      for (const [x, y] of [[4, 8], [5, 8], [6, 8], [7, 8], [4, 9], [5, 9], [6, 9], [7, 9], [5, 10], [6, 10]]) d[y * 12 + x] = RAMP.skin.o;
    }
    return d;
  }

  const limb = (x, y, ramp, upper) => ({
    x, y, hw: 0.5, hh: 0.5, w: 10, h: 10, ramp, weight: upper ? 0.55 : 0.5,
    base: () => shaded(10, 10, RAMP[ramp], upper ? 1 : 0, upper ? 0 : ramp === 'pants' ? 3 : 1),
  });

  const PART_DEFS = {
    torso: { x: 0, y: 0, hw: 1, hh: 1, w: 20, h: 20, ramp: 'shirt', weight: 1, base: () => shaded(20, 20, RAMP.shirt, 2, 2) },
    head: { x: 0, y: 1.6, hw: 0.6, hh: 0.6, w: 12, h: 12, ramp: 'skin', weight: 1.25, base: () => headBase('happy') },
    uArmL: limb(-1.5, 0.5, 'skin', true), lArmL: limb(-1.5, -0.5, 'skin', false),
    uArmR: limb(1.5, 0.5, 'skin', true), lArmR: limb(1.5, -0.5, 'skin', false),
    uLegL: limb(-0.5, -1.5, 'pants', true), lLegL: limb(-0.5, -2.5, 'pants', false),
    uLegR: limb(0.5, -1.5, 'pants', true), lLegR: limb(0.5, -2.5, 'pants', false),
  };

  // Fluid types for splatters & stains (0 = blood, 1 = cyber coolant, 2 = green slime, 3 = magma, 4 = ectoplasm)
  const FLUIDS = [
    { l: C.bloodL, m: C.blood, d: C.bloodD },
    { l: C.cyberCyanL, m: C.cyberCyan, d: C.cyberCyanD },
    { l: C.slimeHi, m: C.slimeL, d: C.slimeD },
    { l: C.magmaCore, m: C.magmaGlow, d: C.magmaRed },
    { l: C.ghostHi, m: C.ghostL, d: C.ghostD },
  ];

  const NOOB_TYPES = {
    normal: {
      name: 'Normal Noob', maxHp: 100, damageScale: 1, dismemberForce: 52,
      density: 1, gravityScale: 1, restitution: 0.12, friction: 0.7, linearDamping: 0.03,
      recoverScale: 1, bounceBoost: 1, fluid: 0, armored: false,
      defense: 'None', ability: 'Classic Ragdoll',
      description: 'The classic noob. No protection, but always ready for another toss.',
      messages: {
        spawn: ['READY!', "LET'S GO!", 'HELLO!'],
        grab: ['HEY!', 'LET GO!', 'WHOA!', 'PUT ME DOWN!', 'NOT AGAIN!'],
        drag: ['TOO HIGH!', 'PUT ME DOWN!', 'I HATE THIS!'],
        toss: ['WHEEE!', 'AAAAH!', 'OH NO-', 'INCOMING!'],
        light: ['OW', 'OOF', 'HEY!', 'MY BACK'],
        medium: ['OUCH!', 'OW!', 'THAT HURT!', 'MY RIBS!'],
        heavy: ['OWWW!', 'MY BONES!', 'I SEE STARS!', 'AAAH!'],
        arm: ['MY ARM!', 'NOT MY ARM!', 'I NEED THAT!'],
        leg: ['MY LEG!', 'NOT MY LEG!', 'I WAS USING THAT!'],
        skeleton: ['MY RIBS!', 'I CAN SEE MY BONES!', "THAT'S NOT NORMAL!"],
        spine: ['MY SPINE!!', 'MY HEAD!!', 'NOT MY NECK!!'],
        stand: ["I'M FINE", "I'M OKAY", "THAT'S ALL?", 'STILL ALIVE!'],
        reset: ['AGAIN!', 'ONE MORE!', 'READY!', "LET'S GO!"],
        idle: ['DRAG ME!', 'HELLO?', 'ANYONE THERE?'],
        bounce: ['BOING!', 'WHEEE!', 'TO THE MOON!', 'UP WE GO!', 'SO HIGH!'],
      },
    },
    armored: {
      name: 'Armored Noob', maxHp: 200, damageScale: 0.5, dismemberForce: 85,
      density: 2.5, gravityScale: 1.25, restitution: 0.06, friction: 0.85, linearDamping: 0.03,
      recoverScale: 0.9, bounceBoost: 0.95, fluid: 0, armored: true,
      capM: C.armorM, capO: C.armorO, outline: C.armorO,
      defense: '50% Iron Plate', ability: 'Seismic Slam + Sparks',
      description: '2.5x heavier steel juggernaut. Slams trigger ground shockwaves, debris & metallic clangs.',
      messages: {
        spawn: ['ARMOR READY!', 'ON GUARD!', 'STAND BACK!'],
        grab: ['UNHAND A KNIGHT!', 'TOO HEAVY FOR YOU!', 'HEY! PUT ME DOWN!'],
        drag: ['THIS IS UNDIGNIFIED!', 'LOWER ME AT ONCE!', 'HEAVY METAL!'],
        toss: ['SEISMIC SLAM INCOMING!', 'IRON METEOR!', 'FOR HONOR!'],
        light: ['CLANG!', 'JUST A DENT!', 'TIS NOTHING!'],
        medium: ['SHOCKWAVE SLAM!', 'STEEL HOLDS!', 'FEEL THE QUAKE!'],
        heavy: ['EARTHSHAKER!!', 'ARMOR RINGING!', 'CRATER IMPACT!'],
        arm: ['MY GAUNTLET!', 'THERE GOES MY ARM!', 'STILL GOT ONE!'],
        leg: ['MY GREAVES!', 'JUST A SCRATCH!', 'MY LEG PLATE!'],
        skeleton: ['MY RIBS!', 'PLATE BREACHED!', 'NO MORE ARMOR!'],
        spine: ['MY HELM & SPINE!!', 'UN-KNIGHTED!!', 'CLANG!!'],
        stand: ['SOLID STEEL!', 'STILL STANDING!', 'BARELY A SCRATCH!'],
        reset: ['REFORGED!', 'ARMOR POLISHED!', 'BACK ON DUTY!'],
        idle: ['GUARDING THE LAWN', 'NONE SHALL PASS', 'READY FOR BATTLE!'],
        bounce: ['FLYING TIN CAN!', 'AIRBORNE TANK!', 'HEAVY LAUNCH!'],
      },
    },
    cyber: {
      name: 'Cyber Noob', maxHp: 140, damageScale: 0.8, dismemberForce: 64,
      density: 1.1, gravityScale: 1, restitution: 0.16, friction: 0.65, linearDamping: 0.03,
      recoverScale: 1.6, bounceBoost: 1.15, fluid: 1, armored: false,
      capM: C.cyberM, capO: C.cyberO, outline: C.cyberO,
      bruise: C.cyberCyanD, bruiseD: C.cyberO,
      defense: '20% + Fast Nanites', ability: 'Rocket Jets + EMP Arcs',
      description: 'Full rocket boot thrusters blast him skyward mid-fall; impacts unleash cyan EMP lightning.',
      messages: {
        spawn: ['CYBER UNIT ONLINE!', 'JETS ARMED!', 'EMP CHARGED!'],
        grab: ['UNAUTHORISED GRAB!', 'BEEP BOOP! LET GO!', 'OVERRIDE ACTIVE!'],
        drag: ['ALTITUDE WARNING!', 'THRUSTERS PRIMED!', 'RELEASE CHASSIS!'],
        toss: ['ROCKET JETS ENGAGED!', 'AFTERBURNERS MAX!', 'WHEEE.EXE!'],
        light: ['ZAP! MINOR DENT', 'BEEP! OW!', 'PING!'],
        medium: ['EMP DISCHARGE!', 'ARC LIGHTNING!', 'ERROR: PAIN!'],
        heavy: ['MEGA EMP SURGE!!', 'SYSTEM OVERLOAD!', 'ZAP ZAP ZAP!'],
        arm: ['ARM MODULE LOST!', 'SERVOS DETACHED!', 'NEED SPARE PARTS!'],
        leg: ['THRUSTER LOST!', 'ACTUATOR GONE!', 'STILL ONLINE!'],
        skeleton: ['CHASSIS EXPOSED!', 'CORE VISIBLE!', 'POWER FAILING!'],
        spine: ['DATA CABLE RIPPED!!', 'CPU UNPLUGGED!!', 'ERR_NO_NECK!'],
        stand: ['NANITES HEALED ME!', 'REPAIRS COMPLETE!', 'ALL SYSTEMS GO!'],
        reset: ['FRESH INSTALL!', 'FIRMWARE UPDATED!', 'ONLINE AGAIN!'],
        idle: ['RUNNING IDLE.EXE', 'CHARGING JETS...', 'EMP AT 100%'],
        bounce: ['BOOST OVERDRIVE!', 'MAX THRUST!', 'ORBIT REACHED!'],
      },
    },
    ninja: {
      name: 'Ninja Noob', maxHp: 90, damageScale: 0.7, dismemberForce: 56,
      density: 0.72, gravityScale: 0.65, restitution: 0.36, friction: 0.5, linearDamping: 0.02,
      recoverScale: 3.5, bounceBoost: 1.15, fluid: 0, armored: false,
      capM: C.ninjaM, capO: C.ninjaO, outline: C.ninjaO,
      defense: 'Smoke Teleport (30%)', ability: 'Teleport + Shurikens',
      description: 'Leaves shadow trails, poofs in huge smoke clouds to teleport skyward, and sprays shurikens!',
      messages: {
        spawn: ['FROM THE SHADOWS!', 'NINJA READY!', 'SHURIKENS READY!'],
        grab: ['UNHAND THE NINJA!', 'HOW DID YOU SEE ME?!', 'SMOKE BOMB!'],
        drag: ['YOU CANNOT HOLD WIND!', 'SHADOW ESCAPE!', 'PUT ME DOWN!'],
        toss: ['LIKE A SHURIKEN!', 'SHADOW DASH!', 'HIYAAA!'],
        light: ['TOO SLOW!', 'MERELY A GRAZE!', 'HMPH!'],
        medium: ['SUBSTITUTION JUTSU!', 'POOF! SHURIKENS!', 'TELEPORT!'],
        heavy: ['SHADOW TELEPORT!!', 'SMOKE ESCAPE!!', 'EAT STEEL!'],
        arm: ['MY SWORD ARM!', 'ONE HAND SUFFICES!', 'NOOO!'],
        leg: ['MY SWIFT FEET!', 'GROUNDED!', 'A NINJA ENDURES!'],
        skeleton: ['SHINOBI RIBS!', 'SHADOW SHREDDED!', 'NOT MY RIBS!'],
        spine: ['FATALITY!!', 'MY SHINOBI SPINE!!', 'NOOO!!'],
        stand: ['INSTANT RECOVERY!', 'TOO FAST FOR YOU!', 'STILL IN SHADOW!'],
        reset: ['SHADOW CLONE READY!', 'BACK IN ACTION!', 'HIDE AND STRIKE!'],
        idle: ['BLENDING IN...', 'SHARPENING STARS', 'DO NOT BLINK'],
        bounce: ['SKY JUTSU!', 'LEAPING DRAGON!', 'UP LIKE SMOKE!'],
      },
    },
    slime: {
      name: 'Slime Noob', maxHp: 130, damageScale: 0.55, dismemberForce: 62,
      density: 0.85, gravityScale: 0.96, restitution: 0.98, friction: 0.1, linearDamping: 0.005,
      recoverScale: 1.6, bounceBoost: 1.45, fluid: 2, armored: false,
      capM: C.slimeM, capO: C.slimeO, outline: C.slimeO,
      bruise: C.slimeD, bruiseD: C.slimeO,
      defense: '45% Hyper-Jelly', ability: 'Pinball Super-Bounce',
      description: 'Wild pinball elasticity! Ricochets insanely off walls & floors while spraying giant slime globs.',
      messages: {
        spawn: ['BLOOP! HELLO!', 'SUPER BOUNCY!', 'EXTRA SQUISHY!'],
        grab: ['TOO STICKY!', 'STOP SQUEEZING ME!', 'SLIPPERY!'],
        drag: ['STRETCHING OUT!', 'DROP ME AND WATCH!', 'BOUNCE TIME!'],
        toss: ['PINBALL MODE!!', 'WHEEE-BLOOP!', 'SUPERBALL!!'],
        light: ['BOING!', 'SQUISH!', 'WOBBLE!'],
        medium: ['SUPER BOING!!', 'SLIME SPLATTER!', 'RICOCHET!'],
        heavy: ['MEGA PINBALL!!', 'GOO EVERYWHERE!!', 'GLOOP BOING!!'],
        arm: ['MY GOO ARM!', 'SLIPPED RIGHT OFF!', 'STICK IT BACK!'],
        leg: ['MY JELLY LEG!', 'BLOOP! NO LEG!', 'I JUST BOUNCE NOW!'],
        skeleton: ['BONES IN MY GOO?!', 'WHY DO I HAVE RIBS?!', 'MY RIBS!'],
        spine: ['SLIMY SPINE!!', 'STRETCHY NECK!!', 'BLOOOP!!'],
        stand: ['BOUNCED RIGHT BACK!', 'SO SPRINGY!', 'ALL SQUISHED UP!'],
        reset: ['FRESH SLIME!', 'RE-GELLED!', 'READY TO BOUNCE!'],
        idle: ['JIGGLE JIGGLE', 'TOSS ME!!', 'BOUNCING SOON...'],
        bounce: ['HYPER BOING!!', 'TO SPACE!!', 'BOUNCE KING!'],
      },
    },
    magma: {
      name: 'Magma Noob', maxHp: 150, damageScale: 0.65, dismemberForce: 66,
      density: 1.35, gravityScale: 1.05, restitution: 0.14, friction: 0.75, linearDamping: 0.03,
      recoverScale: 1.1, bounceBoost: 1.15, fluid: 3, armored: false,
      capM: C.magmaM, capO: C.magmaO, outline: C.magmaO,
      bruise: C.magmaRed, bruiseD: C.magmaGlow,
      defense: '35% Volcanic Rock', ability: 'Explosive Fireball Eruption',
      description: 'Wreathed in roaring flames. Hits detonate in huge lava explosions & fireballs that scorch the map!',
      messages: {
        spawn: ['VOLCANIC POWER!', 'FEEL THE HEAT!', 'BURNING BRIGHT!'],
        grab: ['CAREFUL! HOT!', "OW! DON'T TOUCH!", "YOU'LL BURN!"],
        drag: ['COOLING UP HERE!', 'ABOUT TO BLOW!', 'HOT AIR BALLOON!'],
        toss: ['METEOR STRIKE!!', 'FIREBALL INCOMING!', 'KABOOM TIME!'],
        light: ['SIZZLE!', 'SPARKING!', 'WARMING UP!'],
        medium: ['LAVA BLAST!!', 'FIREBALLS AWAY!', 'SCORCHED!'],
        heavy: ['SUPER ERUPTION!!', 'VOLCANO DETONATION!!', 'KABOOM!!'],
        arm: ['MY MAGMA ARM!', 'MOLTEN MESS!', 'COOLING OFF!'],
        leg: ['MY BASALT LEG!', 'BROKEN ROCK!', 'STILL SMOLDERING!'],
        skeleton: ['OBSIDIAN SHATTERED!', 'BURNING RIBS!', 'MOLTEN CORE!'],
        spine: ['LAVA SPINE!!', 'MELTDOWN!!', 'SCORCHING!!'],
        stand: ['STILL BURNING!', 'ROCK SOLID!', 'FIRED BACK UP!'],
        reset: ['REHEATED!', 'FRESH MAGMA!', 'READY TO ERUPT!'],
        idle: ['SIMMERING...', 'STAY WARM!', 'READY TO BLOW!'],
        bounce: ['VOLCANO LAUNCH!', 'ROCKET MAGMA!', 'RISING HEAT!'],
      },
    },
    ghost: {
      name: 'Ghost Noob', maxHp: 80, damageScale: 0.45, dismemberForce: 54,
      density: 0.55, gravityScale: 0.02, restitution: 0.35, friction: 0.25, linearDamping: 0.85,
      recoverScale: 1.8, bounceBoost: 0.75, fluid: 4, armored: false,
      capM: C.ghostM, capO: C.ghostO, outline: C.ghostO,
      bruise: C.ghostD, bruiseD: C.ghostO,
      defense: '55% Spectral Form', ability: 'Zero-G Float + Soul Wisps',
      description: 'True anti-gravity levitation! Hovers & bobs in mid-air with orbiting wisps and haunt shockwaves.',
      messages: {
        spawn: ['BOO!!', 'WHO SUMMONED ME?', 'ZERO GRAVITY!'],
        grab: ["CAN'T HOLD A GHOST!", 'HOW DO YOU GRAB ME?!', 'SPOOKY HANDS!'],
        drag: ['FLOATING AWAY!', "I'M WEIGHTLESS!", 'OOOOOH!'],
        toss: ['GLIDING IN ZERO-G!', 'WEEEE-OOOOH!', 'FLYING SPIRIT!'],
        light: ['DID YOU HIT AIR?', 'BARELY FELT THAT!', 'BOO?'],
        medium: ['HAUNT WAVE!!', 'ECTOPLASM BLAST!', 'SPOOKED!'],
        heavy: ['SPECTRAL SHOCK!!', 'GHOSTLY WAIL!!', 'UNHAUNTED!'],
        arm: ['MY GHOST ARM!', 'FLOATING LIMB!', 'SPOOKY!'],
        leg: ['WHO NEEDS LEGS?!', 'I FLOAT ANYWAY!', 'STILL HAUNTING!'],
        skeleton: ['GHOSTS HAVE RIBS?!', 'SPOOKY SKELETON!', 'BONES!'],
        spine: ['SPECTRAL SPINE!!', 'HEADLESS GHOST!!', 'OOOOOH!!'],
        stand: ['RISEN AGAIN!', 'HOVERING HIGH!', "I'M ALREADY DEAD!"],
        reset: ['RE-HAUNTED!', 'BACK FROM BEYOND!', 'BOO AGAIN!'],
        idle: ['OOOOOOOH...', 'FLOATING AROUND', 'LOOK BEHIND YOU!'],
        bounce: ['FLOATING TO HEAVEN!', 'ZERO GRAVITY!', 'SO FLOATY!'],
      },
    },
  };
  let selectedNoob = 'normal', customNoob = null;
  const CUSTOM_VOICE_RATES = { normal: 1, armored: 0.79, cyber: 0.91, ninja: 1.14, slime: 1.27, magma: 0.72, ghost: 1.38 };

  function outfitKey(config, id) {
    const slot = id === 'head' || id === 'torso' ? id : id.includes('Arm') ? 'arms' : 'legs';
    return config.appearance[slot];
  }

  function outfitTexture(key, id, config = null, face = 'happy', mouthOpen = false) {
    const style = config ? outfitKey(config, id) : key;
    const base = id === 'head' ? headBase(face, mouthOpen) : PART_DEFS[id].base();
    return variantBase(style, id, base, face, mouthOpen);
  }

  function noobProfile(key) {
    if (key !== 'custom') return NOOB_TYPES[key];
    if (!customNoob) return null;
    const messages = { ...(NOOB_TYPES[customNoob.voice] || NOOB_TYPES.normal).messages };
    for (const [event, line] of Object.entries(customNoob.lines)) {
      if (line) messages[event] = [line];
    }
    return {
      ...NOOB_TYPES.normal,
      name: customNoob.name,
      maxHp: customNoob.maxHp,
      damageScale: 1 - customNoob.defense / 100,
      dismemberForce: Math.round(52 * (1 + customNoob.defense / 100)),
      defense: customNoob.defense > 0 ? `${customNoob.defense}% protection` : 'None',
      ability: 'Custom Loadout',
      description: 'Built in the Noob Workshop. Outfit pieces are cosmetic; health and protection come from your settings.',
      messages,
    };
  }

  function variantBase(variantKey, id, base, face = 'happy', mouthOpen = false) {
    if (variantKey === 'normal') return base;
    const { w, h } = PART_DEFS[id];
    const set = (x, y, color) => {
      if (x >= 0 && x < w && y >= 0 && y < h) base[y * w + x] = color;
    };
    const rect = (x1, y1, x2, y2, color) => {
      for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) set(x, y, color);
    };
    const pts = (list, color) => { for (const [x, y] of list) set(x, y, color); };

    if (variantKey === 'armored') {
      if (id === 'head') {
        rect(2, 0, 9, 0, C.armorHi);
        rect(1, 1, 10, 1, C.armorL);
        rect(1, 2, 10, 2, C.armorM);
        rect(1, 3, 10, 3, C.armorO);
        rect(3, 2, 8, 2, C.armorGold);
        rect(0, 3, 1, 9, C.armorD);
        rect(10, 3, 11, 9, C.armorO);
        rect(1, 5, 1, 8, C.armorL);
        rect(10, 5, 10, 8, C.armorM);
        set(1, 6, C.armorGold); set(10, 6, C.armorGold);
        rect(2, 10, 9, 10, C.armorD);
        rect(3, 11, 8, 11, C.armorO);
        rect(4, 10, 7, 10, C.armorM);
      } else if (id === 'torso') {
        rect(2, 1, 17, 2, C.armorO);
        rect(3, 2, 16, 3, C.armorL);
        rect(1, 3, 18, 15, C.armorO);
        rect(2, 4, 17, 14, C.armorD);
        rect(3, 5, 16, 13, C.armorM);
        rect(3, 5, 14, 5, C.armorHi);
        rect(3, 6, 4, 12, C.armorL);
        rect(15, 6, 16, 12, C.armorD);
        rect(5, 6, 14, 7, C.armorL);
        rect(5, 11, 14, 11, C.armorD);
        rect(5, 13, 14, 14, C.armorL);
        rect(8, 7, 11, 12, C.armorD);
        rect(9, 7, 10, 11, C.armorGold);
        rect(8, 8, 11, 9, C.armorHi);
        rect(9, 8, 10, 9, C.armorM);
        rect(4, 16, 15, 18, C.armorO);
        rect(5, 16, 14, 16, C.armorM);
        rect(8, 16, 11, 18, C.armorGold);
        rect(9, 17, 10, 17, C.armorHi);
        for (const x of [2, 17]) { set(x, 5, C.armorGold); set(x, 11, C.armorGold); }
      } else if (id.startsWith('uArm')) {
        rect(0, 0, 9, 2, C.armorO); rect(1, 0, 7, 0, C.armorHi); rect(1, 1, 8, 2, C.armorL);
        rect(1, 3, 8, 7, C.armorD); rect(2, 3, 7, 6, C.armorM); rect(2, 3, 6, 3, C.armorHi);
        rect(2, 7, 7, 7, C.armorGold); set(2, 5, C.armorL); set(7, 5, C.armorO);
      } else if (id.startsWith('lArm')) {
        rect(1, 0, 8, 1, C.armorO); rect(2, 1, 7, 6, C.armorM); rect(2, 1, 3, 6, C.armorL);
        rect(7, 2, 8, 6, C.armorD); rect(1, 6, 8, 7, C.armorO); rect(2, 6, 7, 6, C.armorGold);
      } else if (id.startsWith('uLeg')) {
        rect(1, 0, 8, 8, C.armorO); rect(2, 1, 7, 7, C.armorM); rect(2, 1, 3, 6, C.armorL);
        rect(4, 2, 6, 2, C.armorHi); rect(6, 3, 7, 6, C.armorD);
        rect(2, 7, 7, 7, C.armorGold); rect(3, 8, 6, 8, C.armorD);
      } else {
        rect(1, 0, 8, 7, C.armorO); rect(2, 1, 7, 6, C.armorM); rect(2, 1, 3, 5, C.armorL);
        rect(4, 2, 6, 2, C.armorHi); rect(6, 3, 7, 6, C.armorD);
        rect(0, 8, 9, 9, C.armorO); rect(1, 8, 8, 8, C.armorD); rect(2, 8, 5, 8, C.armorGold);
      }
      return base;
    }

    if (variantKey === 'cyber') {
      if (id === 'head') {
        const d = shaded(12, 12, { l: C.cyberL, m: C.cyberM, d: C.cyberD, o: C.cyberO }, 1, 1);
        for (const [x, y] of [[0, 0], [11, 0], [0, 11], [11, 11]]) d[y * 12 + x] = 0;
        for (const [x, y] of [[1, 0], [0, 1], [10, 0], [11, 1], [0, 10], [1, 11], [11, 10], [10, 11]]) d[y * 12 + x] = C.cyberO;
        base.set(d);
        rect(3, 1, 8, 1, C.cyberHi);
        set(5, 2, C.cyberCyan); set(6, 2, C.cyberCyan);
        // Visor recess + animated glowing cyan visor
        rect(1, 3, 10, 6, C.cyberO);
        if (face === 'dead') {
          rect(2, 4, 9, 5, C.cyberD);
          set(3, 4, C.blood); set(8, 5, C.blood);
        } else if (face === 'dizzy') {
          rect(2, 4, 5, 5, C.cyberCyan); set(3, 4, C.cyberCyanL);
          rect(7, 4, 9, 4, C.hudWarn); set(8, 5, C.cyberCyan);
        } else if (face === 'hurt' || face === 'worried') {
          rect(2, 4, 9, 5, C.cyberCyanD);
          rect(2, 5, 4, 5, C.cyberCyan); rect(7, 4, 9, 5, C.cyberCyan);
          set(8, 4, C.cyberCyanL);
          if (face === 'hurt') set(2, 4, C.hudWarn);
        } else {
          rect(2, 4, 9, 5, C.cyberCyan);
          rect(3, 4, 5, 4, C.cyberCyanL);
          rect(2, 5, 9, 5, C.cyberCyanD);
          set(4, 5, C.cyberCyan); set(7, 5, C.cyberCyan);
        }
        // Speaker mouth grille (pulses cyan when talking!)
        rect(3, 8, 8, 10, C.cyberO);
        for (let x = 4; x <= 7; x += 2) set(x, 9, mouthOpen ? C.cyberCyanL : C.cyberL);
        if (mouthOpen) { set(5, 9, C.cyberCyan); set(6, 9, C.cyberCyan); }
      } else if (id === 'torso') {
        const d = shaded(20, 20, { l: C.cyberL, m: C.cyberM, d: C.cyberD, o: C.cyberO }, 2, 2);
        base.set(d);
        rect(2, 1, 17, 2, C.cyberHi);
        rect(1, 3, 18, 15, C.cyberD);
        rect(2, 4, 17, 14, C.cyberM);
        rect(2, 4, 15, 4, C.cyberHi);
        rect(2, 5, 3, 13, C.cyberL);
        // Chest arc-reactor core
        rect(6, 6, 13, 12, C.cyberO);
        rect(7, 7, 12, 11, C.cyberCyanD);
        rect(8, 8, 11, 10, C.cyberCyan);
        rect(9, 8, 10, 9, C.cyberCyanL);
        // Glowing shoulder conduits + belt
        rect(3, 5, 4, 6, C.cyberCyan); rect(15, 5, 16, 6, C.cyberCyan);
        rect(1, 15, 18, 17, C.cyberO);
        rect(3, 16, 16, 16, C.cyberL);
        rect(8, 15, 11, 17, C.cyberCyan);
      } else if (id.startsWith('uArm') || id.startsWith('uLeg')) {
        const d = shaded(10, 10, { l: C.cyberL, m: C.cyberM, d: C.cyberD, o: C.cyberO }, 1, 1);
        base.set(d);
        rect(1, 1, 8, 1, C.cyberHi);
        rect(1, 4, 8, 5, C.cyberO);
        rect(3, 4, 6, 5, C.cyberCyan);
        set(4, 4, C.cyberCyanL);
      } else {
        const d = shaded(10, 10, { l: C.cyberL, m: C.cyberM, d: C.cyberD, o: C.cyberO }, 0, 2);
        base.set(d);
        rect(4, 2, 5, 5, C.cyberCyan);
        rect(1, 7, 8, 9, C.cyberO);
        rect(2, 8, 7, 8, C.cyberD);
        rect(3, 9, 6, 9, C.cyberCyan); // thruster nozzle at bottom
      }
      return base;
    }

    if (variantKey === 'ninja') {
      if (id === 'head') {
        const d = shaded(12, 12, { l: C.ninjaL, m: C.ninjaM, d: C.ninjaD, o: C.ninjaO }, 1, 1);
        for (const [x, y] of [[0, 0], [11, 0], [0, 11], [11, 11]]) d[y * 12 + x] = 0;
        for (const [x, y] of [[1, 0], [0, 1], [10, 0], [11, 1], [0, 10], [1, 11], [11, 10], [10, 11]]) d[y * 12 + x] = C.ninjaO;
        base.set(d);
        // Crimson ninja headband with metal crest
        rect(1, 2, 10, 3, C.ninjaRed);
        rect(1, 2, 7, 2, C.ninjaRedL);
        rect(4, 2, 7, 3, C.ninjaWrap);
        set(5, 2, C.paperHi); set(6, 2, C.ninjaGold);
        // Narrow skin eye slit preserving expressions
        rect(2, 4, 9, 5, RAMP.skin.m);
        rect(2, 4, 8, 4, RAMP.skin.l);
        if (face === 'dead') {
          pts([[2, 4], [4, 4], [3, 5], [7, 4], [9, 4], [8, 5]], RAMP.skin.o);
        } else if (face === 'dizzy') {
          pts([[2, 4], [3, 5], [9, 4], [8, 5]], RAMP.skin.o);
        } else if (face === 'hurt') {
          pts([[2, 5], [3, 5], [4, 5], [8, 4], [8, 5]], RAMP.skin.o);
        } else {
          pts([[3, 4], [3, 5], [8, 4], [8, 5]], RAMP.skin.o);
        }
        // Subtle mask fold over mouth (puffs when talking)
        rect(2, 7, 9, 10, C.ninjaD);
        rect(3, 8, 8, 9, mouthOpen ? C.ninjaL : C.ninjaM);
      } else if (id === 'torso') {
        const d = shaded(20, 20, { l: C.ninjaL, m: C.ninjaM, d: C.ninjaD, o: C.ninjaO }, 2, 2);
        base.set(d);
        rect(1, 1, 18, 18, C.ninjaD);
        rect(2, 2, 17, 17, C.ninjaM);
        // Diagonal shinobi wrap + crimson sash
        for (let i = 0; i < 14; i++) {
          set(3 + i, 2 + i, C.ninjaRed);
          set(4 + i, 2 + i, C.ninjaRedL);
          set(3 + i, 3 + i, C.ninjaO);
        }
        rect(2, 14, 17, 16, C.ninjaO);
        rect(2, 15, 17, 15, C.ninjaRed);
        rect(9, 14, 10, 16, C.ninjaGold);
      } else {
        const d = shaded(10, 10, { l: C.ninjaL, m: C.ninjaM, d: C.ninjaD, o: C.ninjaO }, 1, 1);
        base.set(d);
        // Cloth wrappings + crimson band + tabi boots
        for (let y = 2; y <= 6; y += 2) rect(1, y, 8, y, C.ninjaWrap);
        if (id.startsWith('lArm') || id.startsWith('lLeg')) {
          rect(1, 2, 8, 3, C.ninjaRed);
          rect(1, 7, 8, 9, C.ninjaO);
          rect(2, 7, 7, 8, C.ninjaD);
          if (id.startsWith('lLeg')) set(4, 9, C.ninjaWrap);
        }
      }
      return base;
    }

    if (variantKey === 'slime') {
      const d = shaded(w, h, { l: C.slimeL, m: C.slimeM, d: C.slimeD, o: C.slimeO }, 2, 2);
      if (id === 'head') {
        for (const [x, y] of [[0, 0], [11, 0], [0, 11], [11, 11]]) d[y * 12 + x] = 0;
        for (const [x, y] of [[1, 0], [0, 1], [10, 0], [11, 1], [0, 10], [1, 11], [11, 10], [10, 11]]) d[y * 12 + x] = C.slimeO;
        base.set(d);
        rect(2, 1, 5, 2, C.slimeHi); set(2, 3, C.slimeHi);
        set(9, 2, C.slimeD); set(3, 9, C.slimeD);
        // Cute face inside slime (tracks face/mouthOpen!)
        for (const [x, y] of FACES[face]) set(x, y, C.slimeO);
        if (face === 'happy' || face === 'worried') { set(3, 4, C.slimeHi); set(8, 4, C.slimeHi); }
        if (mouthOpen) {
          rect(3, 7, 8, 10, C.slimeM);
          pts([[4, 8], [5, 8], [6, 8], [7, 8], [4, 9], [5, 9], [6, 9], [7, 9], [5, 10], [6, 10]], C.slimeO);
        }
      } else if (id === 'torso') {
        base.set(d);
        rect(2, 2, 7, 3, C.slimeHi); rect(2, 4, 3, 6, C.slimeHi);
        // Translucent dark-green jelly nucleus inside chest
        rect(6, 6, 13, 13, C.slimeD);
        rect(7, 7, 12, 12, C.slimeO);
        rect(8, 8, 10, 9, C.slimeM);
        set(15, 5, C.slimeD); set(4, 15, C.slimeD); set(14, 15, C.slimeL);
      } else {
        base.set(d);
        rect(1, 1, 3, 2, C.slimeHi); set(1, 3, C.slimeHi);
        rect(4, 4, 6, 6, C.slimeD); set(5, 5, C.slimeO);
      }
      return base;
    }

    if (variantKey === 'magma') {
      const d = shaded(w, h, { l: C.magmaL, m: C.magmaM, d: C.magmaD, o: C.magmaO }, 1, 2);
      if (id === 'head') {
        for (const [x, y] of [[0, 0], [11, 0], [0, 11], [11, 11]]) d[y * 12 + x] = 0;
        for (const [x, y] of [[1, 0], [0, 1], [10, 0], [11, 1], [0, 10], [1, 11], [11, 10], [10, 11]]) d[y * 12 + x] = C.magmaO;
        base.set(d);
        // Glowing lava cracks in basalt skull
        pts([[2, 1], [3, 1], [3, 2], [4, 2], [8, 1], [8, 2], [9, 2], [1, 6], [10, 7]], C.magmaRed);
        pts([[3, 1], [8, 2], [1, 7]], C.magmaGlow);
        // Blazing eyes & molten mouth
        if (face === 'dead') {
          pts([[2, 3], [4, 3], [3, 4], [2, 5], [4, 5], [7, 3], [9, 3], [8, 4], [7, 5], [9, 5]], C.magmaRed);
        } else if (face === 'dizzy') {
          pts([[2, 3], [3, 4], [2, 5], [9, 3], [8, 4], [9, 5]], C.magmaCore);
        } else if (face === 'hurt') {
          pts([[2, 5], [3, 5], [4, 5], [8, 4], [8, 5]], C.magmaCore);
        } else {
          rect(3, 4, 3, 5, C.magmaCore); rect(8, 4, 8, 5, C.magmaCore);
        }
        if (mouthOpen) {
          pts([[4, 8], [5, 8], [6, 8], [7, 8], [4, 9], [5, 9], [6, 9], [7, 9]], C.magmaGlow);
          set(5, 9, C.magmaCore); set(6, 9, C.magmaCore);
        } else {
          rect(4, 9, 7, 9, C.magmaRed);
          set(5, 9, C.magmaGlow); set(6, 9, C.magmaGlow);
        }
      } else if (id === 'torso') {
        base.set(d);
        // Cracked obsidian chest with glowing lava core & diagonal magma veins
        for (let i = 0; i < 16; i++) {
          set(2 + i, 2 + Math.floor(i * 0.8), C.magmaRed);
          set(17 - i, 3 + Math.floor(i * 0.75), C.magmaRed);
        }
        rect(6, 6, 13, 13, C.magmaRed);
        rect(7, 7, 12, 12, C.magmaGlow);
        rect(8, 8, 11, 11, C.magmaCore);
        set(9, 9, C.paperHi); set(10, 10, C.paperHi);
        pts([[4, 4], [15, 5], [4, 14], [14, 14]], C.magmaGlow);
      } else {
        base.set(d);
        for (let i = 1; i < 8; i++) {
          set(i, i, C.magmaRed);
          if (i % 2 === 0) set(i, i, C.magmaGlow);
        }
        set(4, 4, C.magmaCore); set(5, 5, C.magmaCore);
        if (id.startsWith('lArm') || id.startsWith('lLeg')) {
          rect(2, 7, 7, 8, C.magmaRed);
          rect(3, 8, 6, 8, C.magmaGlow);
        }
      }
      return base;
    }

    if (variantKey === 'ghost') {
      const d = shaded(w, h, { l: C.ghostHi, m: C.ghostL, d: C.ghostM, o: C.ghostO }, 2, 1);
      if (id === 'head') {
        for (const [x, y] of [[0, 0], [11, 0], [0, 11], [11, 11]]) d[y * 12 + x] = 0;
        for (const [x, y] of [[1, 0], [0, 1], [10, 0], [11, 1], [0, 10], [1, 11], [11, 10], [10, 11]]) d[y * 12 + x] = C.ghostO;
        base.set(d);
        rect(2, 1, 7, 2, C.ghostHi);
        for (const [x, y] of FACES[face]) set(x, y, C.ghostEye);
        if (face === 'happy' || face === 'worried') {
          rect(3, 4, 4, 5, C.ghostEye); rect(7, 4, 8, 5, C.ghostEye);
          set(3, 4, C.ghostHi); set(7, 4, C.ghostHi);
        }
        if (mouthOpen) {
          rect(4, 8, 7, 10, C.ghostEye);
          set(5, 9, C.ghostD);
        } else if (face === 'happy') {
          rect(4, 8, 7, 9, C.ghostEye);
        }
      } else if (id === 'torso') {
        base.set(d);
        rect(2, 2, 13, 3, C.ghostHi);
        // Inner glowing spirit heart
        rect(8, 7, 11, 11, C.ghostHi);
        set(9, 8, C.paperHi); set(10, 9, C.paperHi);
        // Misty tattered bottom edge inside texture
        for (let x = 0; x < w; x++) {
          set(x, h - 2, (x & 1) ? C.ghostD : C.ghostM);
          set(x, h - 1, (x % 3 === 0) ? C.ghostO : C.ghostD);
        }
      } else {
        base.set(d);
        rect(1, 1, 4, 2, C.ghostHi);
        for (let x = 0; x < w; x++) set(x, h - 1, (x & 1) ? C.ghostD : C.ghostM);
      }
      return base;
    }

    return base;
  }

  const JOINT_DEFS = [
    { id: 'neck', a: 'torso', b: 'head', x: 0, y: 1, lo: -0.55, hi: 0.55, drag: 30, stiff: 500 },
    { id: 'shoulderL', a: 'torso', b: 'uArmL', x: -1.5, y: 0.75, lo: -2.9, hi: 2.9, drag: 10, stiff: 400 },
    { id: 'shoulderR', a: 'torso', b: 'uArmR', x: 1.5, y: 0.75, lo: -2.9, hi: 2.9, drag: 10, stiff: 400 },
    { id: 'elbowL', a: 'uArmL', b: 'lArmL', x: -1.5, y: 0, lo: -2.1, hi: 2.1, drag: 6, stiff: 300 },
    { id: 'elbowR', a: 'uArmR', b: 'lArmR', x: 1.5, y: 0, lo: -2.1, hi: 2.1, drag: 6, stiff: 300 },
    { id: 'hipL', a: 'torso', b: 'uLegL', x: -0.5, y: -1, lo: -1.5, hi: 1.5, drag: 16, stiff: 1500 },
    { id: 'hipR', a: 'torso', b: 'uLegR', x: 0.5, y: -1, lo: -1.5, hi: 1.5, drag: 16, stiff: 1500 },
    { id: 'kneeL', a: 'uLegL', b: 'lLegL', x: -0.5, y: -2, lo: -1.8, hi: 1.8, drag: 9, stiff: 1200 },
    { id: 'kneeR', a: 'uLegR', b: 'lLegR', x: 0.5, y: -2, lo: -1.8, hi: 1.8, drag: 9, stiff: 1200 },
  ];

  const DRAW = [
    { cap: 'kneeL', ramp: 'pants' }, { part: 'uLegL' }, { part: 'lLegL' },
    { cap: 'kneeR', ramp: 'pants' }, { part: 'uLegR' }, { part: 'lLegR' },
    { part: 'torso' }, { part: 'head' },
    { cap: 'elbowL', ramp: 'skin' }, { part: 'uArmL' }, { part: 'lArmL' },
    { cap: 'elbowR', ramp: 'skin' }, { part: 'uArmR' }, { part: 'lArmR' },
  ];
  const PICK_ORDER = DRAW.filter((d) => d.part).map((d) => d.part).reverse();

  // ---------------------------------------------------------------- map

  // Keep the original material IDs for impact sounds; only their finishes change.
  const GRASS = 1, STONE = 2, WOOD = 3, ROCK = 4;
  const SITE = {
    seam: abgr(0x343e43), outline: abgr(0x263137), recess: abgr(0x1f2a30),
    concrete: [0x636963, 0x70756e, 0x797e75].map(abgr),
    concreteLight: abgr(0x989b89), aggregate: abgr(0x898d81),
    steel: abgr(0x525f66), steelD: abgr(0x3e4b52), steelL: abgr(0x727f83),
    lip: abgr(0xa4aaa3), reflect: abgr(0xb8bba2),
    caution: abgr(0xc49b54), cautionLight: abgr(0xe7bc68), cautionDark: abgr(0x725a36),
    glass: abgr(0x38545a), glassD: abgr(0x293e46), glassL: abgr(0x638484), indicator: abgr(0xa0bfa6),
    shaft: abgr(0x263238), shaftD: abgr(0x202a31), shaftL: abgr(0x3b494d),
  };
  const RECTS = [
    [0, MAP_BOTTOM, 56, 12, GRASS],
    [64, MAP_BOTTOM, 56, 12, GRASS],
    [56, MAP_BOTTOM, 8, 6, ROCK],
    [0, 0, 5, MAP_TOP, ROCK],
    [115, 0, 5, MAP_TOP, ROCK],
    [5, 0, 8, 4, GRASS],
    [13, 0, 6, 2, GRASS],
    [40, 5, 7, 1, WOOD],
    [49, 9, 6, 1, WOOD],
    [39, 13, 7, 1, WOOD],
    [81, 0, 13, 14, STONE],
    [93, 14, 1, 2, STONE],
    [102, 0, 2, 3, STONE],
  ];
  for (let i = 0; i < 13; i++) RECTS.push([68 + i, 0, 1, i + 1, STONE]);

  const solid = new Uint8Array(MW * MH);
  const mapBase = new Uint32Array(MW * MH);
  const mapCol = new Uint32Array(MW * MH);
  const stainLvl = new Uint8Array(MW * MH);

  const mapX = (x) => Math.round(x * PPS);
  const mapY = (y) => Math.round((MAP_TOP - y) * PPS);

  function concreteColor(x, y, d, airL, airR) {
    const floor = y >= mapY(0);
    if (d === 1) return SITE.lip;
    if (d === 2) return SITE.concreteLight;
    if (airR) return SITE.seam;
    if (airL) return SITE.steelL;
    if (floor && (d === 6 || d === 7)) return d === 6 ? SITE.steelL : SITE.seam;
    const lx = x % 80, ly = y % 32;
    if (lx === 79 || ly === 31) return SITE.seam;
    if ((lx === 3 || lx === 75) && (ly === 4 || ly === 27)) return SITE.seam;
    if (hash(x, y) < 0.033) return SITE.aggregate;
    const tone = hash((x / 80) | 0, (y / 32) | 0);
    return SITE.concrete[tone < 0.24 ? 0 : tone < 0.7 ? 1 : 2];
  }

  function stationColor(x, y, d, airL, airR) {
    const step = x < mapX(81) && y < mapY(0);
    if (d === 1) return step ? SITE.reflect : SITE.lip;
    if (airR || d === 5) return SITE.outline;
    if (airL || d === 2) return SITE.steelL;
    if (step && d === 3) return x % 10 < 5 ? SITE.caution : SITE.cautionDark;
    const lx = x % 26, ly = y % 30;
    if (lx === 25 || ly === 29) return SITE.seam;
    if ((lx === 2 || lx === 22) && (ly === 3 || ly === 26)) return SITE.outline;
    return hash((x / 26) | 0, (y / 30) | 0) < 0.34 ? SITE.steelD : SITE.steel;
  }

  function wallColor(x, y, d, airL, airR) {
    if (d === 1) return SITE.lip;
    if (airR || airL) return SITE.steelL;
    const lx = x % 50;
    const rib = x < mapX(5) ? 42 : 5;
    if (y % 52 === 51 || lx === rib) return SITE.outline;
    if (lx === rib - 1 || y % 52 === 0) return SITE.steelL;
    if (y % 52 === 46 && (lx === 4 || lx === 45)) return SITE.seam;
    return SITE.steelD;
  }

  function gantryColor(x, y, d, airL, airR, airB) {
    if (d === 1) return SITE.lip;
    if (airB || airL || airR) return SITE.outline;
    if (d <= 4) return (x + d) % 12 < 6 ? SITE.caution : SITE.cautionDark;
    if (d === 5) return SITE.steelL;
    if (d === 7 && x % 18 === 4) return SITE.recess;
    return SITE.steelD;
  }

  const MATERIAL = [null, concreteColor, stationColor, gantryColor, wallColor];

  function siteRect(x, y, w, h, color, onSolid = true) {
    for (let py = Math.max(0, y); py < Math.min(MH, y + h); py++) {
      for (let px = Math.max(0, x); px < Math.min(MW, x + w); px++) {
        const i = py * MW + px;
        if ((solid[i] !== 0) === onSolid) mapBase[i] = color;
      }
    }
  }

  function siteLabel(text, x, y, color, onSolid = true) {
    for (const ch of text) {
      const glyph = FONT[ch];
      for (let v = 0; v < glyph.rows.length; v++) {
        for (let u = 0; u < glyph.w; u++) {
          if (glyph.rows[v][u] === '#') siteRect(x + u, y + v, 1, 1, color, onSolid);
        }
      }
      x += glyph.w + 1;
    }
  }

  function paintShaft() {
    const left = mapX(56), right = mapX(64), rim = mapY(0), bottom = mapY(-6);
    // The recessed back wall is decorative. The original shaft remains open.
    siteRect(left, rim, right - left, bottom - rim, SITE.shaftD, false);
    siteRect(left + 6, rim, right - left - 12, bottom - rim, SITE.shaft, false);
    for (let x = left + 11; x < right - 6; x += 9) {
      siteRect(x, rim + 29, 2, bottom - rim - 29, SITE.shaftD, false);
    }
    for (const x of [left - 20, right]) {
      for (let y = 0; y < 4; y++) {
        for (let dx = 0; dx < 20; dx++) {
          siteRect(x + dx, rim + 2 + y, 1, 1, (dx + y) % 10 < 5 ? SITE.caution : SITE.outline);
        }
      }
    }
    siteRect(left + 23, rim + 13, 34, 13, SITE.shaftD, false);
    siteLabel('SUMP', left + 28, rim + 16, SITE.steelL, false);
    siteRect(left + 7, bottom - 3, right - left - 14, 1, SITE.shaftL, false);
  }

  function paintObservation() {
    const left = mapX(81), top = mapY(14);
    const x = left + 12, y = top + 33;
    siteRect(x, y, 104, 31, SITE.outline);
    siteRect(x + 2, y + 2, 100, 25, SITE.glassD);
    for (let pane = 0; pane < 4; pane++) {
      const px = x + 3 + pane * 25;
      siteRect(px, y + 3, 23, 16, SITE.glass);
      siteRect(px, y + 3, 23, 1, SITE.glassL);
      for (let ry = 0; ry < 15; ry++) siteRect(px + 19 - ry, y + 4 + ry, 2, 1, SITE.glassL);
      siteRect(px + 4, y + 22, 3, 1, SITE.indicator);
    }
    siteRect(x + 1, y + 28, 102, 2, SITE.steelL);
    siteLabel('OBSERVATION', left + 13, top + 15, SITE.reflect);
    siteLabel('03', left + 102, top + 15, SITE.cautionLight);

    const hatch = left + 54, hatchY = mapY(0) - 35;
    siteRect(hatch, hatchY, 23, 35, SITE.outline);
    siteRect(hatch + 2, hatchY + 3, 19, 32, SITE.steelD);
    siteRect(hatch + 2, hatchY + 15, 19, 1, SITE.steelL);
    siteRect(hatch + 11, hatchY + 4, 1, 31, SITE.outline);
    siteRect(hatch + 25, hatchY + 10, 5, 10, SITE.outline);
    siteRect(hatch + 26, hatchY + 12, 3, 2, SITE.indicator);

    const mast = left + 78;
    siteRect(mast - 4, top - 3, 10, 3, SITE.steelD, false);
    siteRect(mast, top - 24, 2, 21, SITE.steelD, false);
    siteRect(mast - 3, top - 26, 8, 4, SITE.outline, false);
    siteRect(mast - 2, top - 26, 6, 2, SITE.caution, false);
  }

  function paintDockLabels() {
    const dockY = mapY(4);
    siteRect(62, dockY + 13, 57, 13, SITE.steelD);
    siteLabel('DOCK 01', 71, dockY + 16, SITE.reflect);
    const floorY = mapY(0);
    for (const [x, label] of [[205, 'CALIBRATION'], [469, 'LIFT BANK'], [644, 'RISER']]) {
      siteLabel(label, x, floorY + 16, SITE.reflect);
    }
    const pedestal = mapX(102), pedestalTop = mapY(3);
    siteRect(pedestal + 3, pedestalTop + 8, 14, 15, SITE.outline);
    siteRect(pedestal + 5, pedestalTop + 10, 10, 3, SITE.indicator);
    siteRect(pedestal + 5, pedestalTop + 16, 10, 1, SITE.steelL);
    siteRect(pedestal + 5, pedestalTop + 19, 10, 1, SITE.steelL);
  }

  function buildMap() {
    for (const [rx, ry, rw, rh, mat] of RECTS) {
      const x0 = Math.max(0, mapX(rx)), x1 = Math.min(MW, mapX(rx + rw));
      const y0 = Math.max(0, mapY(ry + rh)), y1 = Math.min(MH, mapY(ry));
      for (let y = y0; y < y1; y++) solid.fill(mat, y * MW + x0, y * MW + x1);
    }

    for (let x = 0; x < MW; x++) {
      let depth = 0;
      for (let y = 0; y < MH; y++) {
        const i = y * MW + x;
        const mat = solid[i];
        if (!mat) { depth = 0; continue; }
        depth++;
        const airL = x > 0 && !solid[i - 1];
        const airR = x < MW - 1 && !solid[i + 1];
        const airB = y < MH - 1 && !solid[i + MW];
        mapBase[i] = MATERIAL[mat](x, y, depth, airL, airR, airB);
      }
    }

    paintShaft();
    paintObservation();
    paintDockLabels();
    mapCol.set(mapBase);
  }

  function stain(x, y, ftype = 0) {
    if (x < 0 || x >= MW || y < 0 || y >= MH) return;
    const i = y * MW + x;
    if (!solid[i]) return;
    const fl = FLUIDS[ftype] || FLUIDS[0];
    const lvl = stainLvl[i] = Math.min(3, stainLvl[i] + 1);
    mapCol[i] = lvl === 1 ? mix(mapBase[i], fl.m, 0.72) : mix(mapBase[i], fl.d, lvl === 2 ? 0.82 : 0.92);
  }

  function scorch(mx, my) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = mx + dx, y = my + dy;
        if (x < 0 || x >= MW || y < 0 || y >= MH) continue;
        const i = y * MW + x;
        if (!solid[i] || hash(x + dy * 3, y - dx) < 0.25) continue;
        mapCol[i] = mix(mapCol[i], C.magmaO, 0.45);
      }
    }
  }

  function clearStains() {
    mapCol.set(mapBase);
    stainLvl.fill(0);
  }

  // ---------------------------------------------------------------- physics world

  const world = new P.World({ gravity: new P.Vec2(0, -GRAVITY) });
  const grabAnchor = world.createBody();
  const mapBody = world.createBody();
  for (const [rx, ry, rw, rh] of RECTS) {
    mapBody.createFixture({
      shape: new P.Box(rw / 2, rh / 2, new P.Vec2(rx + rw / 2, ry + rh / 2), 0),
      friction: 0.9,
      restitution: 0,
    });
  }
  mapBody.createFixture({ shape: new P.Box(MAP_W / 2, 3, new P.Vec2(MAP_W / 2, MAP_TOP + 3), 0), friction: 0.5 });

  // ---------------------------------------------------------------- trampoline
  // Open grass just left of spawn (x=30), against the small step, clear of trees and platform posts.
  const TRAMP = {
    x: 19.6,
    w: 7,
    y: 0,       // flat ground level
    h: 1.8,     // height of frame
    flex: 0,    // visual spring dip animation
    bounceAt: {}, // last bounce time per connected body-part group, so detached limbs bounce on their own
  };

  const trampBody = world.createBody();
  const trampBedFixture = trampBody.createFixture({
    shape: new P.Box(TRAMP.w / 2, 0.35, new P.Vec2(TRAMP.x + TRAMP.w / 2, TRAMP.y + TRAMP.h - 0.25), 0),
    friction: 0.2,
    restitution: 0,
  });
  trampBedFixture.setUserData({ isTrampoline: true });
  // Trampoline leg collision so parts don't get stuck under
  trampBody.createFixture({
    shape: new P.Box(0.2, (TRAMP.h - 0.5) / 2, new P.Vec2(TRAMP.x + 0.6, (TRAMP.h - 0.5) / 2), 0),
    friction: 0.6,
  });
  trampBody.createFixture({
    shape: new P.Box(0.2, (TRAMP.h - 0.5) / 2, new P.Vec2(TRAMP.x + TRAMP.w - 0.6, (TRAMP.h - 0.5) / 2), 0),
    friction: 0.6,
  });

  let doll = null;
  let grab = null, grabPointer = null;
  let simTime = 0;
  const pointer = { x: 0, y: 0 };
  const ground = { hit: false, y: 0 };
  const impacts = [];

  world.on('begin-contact', (contact) => {
    const fixA = contact.getFixtureA(), fixB = contact.getFixtureB();
    const bodyA = fixA.getBody(), bodyB = fixB.getBody();
    const dataA = bodyA.getUserData(), dataB = bodyB.getUserData();
    const partA = dataA?.doll ? dataA : null, partB = dataB?.doll ? dataB : null;
    if (!contact.getManifold().pointCount) return;
    const launched = queuePropBounce(contact, dataA, dataB);
    if (launched || !!partA === !!partB || dataA?.def?.soft || dataB?.def?.soft) return;

    // Check if hitting the trampoline bed!
    const isTramp = (fixA.getUserData() && fixA.getUserData().isTrampoline) ||
                    (fixB.getUserData() && fixB.getUserData().isTrampoline);
    if (isTramp) {
      triggerTrampolineBounce(partA || partB);
      return; // Do not register injury impact when bouncing on trampoline!
    }

    const wm = contact.getWorldManifold(null);
    if (!wm) return;
    const point = wm.points[0];
    const va = bodyA.getLinearVelocityFromWorldPoint(point);
    const vb = bodyB.getLinearVelocityFromWorldPoint(point);
    const speed = (va.x - vb.x) * wm.normal.x + (va.y - vb.y) * wm.normal.y;
    if (speed < 8) return;
    const sign = partA ? -1 : 1;
    impacts.push({ part: partA || partB, x: point.x, y: point.y, nx: wm.normal.x * sign, ny: wm.normal.y * sign, speed });
  });

  function destroySpine(targetDoll) {
    if (!targetDoll || !targetDoll.spine) return;
    for (const j of targetDoll.spine.joints) {
      try { world.destroyJoint(j); } catch (err) { /* already removed */ }
    }
    for (const b of targetDoll.spine.bodies) world.destroyBody(b);
    targetDoll.spine = null;
  }

  function spawnDoll() {
    releaseGrab();
    if (doll) {
      destroySpine(doll);
      for (const id in doll.parts) world.destroyBody(doll.parts[id].body);
    }
    impacts.length = 0;
    fxParticles.length = 0;
    fxRings.length = 0;
    fxBolts.length = 0;
    shurikens.length = 0;
    afterimages.length = 0;

    const variant = noobProfile(selectedNoob);
    const custom = selectedNoob === 'custom' ? customNoob : null;
    const fresh = { parts: {}, joints: {}, mass: 0, hp: variant.maxHp, maxHp: variant.maxHp, custom,
      damageScale: variant.damageScale, dismemberForce: variant.dismemberForce,
      gravityScale: variant.gravityScale, recoverScale: variant.recoverScale,
      bounceBoost: variant.bounceBoost, fluid: variant.fluid, armored: variant.armored,
      capM: variant.capM, capO: variant.capO, bruise: variant.bruise, bruiseD: variant.bruiseD,
      messages: variant.messages, variant: selectedNoob, mode: 'standing', strength: 1,
      timer: 0, face: 'happy', mouthOpen: false, tornCount: 0, spine: null,
      abilityAcc: 0, afterimageAcc: 0, lastDodge: -10, lastBlast: -10, hoverY: null };
    for (const id in PART_DEFS) {
      const def = PART_DEFS[id];
      const body = world.createBody({
        type: 'dynamic',
        position: new P.Vec2(SPAWN_X + def.x, STAND_HEIGHT + def.y),
        bullet: true,
        gravityScale: variant.gravityScale,
        linearDamping: variant.linearDamping,
        angularDamping: 0.6,
      });
      body.createFixture({
        shape: new P.Box(id === 'torso' ? def.hw : def.hw - LIMB_INSET, def.hh),
        density: variant.density || 1,
        friction: variant.friction,
        restitution: variant.restitution,
        filterCategoryBits: 0x0002,
        filterMaskBits: 0x0007,
      });
      const style = custom ? outfitKey(custom, id) : selectedNoob;
      const base = outfitTexture(selectedNoob, id, custom);
      const part = {
        id, def, body, doll: fresh, base,
        marks: new Uint8Array(def.w * def.h),
        tornEnds: [],
        tornSprite: null,
        tex: { w: def.w, h: def.h, d: base.slice() },
        skin: def.ramp === 'skin',
        outline: NOOB_TYPES[style].outline || RAMP[def.ramp].o,
        wounds: [],
        lastHit: -1,
      };
      body.setUserData(part);
      fresh.mass += body.getMass();
      fresh.parts[id] = part;
    }
    for (const j of JOINT_DEFS) {
      fresh.joints[j.id] = world.createJoint(new P.RevoluteJoint({
        enableLimit: true,
        lowerAngle: j.lo,
        upperAngle: j.hi,
        enableMotor: true,
        motorSpeed: 0,
        maxMotorTorque: j.stiff,
      }, fresh.parts[j.a].body, fresh.parts[j.b].body, new P.Vec2(SPAWN_X + j.x, STAND_HEIGHT + j.y)));
    }
    doll = fresh;
    hint.textContent = HINT_IDLE;
    bubble.active = false;
    bubble.priority = 0;
    bubble.gap = 0;
    bubble.idle = 0;
    grabClock = 0;
    grabWarned = false;
  }

  function buildTornSprite(part) {
    const bw = part.def.w, bh = part.def.h;
    const sw = bw + TORN_PAD * 2, sh = bh + TORN_PAD * 2;
    let sp = part.tornSprite;
    if (!sp) {
      sp = { w: sw, h: sh, hw: sw / 2, hh: sh / 2, d: new Uint32Array(sw * sh), kind: new Uint8Array(sw * sh) };
      part.tornSprite = sp;
    }
    const { d, kind } = sp;
    d.fill(0);
    kind.fill(0);

    for (let v = 0; v < bh; v++) {
      for (let u = 0; u < bw; u++) {
        const c = part.tex.d[v * bw + u];
        if (!c) continue;
        const si = (TORN_PAD + v) * sw + (TORN_PAD + u);
        d[si] = c;
        kind[si] = 1;
      }
    }

    const idx = (u, v) => (TORN_PAD + v) * sw + (TORN_PAD + u);
    const inBounds = (u, v) => {
      const sx = TORN_PAD + u, sy = TORN_PAD + v;
      return sx >= 0 && sx < sw && sy >= 0 && sy < sh;
    };
    const carve = (u, v) => {
      if (!inBounds(u, v)) return;
      const i = idx(u, v);
      d[i] = 0; kind[i] = 0;
    };
    const setMeat = (u, v, c) => {
      if (!inBounds(u, v)) return;
      const i = idx(u, v);
      d[i] = c; kind[i] = 2;
    };
    const setBone = (u, v, c) => {
      if (!inBounds(u, v)) return;
      const i = idx(u, v);
      d[i] = c; kind[i] = 3;
    };
    const stainRim = (u, v, c) => {
      if (!inBounds(u, v)) return;
      const i = idx(u, v);
      if (kind[i] === 1) d[i] = c;
    };

    const drawBoneCell = (u, v, shade) => {
      setBone(u, v, shade === 'L' ? C.boneL : shade === 'D' ? C.boneD : C.bone);
    };

    const drawLimbEnd = (type) => {
      const mirrorX = part.id.endsWith('R');
      const mapU = (u) => (mirrorX ? bw - 1 - u : u);
      const isBottom = type === 'bottom';
      const mapV = (v) => (isBottom ? bh - 1 - v : v);
      const isSplinter = type === 'topSplinter';

      // Ragged cut profile eating into the flat box edge so skin/cloth visibly rips open.
      const cut = isSplinter
        ? [0, 1, 2, 3, 4, 4, 3, 1, 2, 0]
        : [1, 0, 2, 3, 4, 4, 3, 2, 0, 1];

      for (let u = 0; u < bw; u++) {
        const ru = mapU(u);
        const depth = cut[u];
        for (let v = 0; v < depth; v++) carve(ru, mapV(v));
        for (let v = depth; v < depth + 2 && v < bh; v++) {
          const inner = u >= 2 && u <= 7;
          if (inner) setMeat(ru, mapV(v), v === depth ? C.meatD : C.meat);
          else stainRim(ru, mapV(v), v === depth ? C.bloodD : C.blood);
        }
        if (depth + 2 < bh && u >= 2 && u <= 7) stainRim(ru, mapV(depth + 2), C.bloodD);
      }

      // Exposed blood-soaked meat pocket framing the bone shaft inside the limb.
      for (let v = 1; v <= 3; v++) {
        for (let u = 3; u <= 6; u++) setMeat(mapU(u), mapV(v), v === 3 || u === 3 || u === 6 ? C.meatD : C.meat);
      }

      // Draw protruding bone with consistent top-left highlight regardless of tear direction.
      const plotBone = (u, v, shade) => {
        const pu = mapU(u), pv = mapV(v);
        let s = shade;
        if (isBottom) s = shade === 'L' ? 'B' : shade === 'D' ? 'D' : 'B';
        if (mirrorX && !isBottom && shade === 'L' && u >= 5) s = 'B';
        drawBoneCell(pu, pv, s);
      };

      if (isSplinter) {
        const shape = [
          [-4, [[4, 'L']]],
          [-3, [[4, 'L'], [5, 'B']]],
          [-2, [[3, 'L'], [4, 'B'], [5, 'D']]],
          [-1, [[3, 'L'], [4, 'B'], [5, 'D']]],
          [0, [[3, 'L'], [4, 'B'], [5, 'D']]],
          [1, [[4, 'L'], [5, 'D']]],
          [2, [[4, 'B'], [5, 'D']]],
        ];
        for (const [v, cols] of shape) for (const [u, s] of cols) plotBone(u, v, s);
      } else {
        const shape = [
          [-4, [[2, 'L'], [3, 'L'], [6, 'B'], [7, 'D']]],
          [-3, [[2, 'L'], [3, 'B'], [4, 'L'], [5, 'B'], [6, 'B'], [7, 'D']]],
          [-2, [[3, 'L'], [4, 'B'], [5, 'B'], [6, 'D']]],
          [-1, [[4, 'L'], [5, 'D']]],
          [0, [[4, 'L'], [5, 'D']]],
          [1, [[4, 'L'], [5, 'D']]],
          [2, [[4, 'B'], [5, 'D']]],
        ];
        for (const [v, cols] of shape) {
          for (const [u, s] of cols) {
            const topLit = !isBottom ? s : (v <= -3 ? (s === 'L' ? 'B' : 'D') : s);
            plotBone(u, v, topLit);
          }
        }
      }
    };

    const drawTorsoTear = (type) => {
      if (type === 'shoulderL' || type === 'shoulderR') {
        const right = type === 'shoulderR';
        const mapU = (u) => (right ? bw - 1 - u : u);
        // Carve ripped shirt shoulder opening and reveal bloody socket + clavicle/rib tips.
        const carveRows = [[2, 1], [3, 2], [4, 3], [5, 3], [6, 3], [7, 2], [8, 1]];
        for (const [v, stopU] of carveRows) {
          for (let u = 0; u < stopU; u++) carve(mapU(u), v);
          for (let u = stopU; u < stopU + 4; u++) setMeat(mapU(u), v, u <= stopU + 1 ? C.meatD : C.meat);
          stainRim(mapU(stopU + 4), v, RAMP.shirt.o);
          stainRim(mapU(stopU + 5), v, C.bloodD);
        }
        stainRim(mapU(0), 1, C.bloodD);
        stainRim(mapU(1), 1, C.blood);
        stainRim(mapU(0), 8, C.bloodD);
        stainRim(mapU(1), 9, C.blood);

        // Exposed clavicle + upper rib tips aligned cleanly with chest ribcage.
        for (const [u, v, s] of [
          [2, 4, 'L'], [3, 4, 'L'], [4, 4, 'B'], [5, 4, 'D'],
          [3, 6, 'L'], [4, 6, 'B'], [5, 6, 'D'],
          [4, 9, 'L'], [5, 9, 'D'],
        ]) drawBoneCell(mapU(u), v, s);

        // Protruding shoulder socket bone head.
        const socket = [
          [-3, [[4, 'L'], [5, 'D']]],
          [-2, [[3, 'L'], [4, 'L'], [5, 'B'], [6, 'D']]],
          [-1, [[3, 'L'], [4, 'B'], [5, 'B'], [6, 'D']]],
          [0, [[4, 'L'], [5, 'D']]],
          [1, [[4, 'L'], [5, 'D']]],
        ];
        for (const [u, rows] of socket) for (const [v, s] of rows) drawBoneCell(mapU(u), v, s);
      } else if (type === 'hipL' || type === 'hipR') {
        const right = type === 'hipR';
        const mapU = (u) => (right ? bw - 1 - u : u);
        // Carve ripped waist opening at bottom of torso shirt.
        const cutBottom = [19, 18, 17, 16, 16, 16, 17, 18, 19];
        for (let u = 0; u < cutBottom.length; u++) {
          const topV = cutBottom[u];
          for (let v = topV; v < bh; v++) carve(mapU(u), v);
          for (let v = Math.max(13, topV - 3); v < topV; v++) {
            setMeat(mapU(u), v, v >= topV - 1 ? C.meatD : C.meat);
          }
          stainRim(mapU(u), topV - 4, RAMP.shirt.o);
          stainRim(mapU(u), topV - 5, C.bloodD);
        }
        // Exposed pelvic iliac bone inside waist cavity + protruding femur socket down.
        for (const [u, v, s] of [
          [2, 15, 'L'], [3, 15, 'L'], [4, 15, 'B'], [5, 15, 'B'], [6, 15, 'D'],
          [3, 16, 'B'], [4, 16, 'L'], [5, 16, 'D'], [6, 16, 'D'],
          [4, 17, 'L'], [5, 17, 'D'],
          [4, 18, 'L'], [5, 18, 'D'],
          [4, 19, 'L'], [5, 19, 'D'],
          [3, 20, 'L'], [4, 20, 'B'], [5, 20, 'B'], [6, 20, 'D'],
          [3, 21, 'B'], [4, 21, 'D'], [5, 21, 'D'], [6, 21, 'D'],
        ]) drawBoneCell(mapU(u), v, s);
      } else if (type === 'neck') {
        // Ripped collar crater at top of torso where the spinal cord exits.
        const cutTop = [0, 1, 2, 3, 3, 3, 2, 1, 0];
        for (let i = 0; i < cutTop.length; i++) {
          const u = 6 + i, depth = cutTop[i];
          for (let v = 0; v < depth; v++) carve(u, v);
          for (let v = depth; v < depth + 2; v++) setMeat(u, v, v === depth ? C.meatD : C.meat);
          stainRim(u, depth + 2, C.bloodD);
        }
        for (let u = 8; u <= 11; u++) setMeat(u, 2, C.meatD);
        drawBoneCell(9, 1, 'L'); drawBoneCell(10, 1, 'D');
        drawBoneCell(9, 2, 'B'); drawBoneCell(10, 2, 'D');
      }
    };

    if (part.id === 'torso') {
      // If 2+ limb sockets (non-neck) are torn off the torso, rip the front of the shirt open to show the ribcage/spine/pelvis.
      const limbTears = part.tornEnds.filter((t) => t !== 'neck').length;
      if (limbTears >= 2) {
        const chest = [
          [3, 7, 12], [4, 5, 14], [5, 4, 15], [6, 4, 15], [7, 4, 15],
          [8, 4, 15], [9, 5, 14], [10, 4, 15], [11, 4, 15], [12, 5, 14],
          [13, 5, 14], [14, 4, 15], [15, 4, 15], [16, 5, 14],
        ];
        for (const [v, x0, x1] of chest) {
          stainRim(x0 - 1, v, RAMP.shirt.o);
          stainRim(x1 + 1, v, RAMP.shirt.o);
          stainRim(x0 - 2, v, C.bloodD);
          stainRim(x1 + 2, v, C.bloodD);
          for (let u = x0; u <= x1; u++) {
            const edge = u <= x0 + 1 || u >= x1 - 1 || v === 3 || v === 16;
            setMeat(u, v, edge ? C.meat : C.meatD);
          }
        }
        // Central sternum / spine column.
        for (let v = 3; v <= 16; v++) {
          const seg = v === 5 || v === 8 || v === 11 || v === 14;
          drawBoneCell(9, v, seg ? 'B' : 'L');
          drawBoneCell(10, v, seg ? 'D' : 'B');
        }
        // Collarbones.
        for (const [u, v, s] of [
          [5, 4, 'L'], [6, 4, 'L'], [7, 4, 'B'], [8, 4, 'B'],
          [11, 4, 'B'], [12, 4, 'B'], [13, 4, 'D'], [14, 4, 'D'],
        ]) drawBoneCell(u, v, s);
        // Four pairs of curved ivory ribs separated by dark crimson muscle gaps.
        for (const [v, reach] of [[6, 5], [9, 5], [12, 5], [15, 4]]) {
          for (let i = 1; i <= reach; i++) {
            const dy = i >= 4 ? 1 : 0;
            drawBoneCell(9 - i, v + dy, i <= 2 ? 'L' : 'B');
            drawBoneCell(10 + i, v + dy, i >= reach ? 'D' : 'B');
          }
        }
        // Pelvis arch at bottom of chest opening.
        for (let u = 6; u <= 13; u++) {
          drawBoneCell(u, 16, u <= 9 ? 'B' : 'D');
        }
      }
      for (const type of part.tornEnds) drawTorsoTear(type);
    } else if (part.id === 'head') {
      // Torn bloody skull base when ripped off with the spinal cord attached.
      for (let u = 2; u <= 9; u++) {
        const edge = u === 2 || u === 9;
        setMeat(u, bh - 1, edge ? C.meatD : C.meat);
        setMeat(u, bh - 2, C.meatD);
        stainRim(u, bh - 3, C.bloodD);
      }
      drawBoneCell(5, bh, 'L'); drawBoneCell(6, bh, 'D');
      drawBoneCell(5, bh - 1, 'B'); drawBoneCell(6, bh - 1, 'D');
    } else {
      for (const type of part.tornEnds) drawLimbEnd(type);
      // If both ends of a limb are severed, rip a narrow bloody gash down the middle showing the internal bone shaft.
      if (part.tornEnds.length >= 2) {
        for (let v = 3; v <= 6; v++) {
          setMeat(3, v, C.meatD);
          setMeat(6, v, C.meatD);
          stainRim(2, v, C.bloodD);
          stainRim(7, v, C.blood);
          drawBoneCell(4, v, 'L');
          drawBoneCell(5, v, 'D');
        }
      }
    }

    // Separate bone cleanly from bright skin/cloth anywhere bone sits directly against intact pixels,
    // and paint crisp 1px 4-connected outer outlines around the actual torn silhouette.
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = y * sw + x;
        if (kind[i] === 1) {
          let touchesBone = false;
          for (const [dx, dy] of dirs) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && nx < sw && ny >= 0 && ny < sh && kind[ny * sw + nx] === 3) {
              touchesBone = true;
              break;
            }
          }
          if (touchesBone) d[i] = C.meatD;
        }
      }
    }
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = y * sw + x;
        if (kind[i] !== 0) continue;
        let hasBone = false, hasMeat = false, hasBody = false;
        for (const [dx, dy] of dirs) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= sw || ny < 0 || ny >= sh) continue;
          const nk = kind[ny * sw + nx];
          if (nk === 3) hasBone = true;
          else if (nk === 2) hasMeat = true;
          else if (nk === 1) hasBody = true;
        }
        if (hasBone) d[i] = C.boneO;
        else if (hasMeat) d[i] = C.meatO;
        else if (hasBody) d[i] = part.outline;
      }
    }
  }

  function markTorn(part, tearType) {
    if (!part.tornEnds.includes(tearType)) part.tornEnds.push(tearType);
    compose(part);
  }

  function compose(part) {
    const { base, marks, tex } = part;
    const dObj = part.doll || doll;
    const fl = FLUIDS[dObj ? dObj.fluid : 0] || FLUIDS[0];
    const br = (dObj && dObj.bruise) || C.bruise;
    const brD = (dObj && dObj.bruiseD) || C.bruiseD;
    for (let i = 0; i < base.length; i++) {
      const b = base[i], m = marks[i];
      if (!b || !m) tex.d[i] = b;
      else if (m === 4) tex.d[i] = fl.d;
      else if (m === 3) tex.d[i] = fl.m;
      else if (part.skin || (dObj && dObj.bruise)) tex.d[i] = mix(b, m === 2 ? brD : br, m === 2 ? 0.62 : 0.42);
      else tex.d[i] = mix(b, C.scuff, m === 2 ? 0.62 : 0.4);
    }
    if (part.tornEnds.length) buildTornSprite(part);
  }

  function paintMark(part, u, v, radius, wound, strong) {
    const { w, h } = part.tex;
    const r = Math.ceil(radius);
    for (let y = Math.max(0, v - r); y <= Math.min(h - 1, v + r); y++) {
      for (let x = Math.max(0, u - r); x <= Math.min(w - 1, u + r); x++) {
        const dist = Math.hypot(x - u, y - v);
        if (dist > radius) continue;
        const f = dist / radius;
        if (f > 0.75 && Math.random() < 0.4) continue;
        const lvl = wound ? (f <= 0.4 ? 4 : f <= 0.7 ? 3 : 2) : (strong && f <= 0.55 ? 2 : 1);
        const i = y * w + x;
        if (lvl > part.marks[i]) part.marks[i] = lvl;
      }
    }
    compose(part);
  }

  function refreshHead() {
    const head = doll.parts.head;
    head.base = outfitTexture(doll.variant, 'head', doll.custom, doll.face, doll.mouthOpen);
    compose(head);
  }

  function setMouth(open) {
    if (!doll || doll.mouthOpen === open) return;
    doll.mouthOpen = open;
    refreshHead();
  }

  function updateFace() {
    const face = doll.mode === 'dead' ? 'dead'
      : doll.mode === 'limp' ? 'dizzy'
      : doll.hp / doll.maxHp > 0.65 ? 'happy' : doll.hp / doll.maxHp > 0.35 ? 'worried' : 'hurt';
    if (face === doll.face) return;
    doll.face = face;
    refreshHead();
  }

  function setMode(mode) {
    if (doll.mode === mode) return;
    doll.mode = mode;
    doll.timer = 0;
    if (mode === 'rising') doll.strength = 0;
    if (mode === 'limp' || mode === 'dead') {
      for (const j of JOINT_DEFS) {
        if (!doll.joints[j.id]) continue;
        doll.joints[j.id].setMotorSpeed(0);
        doll.joints[j.id].setMaxMotorTorque(j.drag);
      }
    }
    if (mode === 'dead') {
      hint.textContent = 'Oof. Press Reset';
      bubble.active = false;
      bubble.priority = 0;
      setMouth(false);
      // A last groan from the same voice, a beat after the hit. If he just screamed from a torn limb, that is enough.
      cry('scream', 0.8, 0.85, true, 0.25);
    } else if (mode === 'rising') {
      playSound('cloth', 0.5);
    } else if (mode === 'standing') {
      playSound('cloth', 0.7);
      playSound('grass', 0.5, 1, 0, 0.06);
      say(noobLine('stand'), 0.8, 'happy');
    }
    updateFace();
  }

  // ---------------------------------------------------------------- sound

  const sounds = {};
  const lastPlay = {};
  const MASTER_VOLUME = 0.8;
  let actx = null, master = null, limiter = null, decoder = null;
  let activeVoices = 0;
  let pendingImpact = null, lastImpactAt = 0, lastImpactForce = 0;
  let lastVoice = -10;
  let muted = false;
  try { muted = localStorage.getItem('ragdoll-muted') === '1'; } catch (e) { /* private mode */ }

  function decodeSound(arrayBuffer) {
    return new Promise((resolve, reject) => {
      if (!decoder) {
        const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!Offline) { reject(new Error('no decoder')); return; }
        decoder = new Offline(1, 1, 44100);
      }
      const p = decoder.decodeAudioData(arrayBuffer, resolve, reject);
      if (p && typeof p.then === 'function') p.then(resolve, reject);
    });
  }

  function registerSound(name, buffer) {
    const data = buffer.getChannelData(0);
    const rate = buffer.sampleRate;
    let peak = 0, first = -1, last = 0;
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
      if (a > 0.004) { if (first < 0) first = i; last = i; }
    }
    if (first < 0 || peak < 0.0005) return;
    const norm = Math.pow(10, SFX[name].peak / 20) / peak;
    // Play only the audible part so the padding that keeps short MP3s decodable is never heard.
    (sounds[name] || (sounds[name] = [])).push({
      buffer, norm,
      lead: Math.max(0, first / rate - 0.002),
      dur: Math.min(buffer.duration - first / rate + 0.002, (last - first) / rate + 0.04),
    });
  }

  function loadSounds() {
    for (const name in SFX) {
      for (const file of SFX[name].files) {
        fetch(`./sfx/${file}.mp3`)
          .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
          .then(decodeSound)
          .then((buffer) => registerSound(name, buffer))
          .catch(() => {});
      }
    }
  }

  // Browsers only allow audio after a user gesture, so the context is created on the first one.
  function unlockAudio() {
    if (!actx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try {
        actx = new Ctx();
        // Gentle limiter so stacked hits never clip but single impacts keep their punch.
        limiter = actx.createDynamicsCompressor();
        limiter.threshold.value = -10;
        limiter.knee.value = 10;
        limiter.ratio.value = 3;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.2;
        master = actx.createGain();
        master.gain.value = muted ? 0 : MASTER_VOLUME;
        master.connect(limiter);
        limiter.connect(actx.destination);
      } catch (e) { actx = null; return; }
    }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
  }

  // Plays one recording from a category. Pitch is left alone (2% wobble at most) so nothing sounds processed.
  function playSound(name, gain = 1, rate = 1, pan = 0, delay = 0) {
    if (!actx || muted || !sounds[name]) return false;
    const now = actx.currentTime;
    if (now - (lastPlay[name] || -1) < SFX[name].gap || activeVoices >= 8) return false;
    lastPlay[name] = now;
    const list = sounds[name];
    let pick = list[(Math.random() * list.length) | 0];
    if (list.length > 1 && pick === list.last) pick = list[(list.indexOf(pick) + 1) % list.length];
    list.last = pick;
    const src = actx.createBufferSource();
    src.buffer = pick.buffer;
    src.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 0.04);
    const g = actx.createGain();
    g.gain.value = gain * pick.norm;
    src.connect(g);
    let out = g;
    if (actx.createStereoPanner) {
      const p = actx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      out = p;
    }
    out.connect(master);
    activeVoices++;
    src.onended = () => { activeVoices--; out.disconnect(); };
    src.start(now + delay, pick.lead, pick.dur);
    return true;
  }

  // Pain is voiced by one recorded actor. He stays quiet unless it hurts, and never grunts twice in a row.
  function cry(name, gain = 1, rate = 1, force = false, delay = 0) {
    if (!actx || muted) return false;
    const now = actx.currentTime;
    if (!force && now - lastVoice < 0.7) return false;
    if (doll.custom?.voice === 'quiet') return false;
    const pitch = doll.custom ? doll.custom.pitch * CUSTOM_VOICE_RATES[doll.custom.voice] : 1;
    const ok = playSound(name, gain, rate * pitch, panFor(doll.parts.head.body.getPosition().x), delay);
    if (ok) lastVoice = now + delay;
    return ok;
  }

  // Classic cartoon spring boing: rapidly modulating upward frequency sweep
  function playSpringBoing(pan = 0) {
    if (!actx || muted) return;
    const now = actx.currentTime;
    const osc = actx.createOscillator();
    const lfo = actx.createOscillator();
    const lfoGain = actx.createGain();
    const gainNode = actx.createGain();

    osc.type = 'sine';
    // Frequency sweeps from low boing ~140Hz up to ~650Hz
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.38);

    // LFO for the spring coil wobbling effect
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, now);
    lfo.frequency.linearRampToValueAtTime(14, now + 0.38);

    lfoGain.gain.setValueAtTime(45, now);
    lfoGain.gain.exponentialRampToValueAtTime(4, now + 0.38);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.38, now + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc.connect(gainNode);
    let out = gainNode;
    if (actx.createStereoPanner) {
      const p = actx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      gainNode.connect(p);
      out = p;
    }
    out.connect(master);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.45);
    lfo.stop(now + 0.45);
  }

  function routeOut(node, pan) {
    let out = node;
    if (actx.createStereoPanner) {
      const p = actx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      node.connect(p);
      out = p;
    }
    out.connect(master);
  }

  function playMetalClang(pan = 0, vol = 1) {
    if (!actx || muted) return;
    const now = actx.currentTime;
    for (const [freq, dur, gVal] of [[420, 0.28, 0.16], [695, 0.22, 0.12], [1180, 0.14, 0.08]]) {
      const osc = actx.createOscillator(), g = actx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * (0.96 + Math.random() * 0.08), now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + dur);
      g.gain.setValueAtTime(gVal * vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g); routeOut(g, pan);
      osc.start(now); osc.stop(now + dur + 0.02);
    }
  }

  function playElectricZap(pan = 0) {
    if (!actx || muted) return;
    const now = actx.currentTime;
    const osc = actx.createOscillator(), g = actx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.16);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g); routeOut(g, pan);
    osc.start(now); osc.stop(now + 0.2);
  }

  function playSlimeBoing(pan = 0, pitch = 1) {
    if (!actx || muted) return;
    const now = actx.currentTime;
    const osc = actx.createOscillator(), g = actx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(520 * pitch, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(240 * pitch, now + 0.26);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g); routeOut(g, pan);
    osc.start(now); osc.stop(now + 0.3);
  }

  function playBoom(pan = 0) {
    if (!actx || muted) return;
    const now = actx.currentTime;
    const osc = actx.createOscillator(), g = actx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(g); routeOut(g, pan);
    osc.start(now); osc.stop(now + 0.42);
  }

  function playGhostWail(pan = 0) {
    if (!actx || muted) return;
    const now = actx.currentTime;
    const osc = actx.createOscillator(), lfo = actx.createOscillator(), lg = actx.createGain(), g = actx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.42);
    lfo.frequency.value = 11;
    lg.gain.value = 28;
    lfo.connect(lg); lg.connect(osc.frequency);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(g); routeOut(g, pan);
    osc.start(now); lfo.start(now);
    osc.stop(now + 0.46); lfo.stop(now + 0.46);
  }

  function panFor(worldX) {
    return W > 0 ? clamp(((worldX * PPS - viewX) / W) * 2 - 1, -1, 1) * 0.6 : 0;
  }

  function surfaceAt(hit) {
    for (const [ox, oy] of [[0, 0], [-hit.nx * 0.2, -hit.ny * 0.2], [hit.nx * 0.2, hit.ny * 0.2]]) {
      const mx = Math.floor((hit.x + ox) * PPS), my = Math.floor((MAP_TOP - (hit.y + oy)) * PPS);
      if (mx >= 0 && mx < MW && my >= 0 && my < MH && solid[my * MW + mx]) return solid[my * MW + mx];
    }
    return 0;
  }

  // All parts still joined to the part that hit the trampoline. A torn-off limb is its own group,
  // so it bounces alone instead of dragging the whole body with it.
  function connectedPartIds(hitPart) {
    const ids = new Set([hitPart.id]);
    const queue = [hitPart.id];
    while (queue.length) {
      const cur = queue.shift();
      for (const j of JOINT_DEFS) {
        if (!doll.joints[j.id]) continue;
        let next = null;
        if (j.a === cur) next = j.b;
        else if (j.b === cur) next = j.a;
        if (next && !ids.has(next)) { ids.add(next); queue.push(next); }
      }
    }
    return ids;
  }

  function triggerTrampolineBounce(hitPart) {
    if (!doll || !hitPart) return;
    const ids = connectedPartIds(hitPart);
    const key = [...ids].sort().join('|');
    const now = simTime;
    if (now - (TRAMP.bounceAt[key] || -10) < 0.12) return;
    TRAMP.bounceAt[key] = now;
    TRAMP.flex = 1.0; // trigger visual spring dip

    const isMain = ids.has('torso');
    const trampCenterX = TRAMP.x + TRAMP.w / 2;
    const pan = panFor(trampCenterX);
    playSpringBoing(pan);
    playSound('whoosh', isMain ? 0.9 : 0.5, 1.1, pan);

    // Launch velocity: massive upward shot! Only the parts that hit (and what is still attached to them).
    const gravFactor = Math.sqrt(clamp(doll.gravityScale || 1, 0.2, 1.5));
    const baseLaunchY = 85 * gravFactor * (doll.bounceBoost || 1);
    for (const id of ids) {
      const part = doll.parts[id];
      if (!part) continue;
      const b = part.body;
      const v = b.getLinearVelocity();
      const p = b.getPosition();
      // slight horizontal bias based on where on the trampoline bed you landed
      const offsetRatio = (p.x - trampCenterX) / (TRAMP.w / 2);
      const launchX = v.x * 0.6 + offsetRatio * 18;
      const launchY = Math.max(baseLaunchY, -v.y * 1.35 + 55 * gravFactor);
      b.setLinearVelocity(new P.Vec2(clamp(launchX, -45, 45), clamp(launchY, 35, 125)));
      b.setAngularVelocity(b.getAngularVelocity() * 0.5 + (Math.random() - 0.5) * 6);
      b.setAwake(true);
    }

    if (isMain && !reducedMotion) shake = Math.max(shake, 2.5);

    if (isMain && doll.mode !== 'dead') {
      say(noobLine('bounce'), 2.5, 'happy');
    }
  }

  // A slam is usually several contacts a few milliseconds apart. Keep the strongest one, wait a moment to
  // see whether a harder hit follows, then play a single recording for it.
  function queueImpact(force, hit) {
    if (!pendingImpact) pendingImpact = { force, hit, t: performance.now() };
    else if (force > pendingImpact.force) { pendingImpact.force = force; pendingImpact.hit = hit; }
  }

  function flushImpact() {
    if (!pendingImpact || performance.now() - pendingImpact.t < 28) return;
    const { force, hit } = pendingImpact;
    pendingImpact = null;
    const now = performance.now();
    // While tumbling, smaller follow-up contacts stay silent; a clearly harder hit always plays.
    if (now - lastImpactAt < 85 && force < lastImpactForce * 1.4) return;
    lastImpactAt = now;
    lastImpactForce = force;
    const pan = panFor(hit.x);
    const mat = surfaceAt(hit);
    const hard = mat === STONE || mat === ROCK;
    // Loudness follows impact force: a light touch is quiet, a full slam is the loudest thing in the mix.
    const vol = clamp((force - 4) / 44, 0.25, 1);
    const body = force < 26 ? 'pat' : force < 42 ? (hard ? 'hard' : 'thud') : (hard ? 'slamHard' : 'slam');
    playSound(body, vol, 1, pan);
    if (mat === WOOD) playSound('wood', vol * 0.5, 1, pan);
    else if (mat === GRASS && force >= 26) playSound('grass', vol * 0.45, 1, pan, 0.012);
    if (force >= 44) {
      cry('gruntHeavy', vol);
      say(noobLine('heavy'), 2, 'pain');
    } else if (force >= 28) {
      cry('grunt', vol);
      say(noobLine('medium'), 1.4, 'pain');
    } else if (force >= 20) {
      cry('gruntLight', vol);
      say(noobLine('light'), 1, 'dizzy');
    }
  }

  // ---------------------------------------------------------------- speech

  const bubble = { active: false, lines: [], total: 0, shown: 0, hold: 0, priority: 0, mood: 'happy', lastLine: '', gap: 0, idle: 0, lastIdle: -100, w: 0, h: 0 };
  let grabClock = 0, grabWarned = false;

  function glyphOf(ch) { return FONT[ch] || FONT['?']; }

  function textWidth(str) {
    let w = 0;
    for (const ch of str) w += glyphOf(ch).w + 1;
    return Math.max(0, w - 1);
  }

  function wrapText(text, maxWidth) {
    const lines = [];
    let cur = '';
    for (const word of text.trim().toUpperCase().split(/\s+/)) {
      const next = cur ? cur + ' ' + word : word;
      if (textWidth(next) <= maxWidth) {
        cur = next;
        continue;
      }
      if (cur) lines.push(cur);
      cur = '';
      for (const ch of word) {
        if (cur && textWidth(cur + ch) > maxWidth) {
          lines.push(cur);
          cur = '';
        }
        cur += ch;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function pickLine(list) {
    let line;
    do { line = list[(Math.random() * list.length) | 0]; } while (list.length > 1 && line === bubble.lastLine);
    return line;
  }

  function noobLine(category) {
    const list = (doll && doll.messages && doll.messages[category]) || LINES[category] || LINES.idle;
    return pickLine(list);
  }

  function say(text, priority = 1, mood = 'happy', allowDead = false) {
    if (!doll || (doll.mode === 'dead' && !allowDead)) return false;
    if (bubble.active && priority < bubble.priority) {
      // A more important line may only replace a lesser one once it has been read.
      if (bubble.shown < bubble.total || bubble.hold > 0.45) return false;
    }
    if (!bubble.active && bubble.gap > 0 && priority < 3) return false;
    const lines = wrapText(text, Math.min(BUBBLE_MAX_W, Math.max(40, W - 30)));
    bubble.lines = lines;
    bubble.total = lines.reduce((n, l) => n + l.length, 0);
    bubble.w = Math.max(...lines.map(textWidth)) + BUBBLE_PAD_X * 2 + 2;
    bubble.h = lines.length * BUBBLE_LINE - 1 + BUBBLE_PAD_Y * 2 + 2;
    bubble.shown = 0;
    bubble.hold = 0.8 + bubble.total * 0.035;
    bubble.priority = priority;
    bubble.mood = mood;
    bubble.active = true;
    bubble.lastLine = text;
    if (voice) voice.textContent = text;
    return true;
  }

  function updateSpeech(dt) {
    bubble.gap = Math.max(0, bubble.gap - dt);
    if (bubble.active) {
      bubble.shown = Math.min(bubble.total, bubble.shown + dt * 24);
      if (bubble.shown >= bubble.total) {
        setMouth(false);
        bubble.hold -= dt;
        if (bubble.hold <= 0) { bubble.active = false; bubble.priority = 0; bubble.gap = 0.25; }
      } else {
        setMouth((bubble.shown % 1) < 0.55);
      }
    }
    if (grab && grab.getBodyB().getUserData()?.doll === doll) {
      grabClock += dt;
      if (!grabWarned && grabClock > 1.1 && doll.parts.torso.body.getPosition().y > 15) {
        grabWarned = true;
        say(noobLine('drag'), 1.2, 'worried');
      }
    }
    if (doll.mode === 'standing' && !grab && !bubble.active) {
      bubble.idle += dt;
      if (bubble.idle > 3.5 && simTime - bubble.lastIdle > 16) {
        bubble.lastIdle = simTime;
        bubble.idle = 0;
        say(noobLine('idle'), 0.5, 'happy');
      }
    } else {
      bubble.idle = 0;
    }
  }

  function probeGround(x, y) {
    let best = 1;
    ground.hit = false;
    world.rayCast(new P.Vec2(x, y), new P.Vec2(x, y - PROBE), (fixture, point, normal, fraction) => {
      const body = fixture.getBody();
      if (body !== mapBody && (!body.getUserData()?.def?.fixed || normal.y < 0.5)) return -1;
      if (fraction < best) {
        best = fraction;
        ground.hit = true;
        ground.y = point.y;
      }
      return fraction;
    });
  }

  function control(dt) {
    const torso = doll.parts.torso.body;
    const pos = torso.getPosition();
    probeGround(pos.x, pos.y);

    // He stays down until the Reset button is pressed.
    if (doll.mode === 'dead') return;

    const v = torso.getLinearVelocity();

    // Ghost Noob: true zero-G levitation! Floats and bobs gently in mid-air wherever you release him.
    if (doll.variant === 'ghost' && !grab) {
      if (doll.hoverY === null) doll.hoverY = clamp(pos.y, ground.hit ? ground.y + 4.2 : 5, MAP_TOP - 5);
      const speed2 = v.x * v.x + v.y * v.y;
      if (speed2 > 64) {
        // While flying fast after a toss, track his new altitude so he settles wherever he drifts!
        doll.hoverY = clamp(pos.y, ground.hit ? ground.y + 4.2 : 5, MAP_TOP - 5);
      } else {
        const targetY = Math.max(doll.hoverY, ground.hit ? ground.y + 4.2 : 4.2) + Math.sin(simTime * 2.6) * 0.95;
        const hoverForce = clamp((targetY - pos.y) * 26 - v.y * 5.5, -35, 55);
        torso.applyForceToCenter(new P.Vec2(-v.x * 1.4 * doll.mass, hoverForce * doll.mass), true);
        const tilt = wrapAngle(torso.getAngle());
        torso.applyTorque(clamp(-1400 * tilt - 380 * torso.getAngularVelocity(), -2600, 2600), true);
        for (const j of JOINT_DEFS) {
          const joint = doll.joints[j.id];
          if (!joint) continue;
          const t = j.id.startsWith('uArm') || j.id.startsWith('shoulder') ? Math.sin(simTime * 2.2) * 0.25 : 0;
          joint.setMotorSpeed(clamp((t - joint.getJointAngle()) * 6, -6, 6));
          joint.setMaxMotorTorque(j.stiff * 0.35);
        }
        if (doll.mode === 'limp' && speed2 < 12) setMode('standing');
      }
      return;
    }

    if (doll.mode === 'limp') {
      // Cyber Noob: FULL ROCKET BOOT THRUSTERS! Fires hard upward plasma jets when falling or tossed!
      if (doll.variant === 'cyber' && !grab && !ground.hit) {
        const falling = v.y < -10;
        const flying = Math.hypot(v.x, v.y) > 26;
        if (falling || flying) {
          const thrustY = falling ? GRAVITY * 1.42 : GRAVITY * 0.72;
          torso.applyForceToCenter(new P.Vec2(-v.x * 0.6 * doll.mass, thrustY * doll.mass), true);
          const tilt = wrapAngle(torso.getAngle());
          torso.applyTorque(clamp(-900 * tilt - 220 * torso.getAngularVelocity(), -2000, 2000), true);
          doll.jetsActive = true;
        } else {
          doll.jetsActive = false;
        }
      } else {
        doll.jetsActive = false;
      }
      if (doll.legless) { doll.timer = 0; return; }
      const calm = !grab && ground.hit && v.x * v.x + v.y * v.y < 9 && Math.abs(torso.getAngularVelocity()) < 3;
      doll.timer = calm ? doll.timer + dt : 0;
      if (doll.timer > (0.8 + (1 - doll.hp / doll.maxHp) * 2.2) / (doll.recoverScale || 1)) setMode('rising');
      return;
    }
    doll.jetsActive = false;

    if (!ground.hit) { setMode('limp'); return; }
    doll.timer += dt;
    doll.strength = Math.min(1, doll.strength + dt / (0.45 / (doll.recoverScale || 1)));
    const k = doll.strength;
    const hurt = clamp((0.6 - doll.hp / doll.maxHp) / 0.6, 0, 1);

    for (const j of JOINT_DEFS) {
      const joint = doll.joints[j.id];
      if (!joint) continue;
      const target = j.id === 'neck' ? hurt * 0.3 : 0;
      joint.setMotorSpeed(clamp((target - joint.getJointAngle()) * 10, -10, 10));
      joint.setMaxMotorTorque(j.drag + (j.stiff - j.drag) * k);
    }

    const tilt = wrapAngle(torso.getAngle() + hurt * 0.1);
    torso.applyTorque(k * clamp(-3200 * tilt - 650 * torso.getAngularVelocity(), -6000, 6000), true);

    const err = ground.y + STAND_HEIGHT - pos.y;
    const gScaled = GRAVITY * (doll.gravityScale || 1);
    const lift = clamp(gScaled * 0.9 + 110 * err - 16 * v.y, -gScaled * 0.8, GRAVITY * 3.2);
    torso.applyForceToCenter(new P.Vec2(-6 * v.x * doll.mass * k, lift * doll.mass * k), true);

    if (doll.mode === 'rising') {
      if (k >= 1 && Math.abs(tilt) < 0.2 && Math.abs(err) < 0.35) setMode('standing');
      else if (doll.timer > 3.5) setMode('limp');
    } else if (Math.abs(tilt) > 1.2) {
      setMode('limp');
    }
  }

  // ---------------------------------------------------------------- injuries and blood

  const bx = new Float32Array(MAX_BLOOD), by = new Float32Array(MAX_BLOOD);
  const bvx = new Float32Array(MAX_BLOOD), bvy = new Float32Array(MAX_BLOOD);
  const btype = new Uint8Array(MAX_BLOOD);
  let bloodCount = 0;
  const MAX_CHIPS = 64;
  const cxArr = new Float32Array(MAX_CHIPS), cyArr = new Float32Array(MAX_CHIPS);
  const cvx = new Float32Array(MAX_CHIPS), cvy = new Float32Array(MAX_CHIPS);
  const clife = new Float32Array(MAX_CHIPS);
  let chipCount = 0;
  const fxParticles = [];
  const fxRings = [];
  const fxBolts = [];
  const shurikens = [];
  const afterimages = [];
  let shake = 0;

  function spawnBlood(x, y, vx, vy, ftype = doll ? doll.fluid : 0) {
    const i = bloodCount < MAX_BLOOD ? bloodCount++ : (Math.random() * MAX_BLOOD) | 0;
    bx[i] = x; by[i] = y; bvx[i] = vx; bvy[i] = vy; btype[i] = ftype || 0;
  }

  function spawnFx(x, y, vx, vy, life, size, kind, grav = 0) {
    if (fxParticles.length >= 420) fxParticles.shift();
    fxParticles.push({ x, y, vx, vy, life, maxLife: life, size, kind, grav });
  }

  function spawnRing(x, y, maxR, life, color, hiColor) {
    if (fxRings.length >= 16) fxRings.shift();
    fxRings.push({ x, y, r: 0.4, maxR, life, maxLife: life, color, hiColor });
  }

  function spawnBolt(x0, y0, x1, y1, life = 0.18) {
    if (fxBolts.length >= 24) fxBolts.shift();
    const pts = [[x0, y0]];
    const segs = 5;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      pts.push([
        x0 + (x1 - x0) * t + (Math.random() - 0.5) * 1.4,
        y0 + (y1 - y0) * t + (Math.random() - 0.5) * 1.4,
      ]);
    }
    pts.push([x1, y1]);
    fxBolts.push({ pts, life, maxLife: life });
  }

  function spawnShuriken(x, y, vx, vy) {
    if (shurikens.length >= 20) shurikens.shift();
    shurikens.push({ x, y, vx, vy, rot: Math.random() * 6, stuck: false, life: 2.2 });
  }

  function spawnAfterimage(color, alpha = 0.52) {
    if (!doll) return;
    if (afterimages.length >= 14) afterimages.shift();
    const snap = [];
    for (const id of ['torso', 'head', 'uArmL', 'uArmR', 'uLegL', 'uLegR']) {
      const p = doll.parts[id];
      const pos = p.body.getPosition();
      snap.push({ x: pos.x, y: pos.y, hw: p.def.hw * PPS, hh: p.def.hh * PPS, a: p.body.getAngle() });
    }
    afterimages.push({ parts: snap, color, alpha, life: 0.3, maxLife: 0.3 });
  }

  function drawPixelLine(x0, y0, x1, y1, color, thick = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      for (let oy = 0; oy < thick; oy++) {
        for (let ox = 0; ox < thick; ox++) {
          const px = x0 + ox, py = y0 + oy;
          if (px >= 0 && px < W && py >= 0 && py < H) buf[py * W + px] = color;
        }
      }
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function stepFx(dt) {
    for (let i = fxParticles.length - 1; i >= 0; i--) {
      const p = fxParticles[i];
      p.life -= dt;
      if (p.life <= 0) { fxParticles.splice(i, 1); continue; }
      const drag = Math.exp(-dt * (p.kind === 'smoke' || p.kind === 'rocket-smoke' || p.kind === 'ghost' ? 2.2 : 0.9));
      p.vx *= drag;
      p.vy = p.vy * drag + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'magma' || p.kind === 'debris') {
        const mx = Math.floor(p.x * PPS), my = Math.floor((MAP_TOP - p.y) * PPS);
        if (mx >= 0 && mx < MW && my >= 0 && my < MH && solid[my * MW + mx]) {
          if (p.kind === 'magma') scorch(mx, my);
          fxParticles.splice(i, 1);
        }
      } else if (p.kind === 'slime') {
        const mx = Math.floor(p.x * PPS), my = Math.floor((MAP_TOP - p.y) * PPS);
        if (mx >= 0 && mx < MW && my >= 0 && my < MH && solid[my * MW + mx]) {
          stain(mx, my, 2);
          if (mx + 1 < MW) stain(mx + 1, my, 2);
          fxParticles.splice(i, 1);
        }
      }
    }
    for (let i = fxRings.length - 1; i >= 0; i--) {
      const r = fxRings[i];
      r.life -= dt;
      if (r.life <= 0) { fxRings.splice(i, 1); continue; }
      r.r = r.maxR * (1 - Math.pow(r.life / r.maxLife, 1.8));
    }
    for (let i = fxBolts.length - 1; i >= 0; i--) {
      fxBolts[i].life -= dt;
      if (fxBolts[i].life <= 0) fxBolts.splice(i, 1);
    }
    for (let i = afterimages.length - 1; i >= 0; i--) {
      afterimages[i].life -= dt;
      if (afterimages[i].life <= 0) afterimages.splice(i, 1);
    }
    for (let i = shurikens.length - 1; i >= 0; i--) {
      const sh = shurikens[i];
      sh.life -= dt;
      if (sh.life <= 0) { shurikens.splice(i, 1); continue; }
      if (!sh.stuck) {
        sh.vy -= 45 * dt;
        const nx = sh.x + sh.vx * dt, ny = sh.y + sh.vy * dt;
        const mx = Math.floor(nx * PPS), my = Math.floor((MAP_TOP - ny) * PPS);
        if (mx < 0 || mx >= MW || my < 0 || my >= MH) { shurikens.splice(i, 1); continue; }
        if (solid[my * MW + mx]) {
          sh.stuck = true;
          sh.life = Math.min(sh.life, 1.4);
          for (let k = 0; k < 4; k++) spawnFx(sh.x, sh.y, (Math.random() - 0.5) * 14, 4 + Math.random() * 10, 0.2, 1, 'armor', -80);
        } else {
          sh.x = nx; sh.y = ny; sh.rot += dt * 28;
        }
      }
    }
  }

  function drawAfterimages() {
    for (const img of afterimages) {
      const t = (img.life / img.maxLife) * img.alpha;
      for (const box of img.parts) {
        const cx = screenX(box.x), cy = screenY(box.y);
        const c = Math.cos(box.a), s = Math.sin(box.a);
        const ex = Math.abs(c) * box.hw + Math.abs(s) * box.hh;
        const ey = Math.abs(s) * box.hw + Math.abs(c) * box.hh;
        const x0 = Math.max(0, Math.floor(cx - ex)), x1 = Math.min(W - 1, Math.ceil(cx + ex));
        const y0 = Math.max(0, Math.floor(cy - ey)), y1 = Math.min(H - 1, Math.ceil(cy + ey));
        for (let y = y0; y <= y1; y++) {
          const dy = cy - (y + 0.5);
          for (let x = x0; x <= x1; x++) {
            const dx = x + 0.5 - cx;
            if (Math.abs(dx * c + dy * s) < box.hw && Math.abs(dy * c - dx * s) < box.hh) {
              buf[y * W + x] = mix(buf[y * W + x], img.color, t);
            }
          }
        }
      }
    }
  }

  function drawSpine() {
    if (!doll || !doll.spine) return;
    const torso = doll.parts.torso.body;
    const head = doll.parts.head.body;
    const pts = [torso.getWorldPoint(new P.Vec2(0, 0.92))];
    for (const b of doll.spine.bodies) pts.push(b.getPosition());
    pts.push(head.getWorldPoint(new P.Vec2(0, -0.52)));
    const fl = FLUIDS[doll.fluid] || FLUIDS[0];

    // Thick fleshy spinal nerve cord behind the bone vertebrae
    for (let i = 0; i < pts.length - 1; i++) {
      const x0 = screenX(pts[i].x), y0 = screenY(pts[i].y);
      const x1 = screenX(pts[i + 1].x), y1 = screenY(pts[i + 1].y);
      drawPixelLine(x0 - 1, y0, x1 - 1, y1, C.meatO, 3);
      drawPixelLine(x0, y0, x1, y1, doll.fluid === 0 ? C.meat : fl.d, 2);
      drawPixelLine(x0, y0, x1, y1, fl.m, 1);
    }

    // Crisp segmented pixel-art bone vertebrae with protruding side notches
    const put = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = c; };
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], prev = pts[i - 1], next = pts[i + 1];
      const ang = Math.atan2(next.y - prev.y, next.x - prev.x);
      const nx = -Math.sin(ang), ny = -Math.cos(ang); // screen-space perpendicular
      const cx = Math.round(screenX(p.x)), cy = Math.round(screenY(p.y));
      // 1px dark outline + shaded bone block
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
          const edge = Math.abs(dx) === 2 || Math.abs(dy) === 2;
          const col = edge ? C.boneO : (dx < 0 || dy < 0) ? C.boneL : (dx > 0 || dy > 0) ? C.boneD : C.bone;
          put(cx + dx, cy + dy, col);
        }
      }
      // Side vertebral processes sticking out perpendicular to the spine
      const sx1 = Math.round(cx + nx * 2.6), sy1 = Math.round(cy + ny * 2.6);
      const sx2 = Math.round(cx - nx * 2.6), sy2 = Math.round(cy - ny * 2.6);
      put(sx1, sy1, C.boneL); put(sx1 + 1, sy1, C.boneO);
      put(sx2, sy2, C.boneD); put(sx2 - 1, sy2, C.boneO);
    }
  }

  function drawFx() {
    const put = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = c; };

    // Expanding pixel shockwave rings
    for (const r of fxRings) {
      const f = r.life / r.maxLife;
      const cx = screenX(r.x), cy = screenY(r.y);
      const rad = r.r * PPS;
      const steps = Math.max(20, Math.round(rad * 6));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const px = Math.round(cx + Math.cos(a) * rad), py = Math.round(cy + Math.sin(a) * rad);
        if (px >= 0 && px < W && py >= 0 && py < H) {
          buf[py * W + px] = mix(buf[py * W + px], f > 0.5 ? r.hiColor : r.color, Math.min(1, f * 1.4));
          if (f > 0.4 && px + 1 < W) buf[py * W + px + 1] = mix(buf[py * W + px + 1], r.color, f);
        }
      }
    }

    // Jagged EMP cyan lightning bolts
    for (const bolt of fxBolts) {
      const f = bolt.life / bolt.maxLife;
      const col = f > 0.45 ? C.cyberCyanL : C.cyberCyan;
      for (let i = 0; i < bolt.pts.length - 1; i++) {
        drawPixelLine(screenX(bolt.pts[i][0]), screenY(bolt.pts[i][1]),
          screenX(bolt.pts[i + 1][0]), screenY(bolt.pts[i + 1][1]), col, f > 0.5 ? 2 : 1);
      }
    }

    // Orbiting pixel soul-wisps circling Ghost Noob
    if (doll && doll.variant === 'ghost' && doll.mode !== 'dead') {
      const tp = doll.parts.torso.body.getPosition();
      for (let k = 0; k < 3; k++) {
        const a = simTime * 3.1 + k * (Math.PI * 2 / 3);
        const wx = tp.x + Math.cos(a) * 2.9;
        const wy = tp.y + Math.sin(a * 1.3) * 1.6 + 0.4;
        const sx = Math.round(screenX(wx)), sy = Math.round(screenY(wy));
        put(sx, sy, C.paperHi);
        put(sx - 1, sy, C.ghostHi); put(sx + 1, sy, C.ghostHi);
        put(sx, sy - 1, C.ghostL); put(sx, sy + 1, C.ghostD);
      }
    }

    // Spinning pixel shurikens thrown by Ninja Noob
    for (const sh of shurikens) {
      const sx = Math.round(screenX(sh.x)), sy = Math.round(screenY(sh.y));
      const diag = Math.floor(sh.rot * 2) & 1;
      const arms = diag ? [[-2, -2], [2, 2], [-2, 2], [2, -2], [-1, -1], [1, 1], [-1, 1], [1, -1]]
        : [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, 0], [1, 0], [0, -1], [0, 1]];
      for (const [dx, dy] of arms) put(sx + dx, sy + dy, Math.abs(dx) + Math.abs(dy) >= 2 ? C.paperHi : C.armorM);
      put(sx, sy, C.ninjaRed);
    }

    // Standard particles + healing '+' icons
    for (const p of fxParticles) {
      const f = p.life / p.maxLife;
      const sx = Math.floor(screenX(p.x)), sy = Math.floor(screenY(p.y));
      if (p.kind === 'heal') {
        const c = f > 0.5 ? C.cyberCyanL : C.hudGoodL;
        put(sx, sy, c); put(sx - 1, sy, c); put(sx + 1, sy, c); put(sx, sy - 1, c); put(sx, sy + 1, c);
        continue;
      }
      if (p.kind === 'rocket-smoke') {
        const r = p.size * (0.42 + (1 - f) * 0.59);
        drawDisc(sx, sy, r, C.smokeM, C.smokeD, f * 0.68);
        drawDisc(sx - r * 0.27, sy - r * 0.34, r * 0.48, C.smokeL, C.smokeM, f * 0.37);
        continue;
      }
      let c = C.paperHi;
      let sz = p.size || 1;
      if (p.kind === 'cyber') c = f > 0.55 ? C.cyberCyanL : f > 0.25 ? C.cyberCyan : C.cyberCyanD;
      else if (p.kind === 'smoke') {
        c = f > 0.6 ? C.smokeL : f > 0.3 ? C.smokeM : C.smokeD;
        sz = f > 0.45 ? p.size : Math.max(1, p.size - 1);
      } else if (p.kind === 'magma') c = f > 0.65 ? C.magmaCore : f > 0.35 ? C.magmaGlow : C.magmaRed;
      else if (p.kind === 'ghost') c = f > 0.6 ? C.ghostHi : f > 0.3 ? C.ghostL : C.ghostD;
      else if (p.kind === 'armor') c = f > 0.5 ? C.paperHi : C.armorGold;
      else if (p.kind === 'debris') c = f > 0.5 ? C.stoneL : C.dirtD;
      else if (p.kind === 'slime') c = f > 0.55 ? C.slimeHi : C.slimeL;
      for (let dy = 0; dy < sz; dy++) {
        for (let dx = 0; dx < sz; dx++) put(sx + dx, sy + dy, c);
      }
    }
  }

  function ripHeadSpine() {
    if (!doll || !doll.joints.neck || doll.spine) return false;
    const torso = doll.parts.torso;
    const head = doll.parts.head;
    const neckJoint = doll.joints.neck;
    const anchor = neckJoint.getAnchorA();

    world.destroyJoint(neckJoint);
    doll.joints.neck = null;

    // Make sure the mouse is holding the severed head so the player drags it off smoothly!
    const headPos = head.body.getPosition();
    if (grab && grab.getBodyB() !== head.body) {
      world.destroyJoint(grab);
      grab = world.createJoint(new P.MouseJoint({
        maxForce: 800 * doll.mass,
        frequencyHz: 7,
        dampingRatio: 0.85,
      }, grabAnchor, head.body, pointerWorld()));
    }

    // Build a 7-vertebra physical spinal cord chain between torso top and head bottom
    const N = 7;
    const segLen = 0.54;
    const startPt = torso.body.getWorldPoint(new P.Vec2(0, 0.92));
    const endPt = head.body.getWorldPoint(new P.Vec2(0, -0.52));
    const bodies = [];
    const joints = [];
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const vx = startPt.x + (endPt.x - startPt.x) * t;
      const vy = startPt.y + (endPt.y - startPt.y) * t;
      const vb = world.createBody({
        type: 'dynamic',
        position: new P.Vec2(vx, vy),
        linearDamping: 1.6,
        angularDamping: 2.8,
        gravityScale: Math.max(0.22, doll.gravityScale || 1),
      });
      vb.createFixture({
        shape: new P.Circle(0.15),
        density: 0.45,
        friction: 0.4,
        restitution: 0.05,
        filterCategoryBits: 0x0004,
        filterMaskBits: 0x0001,
      });
      bodies.push(vb);
    }

    // Revolute links from torso -> v0 -> v1 ... -> v(N-1) -> head
    for (let i = 0; i <= N; i++) {
      const bA = i === 0 ? torso.body : bodies[i - 1];
      const bB = i === N ? head.body : bodies[i];
      const localA = i === 0 ? new P.Vec2(0, 0.92) : new P.Vec2(0, segLen * 0.5);
      const localB = i === N ? new P.Vec2(0, -0.52) : new P.Vec2(0, -segLen * 0.5);
      joints.push(world.createJoint(new P.RevoluteJoint({
        localAnchorA: localA,
        localAnchorB: localB,
        collideConnected: false,
        enableMotor: true,
        motorSpeed: 0,
        maxMotorTorque: 2.5,
      }, bA, bB)));
    }

    // Direct taut RopeJoint so pulling the head drags the entire ragdoll cleanly without chain stretching
    joints.push(world.createJoint(new P.RopeJoint({
      localAnchorA: new P.Vec2(0, 0.92),
      localAnchorB: new P.Vec2(0, -0.52),
      maxLength: N * segLen * 1.05,
      collideConnected: false,
    }, torso.body, head.body)));

    doll.spine = { bodies, joints, dripAcc: 0, age: 0 };

    // Pop the head upward/toward cursor so the tear & spinal cord are immediately unmistakable
    const target = pointerWorld();
    const dx = target.x - headPos.x, dy = target.y - headPos.y;
    const len = Math.hypot(dx, dy) || 1;
    head.body.setLinearVelocity(new P.Vec2((dx / len) * 18, Math.max(24, (dy / len) * 24 + 14)));
    head.body.setAwake(true);
    torso.body.setAwake(true);

    // Visceral gore, bone chips, torn neck textures, sound & spine gasp
    const v = head.body.getLinearVelocity();
    burst(anchor.x, anchor.y, 0, 1, 75, v.x, v.y);
    burst(anchor.x, anchor.y, 0, -1, 35, 0, 0);
    for (let i = 0; i < 12; i++) {
      spawnChip(anchor.x, anchor.y, (Math.random() - 0.5) * 26, 10 + Math.random() * 20);
    }
    torso.wounds.push({ lx: 0, ly: 0.95, rate: 2.6, acc: 0 });
    head.wounds.push({ lx: 0, ly: -0.55, rate: 2.6, acc: 0 });
    markTorn(torso, 'neck');
    markTorn(head, 'neckBase');
    doll.tornCount++;

    const pan = panFor(anchor.x);
    playSound('tear', 1, 1, pan);
    playSound('crack', 1, 1, pan, 0.02);
    playSound('crunch', 1, 1, pan, 0.05);
    cry('scream', 1, 1, true, 0.03);
    if (!reducedMotion) shake = Math.max(shake, 4.5);

    doll.hp = 0;
    setMode('dead');
    hint.textContent = 'Head ripped! Press Reset';
    say(noobLine('spine'), 5, 'pain', true);
    return true;
  }

  function updateAbilities(dt) {
    if (!doll) return;

    // Drip blood/fluid gently off the exposed swinging spinal cord
    if (doll.spine && doll.spine.age < 8) {
      doll.spine.age += dt;
      doll.spine.dripAcc += dt * Math.max(2, 16 - doll.spine.age * 1.8);
      while (doll.spine.dripAcc >= 1) {
        doll.spine.dripAcc--;
        const b = doll.spine.bodies[(Math.random() * doll.spine.bodies.length) | 0];
        const p = b.getPosition(), bv = b.getLinearVelocity();
        spawnBlood(p.x, p.y, bv.x * 0.35 + (Math.random() - 0.5) * 3, bv.y * 0.35 - 2);
      }
    }

    if (doll.mode === 'dead') return;
    const torso = doll.parts.torso.body;
    const tv = torso.getLinearVelocity();
    const speed = Math.hypot(tv.x, tv.y);

    if (doll.variant === 'cyber') {
      // Fast visible nanite self-repair while alive
      if (doll.hp < doll.maxHp) {
        const before = doll.hp;
        doll.hp = Math.min(doll.maxHp, doll.hp + dt * 14);
        if (Math.floor(doll.hp / 15) !== Math.floor(before / 15)) updateFace();
        doll.abilityAcc += dt * 16;
        while (doll.abilityAcc >= 1) {
          doll.abilityAcc--;
          const p = torso.getPosition();
          spawnFx(p.x + (Math.random() - 0.5) * 2.2, p.y + (Math.random() - 0.5) * 2.2,
            (Math.random() - 0.5) * 3, 10 + Math.random() * 10, 0.5, 1, 'heal', 5);
        }
      }
      // Roaring rocket boot plasma cones whenever jets are firing!
      if (doll.jetsActive) {
        for (const id of ['lLegL', 'lLegR']) {
          const leg = doll.parts[id];
          if (!leg) continue;
          const lp = leg.body.getWorldPoint(new P.Vec2(0, -leg.def.hh));
          for (let k = 0; k < 2; k++) {
            spawnFx(lp.x + (Math.random() - 0.5) * 0.3, lp.y,
              tv.x * 0.1 + (Math.random() - 0.5) * 7, -26 - Math.random() * 18, 0.28, k === 0 ? 3 : 2, 'cyber', -18);
          }
        }
      }
    } else if (doll.variant === 'ninja') {
      // Shadow afterimage silhouettes when flying or moving fast
      if (speed > 18) {
        doll.afterimageAcc += dt * 18;
        if (doll.afterimageAcc >= 1) {
          doll.afterimageAcc = 0;
          spawnAfterimage(C.ninjaM, 0.58);
        }
      }
    } else if (doll.variant === 'magma') {
      // Thick roaring flame wreath rising constantly off Magma Noob!
      doll.abilityAcc += dt * 52;
      const ids = Object.keys(doll.parts);
      while (doll.abilityAcc >= 1) {
        doll.abilityAcc--;
        const part = doll.parts[ids[(Math.random() * ids.length) | 0]];
        const wp = part.body.getWorldPoint(new P.Vec2((Math.random() * 2 - 1) * part.def.hw, (Math.random() * 2 - 1) * part.def.hh));
        spawnFx(wp.x, wp.y, tv.x * 0.2 + (Math.random() - 0.5) * 6, 12 + Math.random() * 18,
          0.35 + Math.random() * 0.35, Math.random() < 0.55 ? 2 : 1, 'magma', 22);
      }
    } else if (doll.variant === 'ghost') {
      // Ethereal ectoplasm mist + glowing spectral afterimages while gliding
      doll.abilityAcc += dt * (speed > 6 ? 28 : 14);
      while (doll.abilityAcc >= 1) {
        doll.abilityAcc--;
        const p = torso.getPosition();
        spawnFx(p.x + (Math.random() - 0.5) * 2.6, p.y - 0.4 + (Math.random() - 0.5) * 2.2,
          tv.x * 0.12 + (Math.random() - 0.5) * 5, 4 + Math.random() * 8, 0.45 + Math.random() * 0.35, 2, 'ghost', 6);
      }
      if (speed > 12) {
        doll.afterimageAcc += dt * 14;
        if (doll.afterimageAcc >= 1) {
          doll.afterimageAcc = 0;
          spawnAfterimage(C.ghostL, 0.42);
        }
      }
    }
  }

  function spawnSmokeBomb(x, y, count = 24) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 6 + Math.random() * 26;
      spawnFx(x, y, Math.cos(a) * sp, Math.sin(a) * sp + 6, 0.4 + Math.random() * 0.32, 2 + ((Math.random() * 3) | 0), 'smoke', 12);
    }
  }

  function onVariantImpact(force, part, hit) {
    if (!doll) return;
    const pan = panFor(hit.x);

    if (doll.variant === 'armored' && force >= 20) {
      // Heavy seismic slam shockwave + clang + golden sparks + flying ground debris!
      playMetalClang(pan, clamp(force / 45, 0.4, 1.2));
      const heavy = force >= 34;
      if (simTime - doll.lastBlast > 0.25) {
        doll.lastBlast = simTime;
        spawnRing(hit.x, hit.y, heavy ? 7.5 : 4.2, 0.32, C.armorGold, C.paperHi);
        if (heavy && !reducedMotion) shake = Math.max(shake, 5.2);
      }
      for (let i = 0; i < (heavy ? 18 : 10); i++) {
        const sp = 12 + Math.random() * 28;
        const spread = (Math.random() - 0.5) * 2.2 * sp;
        spawnFx(hit.x, hit.y, hit.nx * sp - hit.ny * spread, hit.ny * sp + hit.nx * spread + 8, 0.3 + Math.random() * 0.25, heavy && (i & 1) ? 2 : 1, i % 3 === 0 ? 'debris' : 'armor', -105);
      }
    } else if (doll.variant === 'cyber' && force >= 20) {
      // EMP shockwave ring + jagged radial cyan lightning bolts!
      if (simTime - doll.lastBlast > 0.22) {
        doll.lastBlast = simTime;
        playElectricZap(pan);
        spawnRing(hit.x, hit.y, force >= 36 ? 8.5 : 5, 0.28, C.cyberCyan, C.cyberCyanL);
        const bolts = force >= 36 ? 6 : 4;
        for (let i = 0; i < bolts; i++) {
          const a = (i / bolts) * Math.PI * 2 + Math.random() * 0.5;
          const len = 3.5 + Math.random() * 4.5;
          spawnBolt(hit.x, hit.y, hit.x + Math.cos(a) * len, hit.y + Math.sin(a) * len, 0.22);
        }
      }
      for (let i = 0; i < 16; i++) {
        const sp = 14 + Math.random() * 30;
        const spread = (Math.random() - 0.5) * 2.2 * sp;
        spawnFx(hit.x, hit.y, hit.nx * sp - hit.ny * spread, hit.ny * sp + hit.nx * spread + 10, 0.32 + Math.random() * 0.2, 2, 'cyber', -50);
      }
    } else if (doll.variant === 'ninja' && force >= 22 && simTime - doll.lastDodge > 0.65 && doll.mode !== 'dead') {
      // SHADOW SUBSTITUTION TELEPORT + MASSIVE SMOKE BOMB + 5 SPINNING SHURIKENS!
      doll.lastDodge = simTime;
      playSound('whoosh', 1, 1.2, pan);
      spawnSmokeBomb(hit.x, hit.y, 28);
      spawnRing(hit.x, hit.y, 5.5, 0.25, C.smokeL, C.ninjaRedL);
      spawnAfterimage(C.ninjaRed, 0.72);
      // Throw 5 spinning shurikens radially outward from the smoke cloud!
      for (let i = 0; i < 5; i++) {
        const a = -0.2 + (i / 4) * (Math.PI + 0.4) + (Math.random() - 0.5) * 0.2;
        const sp = 42 + Math.random() * 20;
        spawnShuriken(hit.x, hit.y + 0.6, Math.cos(a) * sp, Math.abs(Math.sin(a)) * sp + 10);
      }
      // Teleport the entire connected body upward into open sky in a spinning ninja flip!
      const ids = connectedPartIds(part);
      const tp = doll.parts.torso.body.getPosition();
      const targetX = clamp(tp.x + hit.nx * 5 + (Math.random() - 0.5) * 4, 8, MAP_W - 8);
      const targetY = clamp(tp.y + 8.5, 8, MAP_TOP - 5);
      const dx = targetX - tp.x, dy = targetY - tp.y;
      for (const id of ids) {
        const b = doll.parts[id].body;
        const p = b.getPosition();
        b.setPosition(new P.Vec2(clamp(p.x + dx, 6, MAP_W - 6), clamp(p.y + dy, 2, MAP_TOP - 2)));
        b.setLinearVelocity(new P.Vec2(clamp(hit.nx * 18, -32, 32), 26));
        b.setAngularVelocity(hit.nx >= 0 ? -13 : 13);
        b.setAwake(true);
      }
      spawnSmokeBomb(targetX, targetY, 16);
    } else if (doll.variant === 'slime' && force >= 14) {
      // INSANE PINBALL SUPER-BOUNCE + HUGE GOO SPLATTER!
      if (simTime - doll.lastBlast > 0.14) {
        doll.lastBlast = simTime;
        playSlimeBoing(pan, 0.85 + Math.random() * 0.45);
        spawnRing(hit.x, hit.y, 4.5, 0.22, C.slimeL, C.slimeHi);
        if (!grab) {
          const boost = clamp(hit.speed * 1.15 + 24, 34, 92);
          for (const id of connectedPartIds(part)) {
            const b = doll.parts[id].body;
            const v = b.getLinearVelocity();
            const vn = v.x * hit.nx + v.y * hit.ny;
            const tx = v.x - vn * hit.nx, ty = v.y - vn * hit.ny;
            b.setLinearVelocity(new P.Vec2(
              clamp(tx + hit.nx * boost + (Math.random() - 0.5) * 14, -75, 75),
              clamp(ty + hit.ny * boost + 10, -75, 88),
            ));
            b.setAngularVelocity(b.getAngularVelocity() + (Math.random() - 0.5) * 10);
            b.setAwake(true);
          }
        }
      }
      burst(hit.x, hit.y, hit.nx, hit.ny, Math.round(12 + Math.min(28, force * 0.4)), 0, 0);
      for (let i = 0; i < 14; i++) {
        const sp = 10 + Math.random() * 24;
        const spread = (Math.random() - 0.5) * 2.2 * sp;
        spawnFx(hit.x, hit.y, hit.nx * sp - hit.ny * spread, hit.ny * sp + hit.nx * spread + 8, 0.4 + Math.random() * 0.25, 2 + (i & 1), 'slime', -95);
      }
    } else if (doll.variant === 'magma' && force >= 20) {
      // MASSIVE VOLCANIC FIREBALL ERUPTION + SCORCH CRATER + SKY BLAST!
      const mx = Math.floor(hit.x * PPS), my = Math.floor((MAP_TOP - hit.y) * PPS);
      scorch(mx, my); scorch(mx - 2, my); scorch(mx + 2, my);
      if (simTime - doll.lastBlast > 0.3) {
        doll.lastBlast = simTime;
        playBoom(pan);
        spawnRing(hit.x, hit.y, force >= 38 ? 10 : 6, 0.36, C.magmaRed, C.magmaCore);
        if (!reducedMotion) shake = Math.max(shake, force >= 38 ? 6 : 3.5);
        const count = force >= 38 ? 32 : 18;
        for (let i = 0; i < count; i++) {
          const sp = 18 + Math.random() * 40;
          const spread = (Math.random() - 0.5) * 2.4 * sp;
          spawnFx(hit.x, hit.y, hit.nx * sp - hit.ny * spread, hit.ny * sp + hit.nx * spread + 14,
            0.4 + Math.random() * 0.38, Math.random() < 0.65 ? 3 : 2, 'magma', -62);
        }
        if (force >= 30 && !grab && doll.mode !== 'dead') {
          for (const id of connectedPartIds(part)) {
            const b = doll.parts[id].body;
            const v = b.getLinearVelocity();
            b.setLinearVelocity(new P.Vec2(clamp(v.x + hit.nx * 24, -55, 55), clamp(Math.max(v.y, 0) + 38, 22, 72)));
            b.setAngularVelocity(b.getAngularVelocity() + (Math.random() - 0.5) * 12);
          }
        }
      }
    } else if (doll.variant === 'ghost' && force >= 18) {
      // SPECTRAL HAUNT SHOCKWAVE + WAIL + PHASE DRIFT!
      if (simTime - doll.lastBlast > 0.35) {
        doll.lastBlast = simTime;
        playGhostWail(pan);
        spawnRing(hit.x, hit.y, 7.5, 0.42, C.ghostD, C.ghostHi);
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 6 + Math.random() * 20;
          spawnFx(hit.x, hit.y, Math.cos(a) * sp, Math.sin(a) * sp + 4, 0.5 + Math.random() * 0.35, 2, 'ghost', 5);
        }
        if (!grab && doll.mode !== 'dead') {
          for (const id of connectedPartIds(part)) {
            const b = doll.parts[id].body;
            b.setLinearVelocity(new P.Vec2(hit.nx * 16, Math.max(10, hit.ny * 16 + 8)));
          }
          doll.hoverY = clamp(doll.parts.torso.body.getPosition().y + 4, 6, MAP_TOP - 5);
        }
      }
    }
  }

  function spawnChip(x, y, vx, vy) {
    const i = chipCount < MAX_CHIPS ? chipCount++ : (Math.random() * MAX_CHIPS) | 0;
    cxArr[i] = x; cyArr[i] = y; cvx[i] = vx; cvy[i] = vy;
    clife[i] = 0.55 + Math.random() * 0.35;
  }

  function stepChips(dt) {
    for (let i = chipCount - 1; i >= 0; i--) {
      clife[i] -= dt;
      cvy[i] -= 120 * dt;
      cxArr[i] += cvx[i] * dt;
      cyArr[i] += cvy[i] * dt;
      const mx = Math.floor(cxArr[i] * PPS), my = Math.floor((MAP_TOP - cyArr[i]) * PPS);
      const hitWall = mx < 0 || mx >= MW || my < 0 || my >= MH || solid[my * MW + mx];
      if (hitWall || clife[i] <= 0) {
        chipCount--;
        cxArr[i] = cxArr[chipCount]; cyArr[i] = cyArr[chipCount];
        cvx[i] = cvx[chipCount]; cvy[i] = cvy[chipCount]; clife[i] = clife[chipCount];
      }
    }
  }

  function stepBlood(dt) {
    for (let i = bloodCount - 1; i >= 0; i--) {
      bvy[i] -= 110 * dt;
      let dx = bvx[i] * dt, dy = bvy[i] * dt;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * PPS / 2));
      dx /= n; dy /= n;
      let gone = false;
      for (let s = 0; s < n && !gone; s++) {
        bx[i] += dx; by[i] += dy;
        const mx = Math.floor(bx[i] * PPS), my = Math.floor((MAP_TOP - by[i]) * PPS);
        if (mx < 0 || mx >= MW || my < 0 || my >= MH) gone = true;
        else if (solid[my * MW + mx]) {
          const ft = btype[i];
          stain(mx, my, ft);
          const onTop = my > 0 && !solid[(my - 1) * MW + mx];
          if (onTop) {
            const side = Math.random() < 0.5 ? -1 : 1;
            if (Math.random() < 0.6 && !solid[(my - 1) * MW + mx + side]) stain(mx + side, my, ft);
          } else if (Math.random() < 0.45) {
            stain(mx, my + 1, ft);
          }
          gone = true;
        }
      }
      if (gone) {
        bloodCount--;
        bx[i] = bx[bloodCount]; by[i] = by[bloodCount]; bvx[i] = bvx[bloodCount]; bvy[i] = bvy[bloodCount]; btype[i] = btype[bloodCount];
      }
    }
  }

  function burst(x, y, nx, ny, count, pvx, pvy) {
    for (let i = 0; i < count; i++) {
      const speed = 6 + Math.random() * 26;
      const spread = (Math.random() - 0.5) * 1.5 * speed;
      spawnBlood(
        x + nx * 0.15, y + ny * 0.15,
        nx * speed - ny * spread + pvx * 0.3,
        ny * speed + nx * spread + pvy * 0.3 + 8,
      );
    }
  }

  function bleed(dt) {
    for (const id in doll.parts) {
      const part = doll.parts[id];
      for (let i = part.wounds.length - 1; i >= 0; i--) {
        const wound = part.wounds[i];
        wound.rate *= Math.exp(-dt / 6);
        if (wound.rate < 0.04) { part.wounds.splice(i, 1); continue; }
        wound.acc += wound.rate * dt * 16;
        while (wound.acc >= 1) {
          wound.acc--;
          const p = part.body.getWorldPoint(new P.Vec2(wound.lx, wound.ly));
          const v = part.body.getLinearVelocityFromWorldPoint(p);
          spawnBlood(p.x, p.y, v.x * 0.5 + (Math.random() - 0.5) * 5, v.y * 0.5 + (Math.random() - 0.5) * 5);
        }
      }
    }
  }

  // Huge hits tear a limb off at the joint that holds it to the body.
  const SEVER_JOINT = { uArmL: 'shoulderL', uArmR: 'shoulderR', lArmL: 'elbowL', lArmR: 'elbowR',
    uLegL: 'hipL', uLegR: 'hipR', lLegL: 'kneeL', lLegR: 'kneeR' };

  function dismember(part, hit) {
    const jointId = SEVER_JOINT[part.id];
    const joint = jointId && doll.joints[jointId];
    if (!joint) return;
    const anchor = joint.getAnchorA();
    const parent = joint.getBodyA().getUserData();
    world.destroyJoint(joint);
    doll.joints[jointId] = null;
    if (grab && grab.getBodyB() === part.body) releaseGrab();
    const v = part.body.getLinearVelocity();
    burst(anchor.x, anchor.y, hit.nx, hit.ny, 60, v.x, v.y);
    burst(anchor.x, anchor.y, -hit.nx, -hit.ny, 30, v.x, v.y);
    for (let i = 0; i < 8; i++) {
      const speed = 8 + Math.random() * 20;
      const spread = (Math.random() - 0.5) * 2.2 * speed;
      spawnChip(
        anchor.x, anchor.y,
        hit.nx * speed - hit.ny * spread + v.x * 0.25,
        hit.ny * speed + hit.nx * spread + v.y * 0.25 + 10,
      );
    }
    for (const p of [parent, part]) {
      const local = p.body.getLocalPoint(anchor);
      if (p.wounds.length >= 4) p.wounds.shift();
      p.wounds.push({ lx: clamp(local.x, -p.def.hw, p.def.hw), ly: clamp(local.y, -p.def.hh, p.def.hh), rate: 2.2, acc: 0 });
    }
    const isTorsoJoint = parent.id === 'torso';
    markTorn(parent, isTorsoJoint ? jointId : 'bottom');
    markTorn(part, isTorsoJoint ? 'top' : 'topSplinter');
    doll.tornCount++;
    if (jointId.startsWith('hip') || jointId.startsWith('knee')) doll.legless = true;
    doll.hp = Math.max(0, doll.hp - 25 * doll.damageScale);
    if (!reducedMotion) shake = Math.max(shake, 3);
    setMode(doll.hp <= 0 ? 'dead' : 'limp');

    const pan = panFor(anchor.x);
    playSound('tear', 1, 1, pan);
    playSound('crack', 0.9, 1, pan, 0.02);
    if (doll.mode === 'dead') return;
    if (doll.parts.torso.tornEnds.length >= 2) {
      playSound('crunch', 0.9, 1, pan, 0.06);
      cry('scream', 1, 1, true, 0.05);
      say(noobLine('skeleton'), 4, 'pain');
    } else {
      const arm = jointId.startsWith('shoulder') || jointId.startsWith('elbow');
      cry('gruntHeavy', 1, 1, true, 0.05);
      say(noobLine(arm ? 'arm' : 'leg'), 3, 'pain');
    }
  }

  function handleImpacts() {
    for (const hit of impacts) {
      const part = hit.part;
      if (part.doll !== doll) continue;
      const force = hit.speed * part.def.weight;
      if ((doll.mode === 'standing' || doll.mode === 'rising') && force > 16) setMode('limp');
      if (force < 15 || simTime - part.lastHit < 0.12) continue;
      part.lastHit = simTime;

      const local = part.body.getLocalPoint(new P.Vec2(hit.x, hit.y));
      const u = clamp(Math.floor((local.x + part.def.hw) * PPS), 0, part.def.w - 1);
      const v = clamp(Math.floor((part.def.hh - local.y) * PPS), 0, part.def.h - 1);
      const vel = part.body.getLinearVelocity();

      if (force >= doll.dismemberForce) dismember(part, hit);

      if (force >= 44) {
        const depth = Math.min(1, (force - 44) / 60);
        const breached = !doll.armored || force >= doll.dismemberForce;
        paintMark(part, u, v, 2.6 + depth * 3, breached, true);
        if (breached) {
          burst(hit.x, hit.y, hit.nx, hit.ny, Math.round(8 + depth * 30), vel.x, vel.y);
          if (part.wounds.length >= 4) part.wounds.shift();
          part.wounds.push({
            lx: clamp(local.x, -part.def.hw, part.def.hw),
            ly: clamp(local.y, -part.def.hh, part.def.hh),
            rate: 0.45 + depth,
            acc: 0,
          });
        }
      } else {
        paintMark(part, u, v, 2.2 + (force - 15) / 8, false, force > 28);
      }

      if (!reducedMotion) shake = Math.max(shake, Math.min(4, force / 28));
      if (doll.mode !== 'dead' && force > 20) {
        doll.hp = Math.max(0, doll.hp - Math.min(28, (force - 20) * 0.24) * doll.damageScale);
        if (doll.hp <= 0) {
          setMode('dead');
          for (const id in doll.parts) for (const wound of doll.parts[id].wounds) wound.rate += 0.6;
        } else {
          updateFace();
        }
      }
      onVariantImpact(force, part, hit);
      queueImpact(force, hit);
    }
    impacts.length = 0;
  }

  // ---------------------------------------------------------------- rendering

  let W = 0, H = 0;
  let image = null, buf = null;
  const cam = { x: 0, y: 0 };
  let viewX = 0, viewY = 0;

  const CHAMBER_BAY = 256;
  const CHAMBER_DARK = abgr(0x252e35);
  const CHAMBER_WARM = abgr(0x535a52), CHAMBER_COOL = abgr(0x425958);
  const CHAMBER_BEAM = abgr(0x222c32), CHAMBER_EDGE = abgr(0x3e494d);
  const CHAMBER_INSET = abgr(0x2b363b), CHAMBER_STENCIL = abgr(0x666f66);
  const CHAMBER_LAMP = abgr(0xbac3a2), CHAMBER_LAMP_EDGE = abgr(0x727d66);
  let chamber = null;

  function buildChamber() {
    const atlas = new Uint32Array(MW * MH);
    const tones = [CHAMBER_WARM, CHAMBER_COOL].map((lit) =>
      Array.from({ length: 25 }, (_, i) => mix(CHAMBER_DARK, lit, i / 24)));
    const lights = Array.from({ length: MW }, (_, x) => {
      const dx = (x % CHAMBER_BAY - CHAMBER_BAY / 2) / 112;
      return dx * dx;
    });
    for (let y = 0; y < MH; y++) {
      const falloff = ((y - 270) / 152) ** 2;
      const seamY = y % 56;
      for (let x = 0; x < MW; x++) {
        const seamX = x % 128;
        const panel = hash(x >> 7, (y / 56) | 0) * 0.09;
        const speckle = hash(x, y) < 0.05 ? -0.045 : 0;
        const seam = seamY === 55 || seamX === 127 ? -0.13 : seamY === 0 || seamX === 0 ? 0.045 : 0;
        const level = clamp((0.83 - falloff * 0.47 - lights[x] * 0.49 + panel + seam + speckle) * 24, 0, 24);
        atlas[y * MW + x] = tones[Math.floor(x / CHAMBER_BAY) % 2][Math.min(24, Math.floor(level + bayer(x, y)))];
      }
    }

    function stamp(x, y, w, h, color) {
      const end = Math.min(MW, x + w);
      if (x >= end) return;
      for (let py = y; py < Math.min(y + h, MH); py++) atlas.fill(color, py * MW + x, py * MW + end);
    }

    function stencil(text, x, y, scale) {
      for (const ch of text) {
        const glyph = FONT[ch];
        for (let v = 0; v < glyph.rows.length; v++) {
          for (let u = 0; u < glyph.w; u++) {
            if (glyph.rows[v][u] === '#') stamp(x + u * scale, y + v * scale, scale, scale, CHAMBER_STENCIL);
          }
        }
        x += (glyph.w + 1) * scale;
      }
    }

    stamp(0, 154, MW, 17, CHAMBER_BEAM);
    stamp(0, 156, MW, 2, CHAMBER_EDGE);
    stamp(0, 166, MW, 2, CHAMBER_INSET);
    stamp(0, 329, MW, 5, CHAMBER_BEAM);
    stamp(0, 328, MW, 1, CHAMBER_EDGE);
    stamp(0, 341, MW, 2, CHAMBER_INSET);
    for (let bay = 0; bay * CHAMBER_BAY < MW; bay++) {
      const left = bay * CHAMBER_BAY;
      const mid = left + CHAMBER_BAY / 2;
      stamp(left, 0, 13, MH, CHAMBER_BEAM);
      stamp(left + 11, 0, 2, MH, CHAMBER_EDGE);
      for (const y of [72, 152, 226, 305, 382, 460]) {
        stamp(left, y, 13, 6, CHAMBER_INSET);
        stamp(left + 3, y + 2, 2, 2, CHAMBER_EDGE);
        stamp(left + 8, y + 2, 2, 2, CHAMBER_EDGE);
      }
      stamp(mid - 34, 170, 2, 16, CHAMBER_BEAM);
      stamp(mid + 32, 170, 2, 16, CHAMBER_BEAM);
      stamp(mid - 43, 183, 86, 8, CHAMBER_BEAM);
      stamp(mid - 38, 187, 76, 3, CHAMBER_LAMP_EDGE);
      stamp(mid - 35, 189, 70, 2, CHAMBER_LAMP);
      stamp(mid - 1, 187, 2, 4, CHAMBER_BEAM);

      stencil(`0${bay + 1}`, left + 28, 228, 2);
      stencil('TEST BAY', left + 28, 249, 1);
      stamp(left + 28, 260, 45, 1, CHAMBER_EDGE);
      const ventX = left + 172;
      stamp(ventX, 290, 54, 17, CHAMBER_BEAM);
      stamp(ventX + 2, 291, 50, 1, CHAMBER_EDGE);
      for (let y = 294; y < 305; y += 3) stamp(ventX + 3, y, 48, 1, CHAMBER_EDGE);
    }
    return atlas;
  }

  function drawChamber(horizon) {
    if (!chamber) chamber = buildChamber();
    const x = Math.floor(viewX * 0.54);
    const y0 = Math.floor((MAP_TOP * PPS - horizon) * 0.57);
    for (let y = 0; y < H; y++) {
      const src = (y0 + y) * MW + x;
      buf.set(chamber.subarray(src, src + W), y * W);
    }
  }

  function drawBox(cx, cy, c, s, hw, hh, tex, outline) {
    const ox = hw + 1, oy = hh + 1;
    const ex = Math.abs(c) * ox + Math.abs(s) * oy;
    const ey = Math.abs(s) * ox + Math.abs(c) * oy;
    const x0 = Math.max(0, Math.floor(cx - ex)), x1 = Math.min(W - 1, Math.ceil(cx + ex));
    const y0 = Math.max(0, Math.floor(cy - ey)), y1 = Math.min(H - 1, Math.ceil(cy + ey));
    for (let y = y0; y <= y1; y++) {
      const dy = cy - (y + 0.5);
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const lx = dx * c + dy * s;
        const ly = dy * c - dx * s;
        const ax = Math.abs(lx), ay = Math.abs(ly);
        if (ax >= ox || ay >= oy || (ax >= hw && ay >= hh)) continue;
        const u = clamp(Math.floor(lx + hw), 0, tex.w - 1);
        const v = clamp(Math.floor(hh - ly), 0, tex.h - 1);
        const texel = tex.d[v * tex.w + u];
        if (!texel) continue;
        if (ax < hw && ay < hh) buf[y * W + x] = texel;
        else if (texel !== outline) buf[y * W + x] = outline;
      }
    }
  }

  function drawSprite(cx, cy, c, s, hw, hh, tex, opacity = 1) {
    const ex = Math.abs(c) * hw + Math.abs(s) * hh;
    const ey = Math.abs(s) * hw + Math.abs(c) * hh;
    const x0 = Math.max(0, Math.floor(cx - ex)), x1 = Math.min(W - 1, Math.ceil(cx + ex));
    const y0 = Math.max(0, Math.floor(cy - ey)), y1 = Math.min(H - 1, Math.ceil(cy + ey));
    for (let y = y0; y <= y1; y++) {
      const dy = cy - (y + 0.5);
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const lx = dx * c + dy * s;
        const ly = dy * c - dx * s;
        if (Math.abs(lx) >= hw || Math.abs(ly) >= hh) continue;
        const u = clamp(Math.floor(lx + hw), 0, tex.w - 1);
        const v = clamp(Math.floor(hh - ly), 0, tex.h - 1);
        const texel = tex.d[v * tex.w + u];
        if (texel) {
          const index = y * W + x;
          buf[index] = opacity === 1 ? texel : mix(buf[index], texel, opacity);
        }
      }
    }
  }

  function drawDisc(cx, cy, r, color, outline, opacity = 1) {
    const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(W - 1, Math.ceil(cx + r + 1));
    const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(H - 1, Math.ceil(cy + r + 1));
    const inner = r * r, outer = (r + 1) * (r + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= outer) continue;
        const index = y * W + x, shade = d2 < inner ? color : outline;
        buf[index] = opacity === 1 ? shade : mix(buf[index], shade, opacity);
      }
    }
  }

  function drawDashedLine(x0, y0, x1, y1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const stepX = x0 < x1 ? 1 : -1, stepY = y0 < y1 ? 1 : -1;
    let err = dx + dy, i = 0;
    for (;;) {
      if ((i++ & 3) < 2 && x0 >= 0 && x0 < W && y0 >= 0 && y0 < H) buf[y0 * W + x0] = C.ink;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += stepX; }
      if (e2 <= dx) { err += dx; y0 += stepY; }
    }
  }

  function fillRect(x, y, w, h, color) {
    for (let py = Math.max(0, y); py < Math.min(H, y + h); py++) {
      for (let px = Math.max(0, x); px < Math.min(W, x + w); px++) buf[py * W + px] = color;
    }
  }

  const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];

  // Tiny bitmap text for HUD labels, using the same glyphs as the speech bubble.
  function drawPixelText(str, x, y, color) {
    let cx = x;
    for (const ch of str) {
      const g = glyphOf(ch);
      for (let r = 0; r < g.rows.length; r++) {
        for (let c = 0; c < g.w; c++) {
          if (g.rows[r][c] === '#') {
            const px = cx + c, py = y + r;
            if (px >= 0 && px < W && py >= 0 && py < H) buf[py * W + px] = color;
          }
        }
      }
      cx += g.w + 1;
    }
    return cx - x - 1;
  }

  // Health HUD: forged-slate plaque with steel bevels, brass corner rivets, shaded heart well & 10-capsule bar.
  function drawHud() {
    let px = 6;
    if (sidebar) {
      const sr = sidebar.getBoundingClientRect();
      const cr = canvas.getBoundingClientRect();
      if (sr.top < cr.top + 48 && sr.right > cr.left && cr.width > 0) {
        px = Math.max(6, Math.ceil((sr.right - cr.left + 12) * W / cr.width));
      }
    }
    const py = 6, pw = 72, ph = 20;
    const put = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = c; };
    const corner = (lx, ly) => (lx === 0 || lx === pw - 1) && (ly === 0 || ly === ph - 1);

    // Hard stepped offset shadow matching notched corners
    for (let ly = 0; ly < ph; ly++) {
      for (let lx = 0; lx < pw; lx++) {
        if (corner(lx, ly)) continue;
        const sx = px + lx + 2, sy = py + ly + 2;
        if (sx < W && sy < H) buf[sy * W + sx] = mix(buf[sy * W + sx], C.shadow, 0.45);
      }
    }

    // Forged steel frame (3px) + textured slate interior
    for (let ly = 0; ly < ph; ly++) {
      for (let lx = 0; lx < pw; lx++) {
        if (corner(lx, ly)) continue;
        let c;
        if (lx === 0 || lx === pw - 1 || ly === 0 || ly === ph - 1) {
          c = C.uiPanelEdge;
        } else if (lx === 1 || ly === 1) {
          c = (lx === pw - 2 || ly === ph - 2) ? C.uiBevelMid : C.uiBevelHi;
        } else if (lx === pw - 2 || ly === ph - 2) {
          c = C.uiBevelLo;
        } else if (lx === 2 || lx === pw - 3 || ly === 2 || ly === ph - 3) {
          c = (lx === 2 || ly === 2) ? C.uiBevelMid : C.uiPanelD;
        } else if (ly === 3) {
          c = C.uiBevelLo; // top recessed groove
        } else if (ly === ph - 4) {
          c = C.uiBevelMid; // lower rim catchlight
        } else {
          const g = hash(lx, ly);
          c = g < 0.16 ? C.uiPanelL : g < 0.34 ? C.uiPanelD : C.uiPanel;
        }
        put(px + lx, py + ly, c);
      }
    }

    // 4 shaded brass corner rivets
    for (const [rx, ry] of [[1, 1], [pw - 3, 1], [1, ph - 3], [pw - 3, ph - 3]]) {
      put(px + rx, py + ry, C.uiRivetHi);
      put(px + rx + 1, py + ry, C.uiRivetMid);
      put(px + rx, py + ry + 1, C.uiRivetMid);
      put(px + rx + 1, py + ry + 1, C.uiRivetLo);
    }

    // Recessed left heart medallion well (lx 4..14, ly 4..15)
    for (let ly = 4; ly <= 15; ly++) {
      for (let lx = 4; lx <= 14; lx++) {
        const edge = lx === 4 || ly === 4 ? C.uiPanelEdge : (lx === 14 || ly === 15) ? C.uiPanelLine : C.hudEmpty;
        put(px + lx, py + ly, edge);
      }
    }
    // Shaded ruby pixel heart inside the medallion
    for (let y = 0; y < HEART.length; y++) {
      for (let x = 0; x < 7; x++) {
        if (HEART[y][x] !== 'X') continue;
        let c = C.blood;
        if (y === 1 && x === 1) c = C.paperHi;
        else if (y <= 1 && (x <= 2 || x === 4)) c = C.bloodL;
        else if (y >= 4 || x >= 5) c = C.bloodD;
        put(px + 6 + x, py + 7 + y, c);
      }
    }

    const hp = clamp(Math.round(doll.hp), 0, doll.maxHp);
    const ratio = doll.hp / doll.maxHp;
    const barHi = ratio > 0.6 ? C.hudGoodL : ratio > 0.3 ? C.hudWarnL : C.hudBadL;
    const barMid = ratio > 0.6 ? C.hudGood : ratio > 0.3 ? C.hudWarn : C.hudBad;
    const barLo = ratio > 0.6 ? C.hudGoodD : ratio > 0.3 ? C.hudWarnD : C.hudBadD;

    // HP label + readout with 1px pixel drop shadow
    drawPixelText('HP', px + 18, py + 5, C.uiPanelEdge);
    drawPixelText('HP', px + 18, py + 4, C.uiTextOnDark);
    const num = String(hp);
    const nx = px + 67 - textWidth(num);
    drawPixelText(num, nx, py + 5, C.uiPanelEdge);
    drawPixelText(num, nx, py + 4, barHi);

    // Recessed 10-capsule health meter (bx = px+18, by = py+13, bw = 49, bh = 3)
    const bx = px + 18, by = py + 13, bw = 49, bh = 3;
    fillRect(bx - 1, by - 1, bw + 2, 1, C.uiPanelEdge);
    fillRect(bx - 1, by, 1, bh, C.uiPanelEdge);
    fillRect(bx + bw, by, 1, bh, C.uiPanelLine);
    fillRect(bx - 1, by + bh, bw + 2, 1, C.uiPanelLine);

    // Subtle dithered recessed empty track
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const div = (x % 5) === 4;
        put(bx + x, by + y, div ? C.uiPanelEdge : ((x + y) & 1) ? C.hudEmptyL : C.hudEmpty);
      }
    }

    // Multi-tone shaded fill across active health width
    const fill = hp > 0 ? Math.max(1, Math.round(bw * ratio)) : 0;
    for (let x = 0; x < fill; x++) {
      if ((x % 5) === 4) continue; // crisp 1px dark metal capsule divider
      put(bx + x, by, barHi);
      put(bx + x, by + 1, barMid);
      put(bx + x, by + 2, barLo);
    }
  }

  const screenX = (x) => x * PPS - viewX;
  const screenY = (y) => (MAP_TOP - y) * PPS - viewY;

  function drawShadow() {
    if (!ground.hit) return;
    const torso = doll.parts.torso.body.getPosition();
    const height = torso.y - ground.y;
    const half = Math.round(clamp(15 - height * 1.6, 4, 14));
    const cx = Math.round(screenX(torso.x)), cy = Math.round(screenY(ground.y));
    for (let row = 0; row < 2; row++) {
      const py = cy + row;
      if (py < 0 || py >= H) continue;
      const reach = half - row * 2;
      for (let px = Math.max(0, cx - reach); px <= Math.min(W - 1, cx + reach); px++) {
        if (solid[(py + viewY) * MW + px + viewX]) buf[py * W + px] = mix(buf[py * W + px], C.shadow, 0.3);
      }
    }
  }

  function drawTrampoline() {
    const sx = Math.round(screenX(TRAMP.x));
    const sw = Math.round(TRAMP.w * PPS);
    const groundSy = Math.round(screenY(TRAMP.y));
    const topSy = Math.round(screenY(TRAMP.y + TRAMP.h));

    if (sx + sw < 0 || sx >= W || topSy >= H || groundSy < 0) return;

    const put = (x, y, c) => {
      if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = c;
    };

    // 1. Under-bed shadow on ground
    for (let px = sx + 4; px <= sx + sw - 4; px++) {
      for (let py = groundSy; py <= groundSy + 2; py++) {
        put(px, py, mix(buf[py * W + px] || C.shadow, C.shadow, 0.45));
      }
    }

    // 2. Heavy steel legs (A-frame style on left, center, right)
    const legXs = [sx + 5, sx + Math.round(sw * 0.3), sx + Math.round(sw * 0.7), sx + sw - 6];
    for (const lx of legXs) {
      for (let y = topSy + 4; y <= groundSy; y++) {
        put(lx, y, C.trampLeg);
        put(lx + 1, y, C.trampFrame);
        put(lx + 2, y, C.ink);
      }
      // Rubber feet pads at ground
      for (let dx = -1; dx <= 3; dx++) {
        put(lx + dx, groundSy, C.ink);
        put(lx + dx, groundSy - 1, C.trampLeg);
      }
    }

    // 3. Horizontal steel support strut between legs
    const strutY = Math.round(topSy + (groundSy - topSy) * 0.65);
    for (let x = sx + 5; x <= sx + sw - 6; x++) {
      put(x, strutY, C.trampFrame);
      put(x, strutY + 1, C.ink);
    }

    // 4. Elastic bouncy bed (spring flex dip effect!)
    // When flex > 0, the center curves down dynamically!
    const dip = Math.round(TRAMP.flex * 6);
    const midX = sx + sw / 2;

    // Coiled springs connecting frame to jumping mat
    for (let x = sx + 2; x <= sx + sw - 2; x++) {
      const relMid = (x - midX) / (sw / 2);
      const dy = Math.round((1 - relMid * relMid) * dip);
      const y = topSy + dy;

      // Outer springs (first 8px and last 8px)
      if (x < sx + 9 || x > sx + sw - 9) {
        if ((x & 1) === 0) {
          put(x, y + 1, C.trampSpring);
          put(x, y + 2, C.ink);
        } else {
          put(x, y, C.trampSpring);
          put(x, y + 1, C.ink);
        }
      } else {
        // Red jumping mat with bright top highlight and dark underside
        put(x, y - 1, C.ink);
        put(x, y, C.trampMatL);
        put(x, y + 1, C.trampMat);
        put(x, y + 2, C.trampMatD);
        put(x, y + 3, C.ink);

        // Center crosshair / logo target on trampoline mat
        if (Math.abs(x - midX) <= 6 && dy === dip) {
          put(x, y + 1, C.trampSpring);
        }
      }
    }

    // 5. Heavy outer tubular metal ring frame
    for (let x = sx; x <= sx + sw; x++) {
      put(x, topSy - 1, C.trampFrameL);
      put(x, topSy, C.trampFrame);
      put(x, topSy + 1, C.ink);
    }
    // Left & right frame rounded caps
    for (let y = topSy - 1; y <= topSy + 3; y++) {
      put(sx, y, C.ink);
      put(sx + 1, y, C.trampFrameL);
      put(sx + sw - 1, y, C.trampFrame);
      put(sx + sw, y, C.ink);
    }

    // 6. Underneath mechanical coil springs connecting to legs and strut
    const springXs = [sx + Math.round(sw * 0.22), sx + Math.round(sw * 0.5), sx + Math.round(sw * 0.78)];
    for (const spx of springXs) {
      for (let y = topSy + 4; y < strutY; y++) {
        const zig = ((y - topSy) & 2) === 0;
        put(spx + (zig ? 0 : 2), y, C.trampSpring);
        put(spx + (zig ? 1 : 3), y, C.ink);
      }
    }
  }

  function drawBubble() {
    if (!bubble.active) return;
    const { w, h, lines } = bubble;
    const v = doll ? doll.variant : 'normal';
    const head = doll.parts.head.body.getPosition();
    const hx = Math.round(screenX(head.x));
    const headTop = Math.round(screenY(head.y)) - 7;
    const padSide = v === 'ninja' ? 7 : 3;
    const bx = clamp(Math.round(hx - w / 2), padSide, Math.max(padSide, W - w - padSide));
    const by = Math.max(4, headTop - 5 - h);
    const inBox = (x, y) => x >= bx && x < bx + w && y >= by && y < by + h
      && !((x === bx || x === bx + w - 1) && (y === by || y === by + h - 1));
    const put = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = c; };
    const blend = (x, y, c, t) => { if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = mix(buf[y * W + x], c, t); };

    // Stepped offset shadow (ghost gets a faint icy glow instead of hard shadow)
    for (let y = by + 2; y < by + h + 2; y++) {
      for (let x = bx + 2; x < bx + w + 2; x++) {
        if (x >= 0 && x < W && y >= 0 && y < H && inBox(x - 2, y - 2)) {
          buf[y * W + x] = mix(buf[y * W + x], v === 'ghost' ? C.ghostO : C.shadow, v === 'ghost' ? 0.2 : 0.4);
        }
      }
    }

    let textCol = C.ink;
    let textShadow = 0;
    let tailOut = C.paperInk, tailFill = C.paper, tailShade = C.paperBevel;

    if (v === 'armored') {
      // Riveted forged-steel knight plaque with brass corner studs
      textCol = C.paperHi; textShadow = C.armorO;
      tailOut = C.armorO; tailFill = C.armorD; tailShade = C.armorO;
      for (let ly = 0; ly < h; ly++) {
        for (let lx = 0; lx < w; lx++) {
          if (!inBox(bx + lx, by + ly)) continue;
          let c;
          if (lx === 0 || lx === w - 1 || ly === 0 || ly === h - 1) c = C.armorO;
          else if (lx === 1 || ly === 1) c = (lx === w - 2 || ly === h - 2) ? C.armorM : C.armorHi;
          else if (lx === w - 2 || ly === h - 2) c = C.armorD;
          else {
            const g = hash(lx, ly);
            c = g < 0.14 ? C.armorM : g < 0.25 ? C.uiPanelD : C.armorD;
          }
          put(bx + lx, by + ly, c);
        }
      }
      for (const [rx, ry] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) {
        put(bx + rx, by + ry, C.armorGold);
      }
    } else if (v === 'cyber') {
      // Holographic neon-cyan terminal with CRT scanlines & glowing corner brackets
      textCol = C.cyberCyanL; textShadow = C.cyberO;
      tailOut = C.cyberCyan; tailFill = C.cyberO; tailShade = C.cyberCyanD;
      const scanShift = Math.floor(simTime * 10) & 1;
      for (let ly = 0; ly < h; ly++) {
        for (let lx = 0; lx < w; lx++) {
          if (!inBox(bx + lx, by + ly)) continue;
          const border = lx === 0 || lx === w - 1 || ly === 0 || ly === h - 1;
          const cornerBracket = (lx <= 3 || lx >= w - 4) && (ly <= 3 || ly >= h - 4) && (lx === 1 || lx === w - 2 || ly === 1 || ly === h - 2);
          if (border) put(bx + lx, by + ly, C.cyberCyan);
          else if (cornerBracket) put(bx + lx, by + ly, C.cyberCyanL);
          else blend(bx + lx, by + ly, ((ly + scanShift) & 1) ? C.cyberD : C.cyberO, 0.88);
        }
      }
    } else if (v === 'ninja') {
      // Japanese shinobi scroll: warm parchment with rolled crimson-and-gold wooden endcaps!
      textCol = C.ninjaO;
      tailOut = C.ninjaO; tailFill = C.paper; tailShade = C.paperBevel;
      for (let ly = 0; ly < h; ly++) {
        for (let lx = 0; lx < w; lx++) {
          if (!inBox(bx + lx, by + ly)) continue;
          let c;
          if (ly === 0 || ly === h - 1 || lx === 0 || lx === w - 1) c = C.ninjaO;
          else if (ly === 1 || ly === h - 2) c = C.ninjaRed;
          else {
            const g = hash(lx, ly);
            c = g < 0.1 ? C.paperL : g < 0.2 ? C.paperD : C.paper;
          }
          put(bx + lx, by + ly, c);
        }
      }
      // Left & right rolled wooden scroll rods protruding 3px on each side
      for (const side of [-1, 1]) {
        const rx = side < 0 ? bx - 3 : bx + w;
        for (let ly = -1; ly <= h; ly++) {
          const cap = ly === -1 || ly === h;
          const gold = ly === 0 || ly === h - 1;
          for (let dx = 0; dx < 3; dx++) {
            const col = cap ? C.ninjaO : gold ? C.ninjaGold : dx === 0 ? C.ninjaRedL : dx === 1 ? C.ninjaRed : C.ninjaO;
            put(rx + dx, by + ly, col);
          }
        }
      }
    } else if (v === 'slime') {
      // Glossy toxic-lime jelly bubble with animated oozing drips underneath!
      textCol = C.slimeO;
      tailOut = C.slimeO; tailFill = C.slimeL; tailShade = C.slimeM;
      for (let ly = 0; ly < h; ly++) {
        for (let lx = 0; lx < w; lx++) {
          if (!inBox(bx + lx, by + ly)) continue;
          let c;
          if (lx === 0 || lx === w - 1 || ly === 0 || ly === h - 1) c = C.slimeO;
          else if (ly === 1 || lx === 1) c = C.slimeHi;
          else if (ly >= h - 3) c = C.slimeM;
          else c = hash(lx, ly) < 0.12 ? C.slimeM : C.slimeL;
          put(bx + lx, by + ly, c);
        }
      }
      // Glossy jelly highlight blob top-left
      put(bx + 3, by + 2, C.paperHi); put(bx + 4, by + 2, C.paperHi); put(bx + 5, by + 2, C.slimeHi);
      put(bx + 3, by + 3, C.slimeHi);
      // Animated pixel slime drips hanging along bottom edge
      for (let d = 0; d < 3; d++) {
        const dx = bx + Math.round((w - 10) * (0.18 + d * 0.34)) + 4;
        const len = 2 + Math.round((Math.sin(simTime * 3.2 + d * 2.1) + 1) * 1.4);
        for (let dy = 0; dy < len; dy++) {
          put(dx, by + h + dy, dy === len - 1 ? C.slimeHi : C.slimeL);
          put(dx - 1, by + h + dy, C.slimeO);
          put(dx + 1, by + h + dy, C.slimeO);
        }
        put(dx, by + h + len, C.slimeO);
      }
    } else if (v === 'magma') {
      // Cracked volcanic obsidian tablet with glowing lava rim & rising embers
      textCol = C.magmaCore; textShadow = C.magmaO;
      tailOut = C.magmaRed; tailFill = C.magmaD; tailShade = C.magmaO;
      const flick = Math.floor(simTime * 12);
      for (let ly = 0; ly < h; ly++) {
        for (let lx = 0; lx < w; lx++) {
          if (!inBox(bx + lx, by + ly)) continue;
          let c;
          if (lx === 0 || lx === w - 1 || ly === 0 || ly === h - 1) {
            c = ((lx + ly + flick) % 5 === 0) ? C.magmaGlow : C.magmaRed;
          } else if (lx === 1 || lx === w - 2 || ly === 1 || ly === h - 2) {
            c = C.magmaO;
          } else {
            const g = hash(lx, ly);
            c = g < 0.06 ? C.magmaRed : g < 0.2 ? C.magmaM : C.magmaD;
          }
          put(bx + lx, by + ly, c);
        }
      }
      // Corner glowing embers + flickering top sparks
      for (const [rx, ry] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) put(bx + rx, by + ry, C.magmaCore);
      for (let s = 0; s < 3; s++) {
        const sx = bx + 4 + ((s * 17 + flick * 3) % Math.max(4, w - 8));
        const sy = by - 1 - ((flick + s) & 1);
        put(sx, sy, (s & 1) ? C.magmaGlow : C.magmaCore);
      }
    } else if (v === 'ghost') {
      // Translucent spectral mist bubble — sky shows through! Wavy tattered bottom edge
      textCol = C.ghostEye;
      tailOut = C.ghostD; tailFill = C.ghostL; tailShade = C.ghostM;
      for (let ly = 0; ly < h; ly++) {
        for (let lx = 0; lx < w; lx++) {
          if (!inBox(bx + lx, by + ly)) continue;
          const border = lx === 0 || lx === w - 1 || ly === 0 || ly === h - 1;
          if (border) blend(bx + lx, by + ly, (lx === 0 || ly === 0) ? C.ghostHi : C.ghostD, 0.85);
          else blend(bx + lx, by + ly, ly < 3 ? C.ghostHi : C.ghostL, 0.72);
        }
      }
      // Animated spectral wisps along bottom edge
      for (let lx = 3; lx < w - 3; lx += 3) {
        const drop = Math.round((Math.sin(simTime * 4 + lx * 0.6) + 1) * 0.9);
        for (let dy = 0; dy <= drop; dy++) blend(bx + lx, by + h + dy, C.ghostHi, 0.55);
      }
    } else {
      // Normal Noob: classic aged warm parchment card
      for (let ly = 0; ly < h; ly++) {
        for (let lx = 0; lx < w; lx++) {
          if (!inBox(bx + lx, by + ly)) continue;
          let c;
          if (lx === 0 || lx === w - 1 || ly === 0 || ly === h - 1) c = C.paperInk;
          else if (lx === 1 || ly === 1) c = (lx === w - 2 || ly === h - 2) ? C.paperD : C.paperHi;
          else if (lx === w - 2 || ly === h - 2) c = C.paperBevel;
          else if ((lx === 2 || lx === w - 3) && (ly === 2 || ly === h - 3)) c = C.paperPin;
          else if (ly === h - 3 && ((lx & 1) === 0)) c = C.paperD;
          else {
            const g = hash(lx, ly);
            c = g < 0.08 ? C.paperL : g < 0.17 ? C.paperD : C.paper;
          }
          put(bx + lx, by + ly, c);
        }
      }
    }

    // Shaded pixel pointer tail pointing down at his head.
    const tailX = clamp(hx, bx + 5, bx + w - 6);
    const tailTop = by + h;
    if (tailTop + 3 <= headTop + 1) {
      for (let i = 0; i < 3; i++) {
        const half = 2 - i;
        for (let dx = -half; dx <= half; dx++) {
          const c = Math.abs(dx) === half ? tailOut : (dx === half - 1 ? tailShade : tailFill);
          if (v === 'ghost') blend(tailX + dx, tailTop + i, c, 0.78);
          else put(tailX + dx, tailTop + i, c);
        }
      }
      if (v !== 'cyber' && v !== 'ghost') {
        put(tailX - 1, tailTop - 1, tailFill);
        put(tailX, tailTop - 1, tailFill);
        put(tailX + 1, tailTop - 1, tailShade);
      }
    }

    // Typewriter text, revealed one glyph at a time.
    let remaining = Math.floor(bubble.shown);
    for (let i = 0; i < lines.length && remaining > 0; i++) {
      let x = bx + 1 + BUBBLE_PAD_X;
      const y = by + 1 + BUBBLE_PAD_Y + i * BUBBLE_LINE;
      for (const ch of lines[i]) {
        if (remaining <= 0) break;
        const g = glyphOf(ch);
        for (let r = 0; r < g.rows.length; r++) {
          for (let c = 0; c < g.w; c++) {
            if (g.rows[r][c] === '#') {
              if (textShadow) put(x + c, y + r + 1, textShadow);
              put(x + c, y + r, textCol);
            }
          }
        }
        x += g.w + 1;
        remaining--;
      }
    }
  }

  function render() {
    const jitterX = shake > 0.3 ? (Math.random() - 0.5) * 2 * shake : 0;
    const jitterY = shake > 0.3 ? (Math.random() - 0.5) * 2 * shake : 0;
    viewX = clamp(Math.round(cam.x + jitterX), 0, MW - W);
    viewY = clamp(Math.round(cam.y + jitterY), 0, MH - H);
    const horizon = MAP_TOP * PPS - viewY;

    drawChamber(horizon);

    for (let y = 0; y < H; y++) {
      const row = (viewY + y) * MW + viewX, out = y * W;
      for (let x = 0; x < W; x++) {
        const color = mapCol[row + x];
        if (color) buf[out + x] = color;
      }
    }

    drawTrampoline();
    drawProps();
    drawShadow();
    drawAfterimages();

    for (const item of DRAW) {
      if (item.cap) {
        if (!doll.joints[item.cap]) continue;
        const a = doll.joints[item.cap].getAnchorA();
        const style = doll.custom ? NOOB_TYPES[doll.custom.appearance[item.ramp === 'pants' ? 'legs' : 'arms']] : doll;
        drawDisc(screenX(a.x), screenY(a.y), 5,
          style.capM || RAMP[item.ramp].m,
          style.capO || RAMP[item.ramp].o);
      } else {
        if (item.part === 'head') drawSpine();
        const part = doll.parts[item.part];
        const p = part.body.getPosition();
        const angle = part.body.getAngle();
        if (part.tornSprite) {
          drawSprite(screenX(p.x), screenY(p.y), Math.cos(angle), Math.sin(angle),
            part.tornSprite.hw, part.tornSprite.hh, part.tornSprite);
        } else {
          drawBox(screenX(p.x), screenY(p.y), Math.cos(angle), Math.sin(angle),
            part.def.hw * PPS, part.def.hh * PPS, part.tex, part.outline);
        }
      }
    }

    for (let i = 0; i < bloodCount; i++) {
      const px = Math.floor(screenX(bx[i])), py = Math.floor(screenY(by[i]));
      if (px >= 0 && px < W && py >= 0 && py < H) {
        const fl = FLUIDS[btype[i]] || FLUIDS[0];
        buf[py * W + px] = i & 3 ? fl.m : fl.l;
      }
    }

    for (let i = 0; i < chipCount; i++) {
      const px = Math.floor(screenX(cxArr[i])), py = Math.floor(screenY(cyArr[i]));
      if (px >= 0 && px < W && py >= 0 && py < H) buf[py * W + px] = i & 1 ? C.boneL : C.bone;
    }

    drawWeapons();
    drawFx();

    if (grab) {
      const from = grab.getAnchorB(), to = grab.getTarget();
      drawDashedLine(screenX(from.x), screenY(from.y), screenX(to.x), screenY(to.y));
    }

    drawPropPreview();
    drawBubble();
    drawHud();
    ctx.putImageData(image, 0, 0);
  }

  function updateCamera(dt, snap) {
    const p = doll.parts.torso.body.getPosition();
    const px = p.x * PPS, py = (MAP_TOP - p.y) * PPS;
    const narrowDrawer = stage.clientWidth <= 520 && !stage.classList.contains('is-sidebar-collapsed');
    let tx = px - W * (narrowDrawer ? 0.63 : 0.5), ty = py - H * 0.6;
    if (grab) {
      // While held, only scroll when the ragdoll nears an edge so the grab target stays put.
      tx = clamp(cam.x, px - W * 0.78, px - W * 0.22);
      ty = clamp(cam.y, py - H * 0.72, py - H * 0.25);
    }
    tx = clamp(tx, 0, MW - W);
    ty = clamp(ty, 0, MH - H);
    const f = snap ? 1 : 1 - Math.exp(-dt * 6);
    cam.x += (tx - cam.x) * f;
    cam.y += (ty - cam.y) * f;
  }

  function resize() {
    const vw = Math.max(1, stage.clientWidth), vh = Math.max(1, stage.clientHeight);
    let scale = clamp(Math.round(Math.min(vw, vh * 1.5) / 340), 2, 10);
    while (Math.ceil(vw / scale) > MW || Math.ceil(vh / scale) > MH) scale++;
    const nextW = Math.ceil(vw / scale), nextH = Math.ceil(vh / scale);
    canvas.style.width = nextW * scale + 'px';
    canvas.style.height = nextH * scale + 'px';
    if (nextW === W && nextH === H) return;
    W = nextW;
    H = nextH;
    canvas.width = W;
    canvas.height = H;
    image = ctx.createImageData(W, H);
    buf = new Uint32Array(image.data.buffer);
    updateCamera(0, true);
  }

  // ---------------------------------------------------------------- sandbox props

  const PROP_LIMIT = 48;
  const propStyles = Object.fromEntries(Object.entries({
    wood: [0x382820, 0x66432c, 0xa9713d, 0xd9a565, 0xe6bd80],
    steel: [0x171f29, 0x30434e, 0x546e77, 0x91a9a8, 0xd6decd],
    hazard: [0x261f23, 0x654031, 0xb97436, 0xe8ac53, 0xffdd7d],
    blue: [0x162439, 0x253a53, 0x386c91, 0x75b5be, 0xa6f0e4],
    rubber: [0x15171d, 0x262830, 0x424852, 0x686b73, 0xc2c4c6],
    spring: [0x232630, 0x2a494e, 0x4b7974, 0x91bb87, 0xdaf19a],
    glass: [0x19333b, 0x2e5567, 0x62a4b1, 0x9dd8d6, 0xe5fff1],
    red: [0x381d27, 0x672e37, 0xa95549, 0xd78d65, 0xffc490],
  }).map(([name, colors]) => [name, colors.map(abgr)]));
  const propCatalog = {
    crate: { name: 'Cargo Crate', tag: 'Stackable · wood', group: 'Build', w: 38, h: 32, style: 'wood', art: 'crate', density: 0.42 },
    beam: { name: 'Steel Girder', tag: 'Long · heavy', group: 'Build', w: 78, h: 14, style: 'steel', art: 'girder', density: 1.2 },
    block: { name: 'Steel Block', tag: 'Solid · heavy', group: 'Build', w: 36, h: 36, style: 'steel', art: 'plate', density: 2.2 },
    pallet: { name: 'Loading Pallet', tag: 'Wide · light', group: 'Build', w: 58, h: 12, style: 'wood', art: 'slat', density: 0.38 },
    shield: { name: 'Blast Shield', tag: 'Anchored · cover', group: 'Build', w: 13, h: 58, style: 'glass', art: 'glass', fixed: true },
    ramp: { name: 'Launch Ramp', tag: 'Anchored · slopes up', group: 'Build', w: 65, h: 24, style: 'hazard', art: 'ramp', fixed: true },
    weight: { name: 'Anvil Weight', tag: 'Extra heavy', group: 'Kinetics', w: 45, h: 27, style: 'steel', art: 'anvil', density: 3.3 },
    drum: { name: 'Oil Drum', tag: 'Rolling · steel', group: 'Kinetics', w: 34, h: 34, style: 'blue', art: 'drum', density: 0.8 },
    tire: { name: 'Truck Tire', tag: 'Rolling · rubber', group: 'Kinetics', w: 42, h: 42, style: 'rubber', art: 'tire', density: 0.53, bounce: 0.64 },
    ball: { name: 'Bounce Ball', tag: 'Rolling · high bounce', group: 'Kinetics', w: 27, h: 27, style: 'red', art: 'ball', density: 0.25, bounce: 0.94 },
    barrel: { name: 'Buoy Drum', tag: 'Rolling · low mass', group: 'Kinetics', w: 31, h: 31, style: 'hazard', art: 'drum', density: 0.18, bounce: 0.37 },
    spring: { name: 'Spring Pad', tag: 'Anchored · upward kick', group: 'Kinetics', w: 54, h: 13, style: 'spring', art: 'spring', fixed: true, launch: 59 },
    bumper: { name: 'Pinball Bumper', tag: 'Anchored · radial kick', group: 'Kinetics', w: 31, h: 31, style: 'hazard', art: 'bumper', fixed: true, launch: 49 },
    cushion: { name: 'Crash Mat', tag: 'Wide · impact cushion', group: 'Kinetics', w: 58, h: 14, style: 'blue', art: 'cushion', density: 0.22, soft: true },
  };
  const props = [], propKicks = [];
  const propOptions = new Map();
  const propList = document.getElementById('prop-catalog');
  const countLabel = document.getElementById('prop-count');
  const clearPropsButton = document.getElementById('clear-props');
  const clearPropsText = clearPropsButton.textContent;
  let propTool = null, clearPropsUntil = 0;

  function propTexture(def) {
    const { w, h, art, style } = def;
    const palette = propStyles[style];
    const data = new Uint32Array(w * h);
    const round = ['drum', 'tire', 'ball', 'bumper'].includes(art);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (x + 0.5) / w * 2 - 1, ny = (y + 0.5) / h * 2 - 1;
        const d = Math.hypot(nx, ny);
        const rim = Math.min(x, y, w - 1 - x, h - 1 - y);
        const grain = hash(x >> 1, y + w * 5);
        let shade = Math.min(3, Math.max(1, 2 + (grain < 0.14 ? -1 : grain > 0.94 ? 1 : 0)));
        if (round) {
          if (d >= 1) continue;
          if (d > 0.91) shade = 0;
          else if (art === 'tire') {
            if (d < 0.44) shade = d < 0.37 ? 1 : 0;
            else if (d > 0.72) shade = (Math.floor((Math.atan2(ny, nx) + Math.PI) * 4) & 1) ? 2 : 3;
          } else if (art === 'drum') {
            if (d > 0.82 || (d > 0.56 && d < 0.65)) shade = ny < 0 ? 3 : 1;
            else if (x >= w / 2 && x <= w / 2 + 3 && y < h / 2 && y > h / 3) shade = 4;
          } else if (art === 'bumper') {
            shade = d > 0.72 ? 3 : d > 0.5 ? ((x + y) % 8 < 4 ? 0 : 2) : ny < -0.1 ? 4 : 2;
          } else {
            shade = ny < -0.32 && nx < 0.15 ? 3 : ny > 0.51 || nx > 0.65 ? 1 : 2;
            if ((nx + 0.35) ** 2 + (ny + 0.43) ** 2 < 0.09) shade = 4;
          }
        } else {
          if (art === 'ramp' && y < h - 1 - Math.floor((x + 1) * h / w)) continue;
          if (art === 'anvil' && y >= 8 && y < h - 6 && (x < 8 || x >= w - 8)) continue;
          if (art === 'ramp' && y <= h - 1 - Math.floor((x + 1) * h / w) + 2) {
            shade = x % 12 < 7 ? 4 : 0;
          } else if (rim === 0) shade = 0;
          else if (rim === 1) shade = x === 1 || y === 1 ? 3 : 1;
          else if (art === 'crate') {
            shade = (x % 8 === 0 || y % 10 === 0) ? 1 : shade;
            if (Math.abs(nx - ny) < 0.15 || Math.abs(nx + ny) < 0.15) shade = 3;
            if (rim < 4) shade = 1;
          } else if (art === 'slat') shade = y < 4 || y >= h - 3 || x % 17 > 12 ? 3 : 0;
          else if (art === 'girder') shade = y < 4 || y >= h - 4 ? 3 : (x + y * 2) % 17 < 6 ? 2 : 1;
          else if (art === 'glass') shade = rim <= 2 ? 1 : (x + y * 2) % 25 < 3 ? 4 : 2;
          else if (art === 'spring') shade = y < 4 || y >= h - 3 ? 3 : (x + y * 3) % 12 < 5 ? 4 : 0;
          else if (art === 'cushion') shade = x % 9 === 0 || y === h - 4 ? 1 : y < 5 ? 3 : 2;
          else if (art === 'plate' || art === 'anvil') shade = rim <= 3 || y % 12 === 0 ? 1 : shade;
          if (rim === 3 && (x === 3 || x === w - 4) && (y === 3 || y === h - 4) && art !== 'ramp') shade = 4;
        }
        data[y * w + x] = palette[shade];
      }
    }
    return { w, h, d: data, round };
  }

  function propFixture(def) {
    const x = def.w / (2 * PPS), y = def.h / (2 * PPS);
    if (def.texture.round) return new P.Circle(x);
    if (def.art === 'ramp') return new P.Polygon([new P.Vec2(-x, -y), new P.Vec2(x, -y), new P.Vec2(x, y)]);
    return new P.Box(x, y);
  }

  function makeProp(def, point) {
    const body = world.createBody({ type: def.fixed ? 'static' : 'dynamic', position: point, bullet: !def.fixed, angularDamping: 0.22 });
    const prop = { body, def, lastKick: -1 };
    body.setUserData(prop);
    body.createFixture({ shape: propFixture(def), density: def.density || 1, friction: 0.62,
      restitution: def.bounce || 0.08, filterCategoryBits: 0x0004, filterMaskBits: 0x0007 });
    props.push(prop);
    refreshPropCount();
    return prop;
  }

  function canPlaceProp(def, p) {
    const x = def.w / (2 * PPS), y = def.h / (2 * PPS);
    if (p.x - x < 0 || p.x + x > MAP_W || p.y - y < MAP_BOTTOM || p.y + y > MAP_TOP) return false;
    const bounds = new P.AABB(new P.Vec2(p.x - x + 0.06, p.y - y + 0.06), new P.Vec2(p.x + x - 0.06, p.y + y - 0.06));
    const shape = propFixture(def);
    const transform = new P.Transform(p, 0);
    let free = true;
    world.queryAABB(bounds, (fixture) => {
      if (fixture.isSensor()) return true;
      const other = fixture.getShape();
      if (!P.testOverlap(shape, 0, other, 0, transform, fixture.getBody().getTransform())) return true;
      free = false;
      return false;
    });
    return free;
  }

  function findProp(point, dynamicOnly = false) {
    for (let i = props.length - 1; i >= 0; i--) {
      const prop = props[i];
      if ((!dynamicOnly || !prop.def.fixed) && prop.body.getFixtureList().testPoint(point)) return prop;
    }
    return null;
  }

  function disarmClearProps() {
    clearPropsUntil = 0;
    clearPropsButton.textContent = clearPropsText;
  }

  function refreshPropCount() {
    countLabel.value = `${props.length} / ${PROP_LIMIT}`;
    clearPropsButton.disabled = props.length === 0;
    disarmClearProps();
  }

  function removeProp(prop) {
    if (grab && grab.getBodyB() === prop.body) releaseGrab();
    world.destroyBody(prop.body);
    props.splice(props.indexOf(prop), 1);
    refreshPropCount();
  }

  function setPropTool(id) {
    propTool = id;
    canvas.classList.toggle('prop-tool', id !== null);
    canvas.classList.remove('prop-invalid');
    const active = id === 'remove' ? 'Click a prop to remove it · Esc to grab' : id === null ? null
      : `Click to place ${propCatalog[id].name} · Esc to grab`;
    if (active !== null) hint.textContent = active;
    for (const [key, button] of propOptions) button.setAttribute('aria-pressed', String(key === id));
  }

  function usePropTool(point) {
    if (propTool === 'remove') {
      const prop = findProp(point);
      if (prop) {
        removeProp(prop);
        playSound('click', 0.7);
      }
      return;
    }
    const def = propCatalog[propTool];
    if (props.length >= PROP_LIMIT || !canPlaceProp(def, point)) {
      hint.textContent = props.length >= PROP_LIMIT ? 'Prop limit reached · remove a prop first' : 'No room here · try an open spot';
      return;
    }
    makeProp(def, point);
    hint.textContent = `${def.name} placed · click to place again · Esc to grab`;
    playSound('click', 0.75);
  }

  function queuePropBounce(contact, a, b) {
    const pad = a?.def?.launch ? a : b?.def?.launch ? b : null;
    if (!pad) return false;
    const target = pad === a ? b : a;
    if (!target?.def || target.def.fixed) return false;
    const normal = contact.getWorldManifold(null)?.normal;
    if (!normal) return false;
    const sign = pad === a ? 1 : -1;
    const nx = normal.x * sign, ny = normal.y * sign;
    if (pad.def.art === 'spring' && ny < 0.6) return false;
    if (simTime - pad.lastKick >= 0.12) {
      pad.lastKick = simTime;
      propKicks.push({ pad, target, nx, ny });
    }
    return true;
  }

  function applyPropBounces() {
    for (const { pad, target, nx, ny } of propKicks) {
      const connected = target.doll === doll ? connectedPartIds(target) : null;
      const movesTorso = connected?.has('torso');
      const body = movesTorso ? doll.parts.torso.body : target.body;
      const v = body.getLinearVelocity();
      const push = Math.max(pad.def.launch - (v.x * nx + v.y * ny), 0);
      if (connected) {
        if (movesTorso && doll.mode !== 'dead') setMode('limp');
        for (const id of connected) {
          const partBody = doll.parts[id].body;
          const velocity = partBody.getLinearVelocity();
          partBody.setLinearVelocity(new P.Vec2(velocity.x + nx * push, velocity.y + ny * push));
        }
      } else body.setLinearVelocity(new P.Vec2(v.x + nx * push, v.y + ny * push));
      const p = pad.body.getPosition();
      spawnRing(p.x, p.y, 3.8, 0.28, C.cyberCyanD, C.cyberCyanL);
      playSpringBoing(panFor(p.x));
    }
    propKicks.length = 0;
  }

  function drawProps() {
    for (const { body, def } of props) {
      const p = body.getPosition(), a = body.getAngle();
      drawSprite(screenX(p.x), screenY(p.y), Math.cos(a), Math.sin(a), def.w / 2, def.h / 2, def.texture);
    }
  }

  function drawPropPreview() {
    if (!propTool || propTool === 'remove' || !cursorOnCanvas) return;
    const p = pointerWorld(), def = propCatalog[propTool];
    const valid = props.length < PROP_LIMIT && canPlaceProp(def, p);
    const x = screenX(p.x), y = screenY(p.y);
    drawSprite(x, y, 1, 0, def.w / 2, def.h / 2, def.texture, 0.55);
    const color = valid ? C.cyberCyanL : C.magmaGlow;
    const l = Math.round(x - def.w / 2), r = Math.round(x + def.w / 2);
    const t = Math.round(y - def.h / 2), b = Math.round(y + def.h / 2);
    for (const [px, py, sx, sy] of [[l, t, 1, 1], [r, t, -1, 1], [l, b, 1, -1], [r, b, -1, -1]]) {
      drawPixelLine(px, py, px + sx * 4, py, color);
      drawPixelLine(px, py, px, py + sy * 4, color);
    }
    canvas.classList.toggle('prop-invalid', !valid);
  }

  function buildPropCatalog() {
    let group = '';
    for (const [id, def] of Object.entries(propCatalog)) {
      def.texture = propTexture(def);
      if (def.group !== group) {
        group = def.group;
        const heading = document.createElement('h2');
        heading.className = 'ui-props__group';
        heading.textContent = group;
        propList.append(heading);
      }
      const button = document.createElement('button');
      button.className = 'ui-noob-option';
      button.type = 'button';
      button.dataset.prop = id;
      button.setAttribute('aria-pressed', 'false');
      const portrait = document.createElement('span');
      portrait.className = 'ui-noob-option__portrait';
      portrait.setAttribute('aria-hidden', 'true');
      const thumb = document.createElement('canvas');
      thumb.width = thumb.height = 32;
      const art = thumb.getContext('2d');
      const image = art.createImageData(32, 32);
      const pixels = new Uint32Array(image.data.buffer);
      const scale = Math.min(1, 28 / def.w, 28 / def.h);
      const w = Math.round(def.w * scale), h = Math.round(def.h * scale);
      const x0 = Math.floor((32 - w) / 2), y0 = Math.floor((32 - h) / 2);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          pixels[(y + y0) * 32 + x + x0] = def.texture.d[Math.floor((y + 0.5) * def.h / h) * def.w + Math.floor((x + 0.5) * def.w / w)];
        }
      }
      art.putImageData(image, 0, 0);
      portrait.append(thumb);
      const details = document.createElement('span');
      details.className = 'ui-noob-option__details';
      const name = document.createElement('strong'), tag = document.createElement('span');
      name.textContent = def.name;
      tag.textContent = def.tag;
      details.append(name, tag);
      const check = document.createElement('span');
      check.className = 'ui-noob-option__check';
      check.setAttribute('aria-hidden', 'true');
      button.append(portrait, details, check);
      propList.append(button);
      propOptions.set(id, button);
    }
    const remove = sidebar.querySelector('[data-prop-tool="remove"]');
    propOptions.set('remove', remove);
    for (const [id, button] of propOptions) {
      button.addEventListener('click', () => {
        const next = propTool === id ? null : id;
        equipWeapon('grab');
        setPropTool(next);
        unlockAudio();
        playSound('click', 0.55);
      });
    }
    document.getElementById('prop-grab').addEventListener('click', () => equipWeapon('grab'));
    clearPropsButton.addEventListener('click', () => {
      if (performance.now() > clearPropsUntil) {
        clearPropsUntil = performance.now() + 3500;
        clearPropsButton.textContent = 'Confirm clear';
        return;
      }
      while (props.length) removeProp(props[props.length - 1]);
      playSound('click', 0.7);
    });
  }

  // ---------------------------------------------------------------- weapons

  const WEAPONS = {
    grab: { hint: HINT_IDLE, interval: 0 },
    bat: { hint: 'Click near a Noob to swing · Esc to grab', interval: 0.34 },
    blaster: { hint: 'Hold to auto-aim and fire · Esc to grab', interval: 0.18 },
    rocket: { hint: 'Hold to launch homing rockets · Esc to grab', interval: 0.9 },
  };
  const weaponButtons = [...sidebar.querySelectorAll('[data-weapon]')];
  const weaponCursor = document.getElementById('weapon-cursor');
  const weaponSprite = weaponCursor.querySelector('img');
  const rockets = [], tracers = [], explosions = [];
  const blastPalette = [0x352434, 0x702633, 0xc54229, 0xee752d, 0xffbe50, 0xffe995, 0xfff6cf].map(abgr);
  const BLAST_RADIUS = 15;
  const BLAST_DURATION = 1.6;
  let weapon = 'grab', firePointer = null, fireAt = 0;
  let cursorOnCanvas = false, weaponKick = 0;

  function stopFiring() {
    const id = firePointer;
    firePointer = null;
    if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  function equipWeapon(id) {
    stopFiring();
    if (grab) releaseGrab();
    setPropTool(null);
    weapon = id;
    weaponKick = 0;
    canvas.classList.toggle('weapon-equipped', id !== 'grab');
    if (id !== 'grab') weaponSprite.src = `./ui/weapon-${id}.svg`;
    hint.textContent = id === 'grab' && doll.mode === 'dead' ? 'Oof. Press Reset' : WEAPONS[id].hint;
    for (const button of weaponButtons) button.setAttribute('aria-pressed', String(button.dataset.weapon === id));
    updateWeaponCursor();
  }

  function updateWeaponCursor() {
    weaponCursor.hidden = weapon === 'grab' || !cursorOnCanvas;
    if (weaponCursor.hidden) return;
    const scaleX = canvas.clientWidth / W, scaleY = canvas.clientHeight / H;
    const t = doll.parts.torso.body.getPosition();
    const dx = (screenX(t.x) - pointer.x) * scaleX;
    const dy = (screenY(t.y) - pointer.y) * scaleY;
    const angle = Math.atan2(dy, dx);
    const recoil = weapon === 'bat' ? 0 : weaponKick * 7;
    const swing = weapon === 'bat' ? weaponKick * (dx < 0 ? -1.1 : 1.1) : 0;
    weaponCursor.style.transform = `translate(${pointer.x * scaleX - 32 - Math.cos(angle) * recoil}px, ${pointer.y * scaleY - 20 - Math.sin(angle) * recoil}px) rotate(${angle + swing}rad) scaleY(${dx < 0 ? -1 : 1})`;
  }

  function weaponHit(part, point, dx, dy, damage, knockback) {
    const body = part.body;
    const local = body.getLocalPoint(point);
    const u = clamp(Math.floor((local.x + part.def.hw) * PPS), 0, part.def.w - 1);
    const v = clamp(Math.floor((part.def.hh - local.y) * PPS), 0, part.def.h - 1);
    paintMark(part, u, v, damage >= 20 ? 4 : 2, false, damage >= 20);
    if (doll.mode !== 'dead') {
      doll.hp = Math.max(0, doll.hp - damage * doll.damageScale);
      setMode(doll.hp === 0 ? 'dead' : 'limp');
    }
    const force = body.getMass() * knockback;
    body.applyLinearImpulse(new P.Vec2(dx * force, dy * force), point, true);
  }

  function swingBat(origin) {
    playSound('swish', 0.85, 0.9, panFor(origin.x));
    let nearest = null, point = null, reach = 4.25;
    for (const part of Object.values(doll.parts)) {
      const local = part.body.getLocalPoint(origin);
      const x = clamp(local.x, -part.def.hw, part.def.hw);
      const y = clamp(local.y, -part.def.hh, part.def.hh);
      const distance = Math.hypot(x - local.x, y - local.y);
      if (distance >= reach) continue;
      nearest = part;
      point = part.body.getWorldPoint(new P.Vec2(x, y));
      reach = distance;
    }
    if (!nearest) return;
    const center = nearest.body.getPosition();
    const dx = origin.x <= center.x ? 0.92 : -0.92;
    weaponHit(nearest, point, dx, 0.42, 22, 46);
    playSound('thud', 0.95, 1.14, panFor(point.x));
    spawnRing(point.x, point.y, 3.1, 0.2, C.armorGold, C.paperHi);
    for (let i = 0; i < 13; i++) {
      spawnFx(point.x, point.y, dx * (5 + Math.random() * 22), 2 + Math.random() * 16,
        0.14 + Math.random() * 0.16, 1 + (i % 3), 'armor', 42);
    }
    if (!reducedMotion) shake = Math.max(shake, 2.5);
  }

  function traceWeapon(from, to) {
    let hit = null;
    world.rayCast(from, to, (fixture, point, normal, fraction) => {
      if (fixture.isSensor()) return -1;
      hit = { point: new P.Vec2(point.x, point.y), part: fixture.getBody().getUserData() };
      return fraction;
    });
    return hit;
  }

  function fireWeapon() {
    if (simTime < fireAt) return;
    fireAt = simTime + WEAPONS[weapon].interval;
    weaponKick = 1;
    const origin = pointerWorld();
    if (weapon === 'bat') {
      swingBat(origin);
      return;
    }
    const torso = doll.parts.torso;
    const target = torso.body.getPosition();
    const dx = target.x - origin.x, dy = target.y - origin.y;
    const distance = Math.hypot(dx, dy);
    const ux = distance > 0.001 ? dx / distance : 1;
    const uy = distance > 0.001 ? dy / distance : 0;
    if (weapon === 'rocket') {
      rockets.push({ x: origin.x, y: origin.y, dx: ux, dy: uy, life: 2.4, trail: 0 });
      playSound('whoosh', 0.95, 0.7, panFor(origin.x));
      return;
    }
    const hit = torso.body.getFixtureList().testPoint(origin) || distance < 0.001
      ? { point: target, part: torso }
      : traceWeapon(origin, target) || { point: target, part: torso };
    tracers.push({ x: origin.x, y: origin.y, toX: hit.point.x, toY: hit.point.y, life: 0.095 });
    playElectricZap(panFor(origin.x));
    for (let i = 0; i < 7; i++) {
      spawnFx(hit.point.x, hit.point.y, -ux * (2 + Math.random() * 12) + (Math.random() - 0.5) * 9,
        -uy * (2 + Math.random() * 12) + (Math.random() - 0.5) * 9, 0.15 + Math.random() * 0.13, 2, 'cyber', 14);
    }
    if (hit.part?.doll === doll) weaponHit(hit.part, hit.point, ux, uy, 8, 15);
    else if (hit.part?.def && !hit.part.def.fixed) {
      const body = hit.part.body, force = body.getMass() * 8;
      body.applyLinearImpulse(new P.Vec2(ux * force, uy * force), hit.point, true);
    }
  }

  function explodeRocket(point, rocket) {
    const { x, y } = point;
    const phase = Math.random() * Math.PI * 2;
    const puffs = [];
    for (let i = 0; i < 15; i++) {
      const angle = phase + i * 2.39996;
      const speed = 19 + Math.random() * 52;
      puffs.push({ dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed * 0.72,
        r: 13 + Math.random() * 15, lift: 13 + Math.random() * 25, heat: 0.24 + Math.random() * 0.22 });
    }
    explosions.push({ x, y, life: BLAST_DURATION, phase, puffs });
    spawnRing(x, y, BLAST_RADIUS, 0.48, blastPalette[3], blastPalette[6]);
    spawnRing(x, y, BLAST_RADIUS * 0.71, 0.32, blastPalette[4], blastPalette[5]);
    playBoom(panFor(x));
    if (!reducedMotion) shake = Math.max(shake, 8.5);
    for (let i = 0; i < 88; i++) {
      const angle = phase + i * 2.39996;
      const speed = 11 + Math.random() * 43;
      const smoke = i % 4 === 0;
      spawnFx(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed + 6,
        smoke ? 0.7 + Math.random() * 0.65 : 0.28 + Math.random() * 0.55,
        smoke ? 4 + (i % 7) : 1 + (i % 3), smoke ? 'rocket-smoke' : 'magma', smoke ? -7 : 52);
    }
    const mx = Math.round(x * PPS), my = Math.round((MAP_TOP - y) * PPS);
    for (let i = 0; i < 55; i++) {
      const angle = phase + i * 2.39996;
      const r = Math.sqrt(i / 55) * 32;
      scorch(mx + Math.round(Math.cos(angle) * r), my + Math.round(Math.sin(angle) * r));
    }
    for (const { def, body } of props) {
      if (def.fixed) continue;
      const p = body.getPosition();
      const dx = p.x - x, dy = p.y - y, distance = Math.hypot(dx, dy);
      if (distance >= BLAST_RADIUS) continue;
      const strength = (1 - distance / BLAST_RADIUS) ** 1.25;
      const push = Math.sqrt(body.getMass()) * 118 * strength;
      const side = distance > 0.01 ? dx / distance : rocket.dx;
      body.applyLinearImpulse(new P.Vec2(side * push, Math.max(0.32, dy / Math.max(distance, 0.01)) * push),
        new P.Vec2(p.x, p.y - Math.min(def.h / (4 * PPS), 0.6)), true);
    }
    const torso = doll.parts.torso;
    const center = torso.body.getPosition();
    const distance = Math.hypot(center.x - x, center.y - y);
    if (distance >= BLAST_RADIUS) return;
    const strength = (1 - distance / BLAST_RADIUS) ** 1.25;
    const dx = distance > 1 ? (center.x - x) / distance : rocket.dx;
    weaponHit(torso, center, dx * 0.8, 0.66, 52 * strength, 90 * strength);
  }

  function updateWeapons(dt) {
    if (firePointer !== null && weapon !== 'grab' && weapon !== 'bat') fireWeapon();
    weaponKick = Math.max(0, weaponKick - dt * (weapon === 'bat' ? 4.5 : 9));
    for (const list of [tracers, explosions]) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].life -= dt;
        if (list[i].life <= 0) list.splice(i, 1);
      }
    }
    const target = doll.parts.torso.body.getPosition();
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.life -= dt;
      const step = dt * 88;
      const dx = target.x - r.x, dy = target.y - r.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0.001) {
        r.dx = dx / distance;
        r.dy = dy / distance;
      }
      const from = new P.Vec2(r.x, r.y);
      const travel = Math.min(step, distance);
      const to = new P.Vec2(r.x + r.dx * travel, r.y + r.dy * travel);
      const hit = travel > 0.001 ? traceWeapon(from, to) : null;
      if (hit || distance <= step || r.life <= 0) {
        explodeRocket(hit ? hit.point : to, r);
        rockets.splice(i, 1);
        continue;
      }
      r.x = to.x;
      r.y = to.y;
      r.trail += dt;
      if (r.trail >= 0.024) {
        r.trail = 0;
        spawnFx(r.x - r.dx, r.y - r.dy, -r.dx * 4, 1 - r.dy * 4, 0.43, 5, 'rocket-smoke', -2);
      }
    }
  }

  function drawWeapons() {
    for (const t of tracers) {
      drawPixelLine(screenX(t.x), screenY(t.y), screenX(t.toX), screenY(t.toY),
        t.life > 0.047 ? C.cyberCyanL : C.cyberCyanD, t.life > 0.047 ? 2 : 1);
      drawDisc(screenX(t.x), screenY(t.y), 2, C.paperHi, C.cyberCyan);
    }
    for (const r of rockets) {
      const x = screenX(r.x), y = screenY(r.y);
      const tailX = x - r.dx * 10, tailY = y + r.dy * 10;
      drawPixelLine(x, y, tailX, tailY, blastPalette[0], 5);
      drawPixelLine(x + 1, y + 1, tailX + 1, tailY + 1, C.armorM, 3);
      drawDisc(x + r.dx * 2, y - r.dy * 2, 2, blastPalette[3], blastPalette[0]);
      drawDisc(tailX - r.dx * 3, tailY + r.dy * 3, 2, blastPalette[5], blastPalette[3]);
    }
    for (const e of explosions) {
      const age = BLAST_DURATION - e.life;
      const x = screenX(e.x), y = screenY(e.y);
      const spread = 1 - Math.exp(-age * 7);
      const fade = clamp(e.life / 0.65, 0, 1);
      for (const p of e.puffs) {
        const px = Math.round(x + p.dx * spread + age * p.dy * 0.12);
        const py = Math.round(y + p.dy * spread - p.lift * age);
        const r = Math.round(p.r * (0.48 + spread * 0.68 + age * 0.12));
        const heat = clamp(1 - age / p.heat, 0, 1);
        const dark = heat > 0.15 ? blastPalette[0] : C.smokeD;
        const middle = mix(C.smokeM, blastPalette[2], heat);
        const light = mix(C.smokeL, blastPalette[4], heat);
        drawDisc(px, py, r, middle, dark, fade * 0.86);
        drawDisc(px + r * 0.43, py - r * 0.48, r * 0.62, middle, dark, fade * 0.78);
        drawDisc(px - r * 0.22, py - r * 0.31, r * 0.48, light, middle, fade * 0.72);
      }
      if (age < 0.43) {
        const core = 33 * (1 - Math.exp(-age * 40)) * (1 - age / 0.48) + 5;
        const heat = 1 - age / 0.43;
        const hot = reducedMotion ? blastPalette[4] : blastPalette[6];
        drawDisc(x, y, core, blastPalette[3], blastPalette[1], heat);
        drawDisc(x - 2, y - 4, core * 0.81, blastPalette[4], blastPalette[3], heat);
        drawDisc(x - 4, y - 6, core * 0.58, hot, blastPalette[5], heat);
      }
      if (age < 0.56) {
        const advance = 1 - Math.exp(-age * 3.4);
        for (let i = 0; i < 20; i++) {
          const a = e.phase + i * 2.39996;
          const dx = Math.cos(a), dy = Math.sin(a);
          const radius = advance * (77 + (i * 23 % 83));
          const bx = x + dx * radius, by = y + dy * radius + age * age * 40;
          const length = (10 + (i * 13 % 14)) * (1 - age / 0.56);
          drawPixelLine(bx, by, bx - dx * length, by - dy * length, blastPalette[2], 2);
          drawPixelLine(bx, by, bx - dx * length * 0.54, by - dy * length * 0.54,
            age < 0.22 && !reducedMotion ? blastPalette[5] : blastPalette[3]);
        }
      }
    }
    updateWeaponCursor();
  }

  for (const button of weaponButtons) {
    button.addEventListener('click', () => {
      equipWeapon(button.dataset.weapon);
      unlockAudio();
      playSound('click', 0.55);
    });
  }

  // ---------------------------------------------------------------- input

  function setPointer(e) {
    const r = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) / r.width * W;
    pointer.y = (e.clientY - r.top) / r.height * H;
  }

  function pointerWorld() {
    return new P.Vec2(
      clamp((viewX + pointer.x) / PPS, 0.5, MAP_W - 0.5),
      clamp(MAP_TOP - (viewY + pointer.y) / PPS, MAP_BOTTOM + 0.5, MAP_TOP - 0.5),
    );
  }

  function pickPart(p) {
    for (const id of PICK_ORDER) {
      if (doll.parts[id].body.getFixtureList().testPoint(p)) return doll.parts[id].body;
    }
    let best = null, bestD = 1.5 * 1.5;
    for (const id of PICK_ORDER) {
      const c = doll.parts[id].body.getPosition();
      const d = (c.x - p.x) * (c.x - p.x) + (c.y - p.y) * (c.y - p.y);
      if (d < bestD) { bestD = d; best = doll.parts[id].body; }
    }
    return best;
  }

  function isDraggingHead() {
    if (!grab || !doll) return false;
    const headBody = doll.parts.head.body;
    if (grab.getBodyB() === headBody) return true;
    if (grab.getBodyB().getUserData()?.doll !== doll) return false;
    const p = pointerWorld();
    const hp = headBody.getPosition();
    return Math.hypot(p.x - hp.x, p.y - hp.y) < 1.65;
  }

  function releaseGrab() {
    if (grab) world.destroyJoint(grab);
    grab = null;
    grabPointer = null;
    canvas.classList.remove('grabbing');
    if (doll && doll.mode !== 'dead') hint.textContent = HINT_IDLE;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (grab || firePointer !== null || e.button !== 0) return;
    // This handler runs before the window-level unlock listener, so start audio here for the first grab.
    unlockAudio();
    setPointer(e);
    if (propTool !== null) {
      e.preventDefault();
      window.focus();
      cursorOnCanvas = true;
      usePropTool(pointerWorld());
      return;
    }
    if (weapon !== 'grab') {
      e.preventDefault();
      window.focus();
      cursorOnCanvas = true;
      if (weapon !== 'bat') {
        firePointer = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
      }
      fireWeapon();
      updateWeaponCursor();
      return;
    }
    const p = pointerWorld();
    const prop = findProp(p, true);
    const body = prop ? prop.body : pickPart(p);
    if (!body) return;
    e.preventDefault();
    if (!prop && doll.mode !== 'dead') setMode('limp');
    body.setAwake(true);
    grab = world.createJoint(new P.MouseJoint({
      maxForce: prop ? 1150 * body.getMass() : 800 * doll.mass,
      frequencyHz: 7,
      dampingRatio: 0.85,
    }, grabAnchor, body, p));
    grabPointer = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('grabbing');
    window.focus();
    if (prop) {
      playSound('cloth', 0.62, 0.9, panFor(p.x));
      return;
    }
    grabClock = 0;
    grabWarned = false;
    if (doll.joints.neck && isDraggingHead()) hint.textContent = 'Press E to rip head off';
    playSound('cloth', 0.8, 1, panFor(p.x));
    if (doll.variant === 'ninja') spawnSmokeBomb(p.x, p.y, 14);
    say(noobLine('grab'), 1, 'worried');
  });

  canvas.addEventListener('pointerenter', (e) => {
    if (firePointer !== null && e.pointerId !== firePointer) return;
    cursorOnCanvas = true;
    setPointer(e);
    updateWeaponCursor();
  });
  canvas.addEventListener('pointerleave', () => {
    cursorOnCanvas = false;
    updateWeaponCursor();
  });
  canvas.addEventListener('pointermove', (e) => {
    if ((weapon !== 'grab' || propTool !== null) && (firePointer === null || e.pointerId === firePointer)) {
      setPointer(e);
      cursorOnCanvas = document.elementFromPoint(e.clientX, e.clientY) === canvas;
      updateWeaponCursor();
    }
    if (grab && e.pointerId === grabPointer) {
      setPointer(e);
      if (doll && doll.joints.neck && doll.mode !== 'dead') {
        hint.textContent = isDraggingHead() ? 'Press E to rip head off' : HINT_IDLE;
      }
    }
  });

  const endGrab = (e) => {
    if (e.pointerId === firePointer) {
      stopFiring();
      return;
    }
    if (e.pointerId !== grabPointer) return;
    if (grab.getBodyB().getUserData()?.doll !== doll) {
      releaseGrab();
      return;
    }
    const v = doll.parts.torso.body.getLinearVelocity();
    const speed = Math.hypot(v.x, v.y);
    if (doll && doll.variant === 'ghost') {
      doll.hoverY = clamp(doll.parts.torso.body.getPosition().y, 4.5, MAP_TOP - 4);
    }
    releaseGrab();
    if (speed > 24) {
      const hard = speed > 48;
      playSound(hard ? 'whoosh' : 'swish', clamp(speed / 70, 0.45, 1));
      if (hard) {
        if (doll.variant === 'ninja') {
          const tp = doll.parts.torso.body.getPosition();
          spawnSmokeBomb(tp.x, tp.y, 16);
          spawnAfterimage(C.ninjaRed, 0.65);
        } else if (doll.variant === 'ghost') {
          const tp = doll.parts.torso.body.getPosition();
          spawnRing(tp.x, tp.y, 4.5, 0.3, C.ghostD, C.ghostHi);
          playGhostWail(panFor(tp.x));
        }
        say(noobLine('toss'), 1.5, 'dizzy');
      }
    }
  };
  canvas.addEventListener('pointerup', endGrab);
  canvas.addEventListener('pointercancel', endGrab);
  canvas.addEventListener('lostpointercapture', endGrab);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => {
    stopFiring();
    cursorOnCanvas = false;
    updateWeaponCursor();
  });

  function reset(announce = true) {
    unlockAudio();
    stopFiring();
    rockets.length = 0;
    tracers.length = 0;
    explosions.length = 0;
    fxRings.length = 0;
    fireAt = 0;
    weaponKick = 0;
    clearStains();
    bloodCount = 0;
    chipCount = 0;
    fxParticles.length = 0;
    pendingImpact = null;
    lastImpactAt = 0;
    lastImpactForce = 0;
    TRAMP.flex = 0;
    TRAMP.bounceAt = {};
    spawnDoll();
    hint.textContent = WEAPONS[weapon].hint;
    setPropTool(propTool);
    playSound('cloth', 0.6, 1.1);
    if (announce) say(noobLine('reset'), 0.8, 'happy');
  }

  document.getElementById('reset').addEventListener('click', () => reset());

  let slowMotion = false;
  const slowButton = document.getElementById('slow-motion');
  slowButton.addEventListener('click', () => {
    slowMotion = !slowMotion;
    slowButton.setAttribute('aria-pressed', String(slowMotion));
    playSound('click', 0.55);
  });

  const soundLabel = soundBtn.querySelector('[data-ui-label]');

  function refreshSoundButton() {
    if (soundLabel) soundLabel.textContent = muted ? 'SFX OFF' : 'SFX ON';
    soundBtn.setAttribute('aria-pressed', String(!muted));
  }

  soundBtn.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('ragdoll-muted', muted ? '1' : '0'); } catch (e) { /* private mode */ }
    unlockAudio();
    if (master) master.gain.value = muted ? 0 : MASTER_VOLUME;
    refreshSoundButton();
    if (!muted) playSound('click', 0.7);
  });

  const noobButtons = [...sidebar.querySelectorAll('[data-noob]')];
  const noobInfo = document.getElementById('noob-tooltip');
  let infoFor = null;

  function hideNoobInfo() {
    noobInfo.hidden = true;
    if (infoFor) infoFor.removeAttribute('aria-describedby');
    infoFor = null;
  }

  function showNoobInfo(button) {
    if (stage.classList.contains('is-sidebar-collapsed') || document.getElementById('panel-noobs').hidden) return;
    const variant = noobProfile(button.dataset.noob);
    if (!variant) return;
    if (infoFor && infoFor !== button) infoFor.removeAttribute('aria-describedby');
    infoFor = button;
    button.setAttribute('aria-describedby', 'noob-tooltip');
    noobInfo.querySelector('[data-info-name]').textContent = variant.name;
    noobInfo.querySelector('[data-info-health]').textContent = `${variant.maxHp} HP`;
    noobInfo.querySelector('[data-info-defense]').textContent = variant.defense;
    const abilityEl = noobInfo.querySelector('[data-info-ability]');
    if (abilityEl) abilityEl.textContent = variant.ability;
    noobInfo.querySelector('[data-info-description]').textContent = variant.description;
    noobInfo.hidden = false;

    if (matchMedia('(max-width: 520px)').matches) {
      noobInfo.style.left = '';
      noobInfo.style.top = '';
      noobInfo.style.width = '';
      return;
    }
    const stageRect = stage.getBoundingClientRect();
    const sidebarRect = sidebar.getBoundingClientRect();
    const left = sidebarRect.right - stageRect.left + 14;
    noobInfo.style.width = `${Math.min(248, Math.max(150, stageRect.width - left - 12))}px`;
    noobInfo.style.left = `${left}px`;
    const height = noobInfo.getBoundingClientRect().height;
    const top = clamp(button.getBoundingClientRect().top - stageRect.top - 8, 8,
      Math.max(8, stageRect.height - height - 8));
    noobInfo.style.top = `${top}px`;
  }

  function activateNoob(key) {
    if (!noobProfile(key)) return;
    selectedNoob = key;
    for (const item of noobButtons) item.setAttribute('aria-pressed', String(item.dataset.noob === key));
    reset(false);
    say(noobLine('spawn'), 1.2, 'happy');
    playSound('click', 0.55);
  }

  function selectNoob(button) {
    activateNoob(button.dataset.noob);
    showNoobInfo(button);
  }

  for (const button of noobButtons) {
    button.addEventListener('click', () => selectNoob(button));
    button.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showNoobInfo(button); });
    button.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hideNoobInfo(); });
    button.addEventListener('focus', () => showNoobInfo(button));
    button.addEventListener('blur', () => hideNoobInfo());
  }
  const sidebarWell = sidebar.querySelector('.ui-sidebar__well');
  if (sidebarWell) {
    sidebarWell.addEventListener('scroll', () => { if (infoFor) showNoobInfo(infoFor); }, { passive: true });
  }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('[data-noob]')) hideNoobInfo();
  });
  window.addEventListener('resize', () => { if (infoFor) showNoobInfo(infoFor); });
  window.addEventListener('keydown', (e) => {
    if (editorIsOpen()) return;
    if (e.key === 'Escape') {
      hideNoobInfo();
      if (weapon !== 'grab' || propTool !== null) equipWeapon('grab');
      disarmClearProps();
    }
    if (e.code === 'KeyE' && !e.repeat && isDraggingHead() && doll.joints.neck) {
      e.preventDefault();
      ripHeadSpine();
    }
  });

  const categoryTabs = [...sidebar.querySelectorAll('[role="tab"]')];

  function selectSidebarTab(selected, focus = false) {
    hideNoobInfo();
    for (const tab of categoryTabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
    if (focus) selected.focus();
    unlockAudio();
    playSound('click', 0.55);
  }

  categoryTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectSidebarTab(tab));
    tab.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? categoryTabs.length - 1
        : (index + (e.key === 'ArrowRight' ? 1 : -1) + categoryTabs.length) % categoryTabs.length;
      selectSidebarTab(categoryTabs[next], true);
    });
  });

  if (sidebar && sidebarToggle) {
    sidebarToggle.addEventListener('click', () => {
      hideNoobInfo();
      const collapsed = stage.classList.toggle('is-sidebar-collapsed');
      const panel = sidebar.querySelector('.ui-sidebar__panel');
      panel.inert = collapsed;
      panel.setAttribute('aria-hidden', String(collapsed));
      sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
      sidebarToggle.setAttribute('aria-label', collapsed ? 'Expand left menu' : 'Collapse left menu');
      unlockAudio();
      playSound('click', 0.55);
    });
  }

  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, unlockAudio, { passive: true });
  }

  // ---------------------------------------------------------------- character editors

  function paintWorkshopPreview(surface, config) {
    const ctx = surface.getContext('2d');
    const { width, height } = surface;
    const image = ctx.createImageData(width, height);
    const pixels = new Uint32Array(image.data.buffer);
    const scale = Math.min((width - 6) / 4, (height - 6) / 5.2);
    const centerX = width / 2, centerY = height / 2 - scale * 0.4;
    for (const item of DRAW) {
      if (item.cap) continue;
      const id = item.part, def = PART_DEFS[id];
      const tex = outfitTexture('custom', id, config);
      const left = Math.round(centerX + (def.x - def.hw) * scale);
      const top = Math.round(centerY - (def.y + def.hh) * scale);
      const right = Math.round(centerX + (def.x + def.hw) * scale);
      const bottom = Math.round(centerY - (def.y - def.hh) * scale);
      for (let y = top; y < bottom; y++) {
        const row = Math.floor((y - top) * def.h / (bottom - top)) * def.w;
        for (let x = left; x < right; x++) {
          const color = tex[row + Math.floor((x - left) * def.w / (right - left))];
          if (color) pixels[y * width + x] = color;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function studioCharacter() {
    const key = selectedNoob;
    const config = key === 'custom' ? customNoob : null;
    const textures = Object.fromEntries(Object.keys(PART_DEFS).map((id) => [id, outfitTexture(key, id, config)]));
    return { key, name: noobProfile(key).name, textures };
  }

  const poseDialog = document.getElementById('pose-studio');
  const workshopDialog = document.getElementById('noob-workshop');
  const customCard = document.getElementById('custom-noob');
  const editorIsOpen = () => poseDialog.open || workshopDialog.open;

  function updateCustomCard(config) {
    customNoob = config;
    if (!config) return;
    customCard.querySelector('[data-custom-name]').textContent = config.name;
    customCard.querySelector('[data-custom-hp]').textContent = `${config.maxHp} HP · Workshop`;
    paintWorkshopPreview(customCard.querySelector('canvas'), config);
    customCard.hidden = false;
  }

  function previewCustomVoice(config) {
    if (config.voice === 'quiet') return false;
    unlockAudio();
    return playSound('gruntLight', 0.95, config.pitch * CUSTOM_VOICE_RATES[config.voice]);
  }

  function openEditor(editor) {
    if (editorIsOpen()) return;
    stopFiring();
    if (grab) releaseGrab();
    hideNoobInfo();
    cursorOnCanvas = false;
    updateWeaponCursor();
    unlockAudio();
    playSound('click', 0.55);
    editor.open();
  }

  const studio = window.createPoseStudio({ dialog: poseDialog, parts: PART_DEFS, joints: JOINT_DEFS, draw: DRAW, activeCharacter: studioCharacter });
  const workshop = window.createNoobWorkshop({
    dialog: workshopDialog,
    presets: Object.entries(NOOB_TYPES).map(([key, variant]) => ({ key, name: variant.name, maxHp: variant.maxHp })),
    renderPreview: paintWorkshopPreview,
    deploy(config) {
      updateCustomCard(config);
      selectSidebarTab(document.getElementById('tab-noobs'));
      activateNoob('custom');
    },
    previewVoice: previewCustomVoice,
  });
  updateCustomCard(workshop.getSaved());
  document.getElementById('open-pose-studio').addEventListener('click', () => openEditor(studio));
  document.getElementById('open-noob-workshop').addEventListener('click', () => openEditor(workshop));

  // ---------------------------------------------------------------- loop

  buildMap();
  buildPropCatalog();
  spawnDoll();
  refreshSoundButton();
  loadSounds();
  new ResizeObserver(resize).observe(stage);
  resize();

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const elapsed = Math.min(0.05, (now - last) / 1000);
    const dt = elapsed * (slowMotion ? 0.3 : 1);
    last = now;
    if (editorIsOpen()) {
      acc = 0;
      requestAnimationFrame(frame);
      return;
    }
    if (clearPropsUntil > 0 && now > clearPropsUntil) disarmClearProps();
    acc += dt;
    while (acc >= STEP) {
      if (grab) grab.setTarget(pointerWorld());
      control(STEP);
      world.step(STEP, 10, 4);
      simTime += STEP;
      applyPropBounces();
      handleImpacts();
      acc -= STEP;
    }
    updateWeapons(dt);
    updateAbilities(dt);
    bleed(dt);
    stepBlood(dt);
    stepChips(dt);
    stepFx(dt);
    updateSpeech(dt);
    flushImpact();
    TRAMP.flex *= Math.exp(-dt * 14); // Spring back smoothly after bounce
    shake *= Math.exp(-dt * 9);
    updateCamera(dt, false);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
