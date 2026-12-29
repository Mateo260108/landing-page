export const config = {
  transitions: {
    viewOut: 420,             // ms for the leaving section to fade/blur out
    reveal: 800,              // ms for each element of the entering section
    revealStagger: 90,        // ms between consecutive elements
    revealDistance: 18,       // px elements rise while appearing
    langFade: 260,            // ms text fades out (and 1.4x back in) when the language changes
    themeReveal: 750          // ms of the circular theme switch from the toggle button
  },

  performance: {
    minFps: [42, 26],         // below this, level 0 drops to 1 and level 1 drops to 2
    window: 1500,             // ms of movement measured before each verdict
    maxGap: 400,              // ms between frames treated as a paused window and ignored
    strikes: 2,               // slow verdicts in a row needed to step down
    settle: 700,              // ms ignored after a page change or a step down
    entry: 4500,              // ms measured after entering a section
    useTail: 1200,            // ms measured after the last scroll, drag or pointer move
    remember: 86400000,       // ms a reduced level is kept for later visits (24 h)
    weakMemory: 2,            // GB of memory or fewer: start at level 1
    weakCores: 2,             // CPU cores or fewer: start at level 1
    dotGrid: [                // contact background overrides per level
      { maxRatio: 2 },
      { maxRatio: 1.5, gap: 26 },
      { maxRatio: 1, gap: 32, tension: 0 }
    ]
  },

  navDrum: {
    step: 60,                 // deg between sections
    radius: 74,               // px radius of the drum
    dragFactor: 0.6,          // deg per px dragged
    edgeResistance: 0.3,      // drag factor past the first or last section (rubber band)
    flick: 130,               // ms of release speed projected to choose the section
    snapStiffness: 0.16,      // spring pull towards the chosen section
    clickThreshold: 6,        // px of movement before a press counts as a drag
    returnDelay: 6000         // ms before it turns back to the section being viewed
  },

  githubUser: 'Mateo260108',
  defaultLang: 'en',

  intro: {
    strokeSpeed: 1.35,        // px of path per ms; higher = faster signature
    stepGap: 90,              // ms pause between signature steps
    scribbleStagger: 160,     // ms the H scribble starts after the M scribble
    holdAfterSignature: 350,  // ms before the dot enters
    dotSize: 16,              // px, starting dot diameter
    dotGrowth: [1, 1.45, 2.1],// dot scale after each impact (zoom feel)
    sceneZoom: [1, 1.08, 1.16],
    hopDuration: [620, 720, 820], // ms per parabolic hop (entry, hop 2, final hop)
    hopHeight: [0.22, 0.26, 0.3], // apex height as a fraction of viewport height
    squash: 0.55,             // 0..1 vertical squash at impact
    squashDuration: 320,      // ms elastic recovery
    inversionDuration: 700,   // ms for each colour inversion to reach the corners
    finalSwell: 2.4,          // dot scale during the last black frame
    finalHold: 260,           // ms the black frame holds before the star opens
    starDuration: 900,        // ms for the final circle to clear the screen
    whiteHold: 380,           // ms of clean white before the home appears
    fadeOut: 500
  },

  experience: {
    ringSlots: 12,            // ring positions used for the curvature (finite drum: only the real fields are placed)
    edgeResistance: 0.35,     // drag/wheel factor past the top or bottom stop (rubber band)
    edgeDamping: 0.6,         // velocity kept per frame once past an end stop
    radiusFactor: 1,          // ring spacing: 1 = strips touching, >1 = gaps between strips
    wordMax: 0.66,            // largest size of a word, as a fraction of its strip's height
    wordWrapBelow: 0.4,       // a word that would be smaller than this (same fraction) goes on two lines
    clickThreshold: 6,        // px of movement before a press counts as a drag
    friction: 0.92,           // velocity multiplier per frame after release (0..1)
    snapStiffness: 0.14,      // spring pull towards the nearest row
    dragFactor: 0.22,         // deg of rotation per px dragged
    maxVelocity: 5,           // deg per frame cap on release (limits how far a flick spins)
    wheelFactor: 0.08,        // deg per wheel delta unit
    debounce: 300,            // ms the drum must stay still before the panel updates
    typeSpeed: 30,            // ms per character of the command
    commandHold: 2000,        // ms the typed command stays visible (1-2 s)
    commandExit: 700          // ms for the command to slide down and fade
  },

  projects: {
    minSlots: 9,              // cards around the ring; projects repeat to reach it
    radiusFactor: 1.06,       // ring spacing: 1 = cards touching, >1 = gaps between cards
    autoSpeed: 0.006,         // deg per ms of idle auto-rotation (0.008 = 8 deg/s)
    friction: 0.94,
    dragFactor: 0.25,         // deg per px dragged
    clickThreshold: 6,        // px of movement before a press counts as a drag
    resumeDelay: 1600,        // ms after release before auto-rotation resumes
    brakeDuration: 950,       // ms to brake and centre the chosen card
    hideDuration: 560,        // ms for the other cards to shrink away
    nameWidth: 0.9,           // width of the project's name behind the wheel, as a fraction of the window
    nameHeight: 0.25,         // its largest size, as a fraction of the window's height
    nameSlide: 0.6            // how far a name slides as its card leaves; higher = farther
  },

  reader: {                   // reading sheet of Projects and Columns
    moveDuration: 760,        // ms for the card to travel to screen centre
    expandDuration: 820,      // ms for the vertical expansion into a reading column
    readingWidth: 640         // px max width of the reading column
  },

  columns: {
    ropeHeight: 0.31,         // height of the rope, as a fraction of the window
    nodes: 61,                // points of the rope; more = finer waves, more work
    tension: 14400,           // speed of the waves along the rope
    ground: 64,               // how strongly the rope returns to its place; lower = wider dips
    damping: 3.2,             // how soon the rope stops shaking
    paperWeight: 7,           // px each paper pulls the rope down
    pull: 24,                 // px the rope can be pulled up or down at most
    swing: 0.011,             // deg a paper tilts per px/s of sideways speed
    maxSwing: 9,              // deg of tilt at most
    friction: 2.6,            // how soon a flick stops
    edgeStiffness: 170,       // spring that brings the rope back past its ends
    edgeDamping: 8,           // lower = more bounces after letting go
    edgeResistance: 0.35,     // drag factor past the ends (rubber band)
    clickThreshold: 6,        // px of movement before a press counts as a drag
    pinDuration: 220,         // ms for a clothespin to open
    fall: 46,                 // px a paper drops when its clothespin lets go
    hideDuration: 480,        // ms for the rope to fade out while reading
    turnDuration: 1050        // ms for the sheet to turn over when its language changes
  },

  home: {
    typeSpeed: 130,           // ms per character of the welcome (the caret keeps blinking after)
    typeDelay: 350            // ms after the section appears before the welcome starts typing
  },

  about: {
    tunnelStep: 210,          // vh of scroll per tunnel image; higher = slower
    tunnelDepth: 1400,        // px of z travel per image
    tunnelPerspective: 900,   // px of camera distance; lower = images grow faster as they approach
    introFade: 0.5,           // tunnel progress over which the "About me" title fades out (hint fades in half)
    tunnelDelay: 0.08,        // how long after the title starts fading the first image begins to appear
    typeSpeed: 13,            // ms per character (fast-ish typewriter)
    paragraphDelay: 260,      // ms before typing starts after switching tab
    unfoldDuration: 1050,     // ms paper uncrumple
    titleTypeSpeed: 130,      // ms per character of the "About me" title
    titleTypeDelay: 350,      // ms after the section appears before the title starts typing
    windowOpen: 750,          // ms for the Interests window to unfold from the tab bar
    windowTypeDelay: 420,     // ms after opening the window before its text starts typing
    approachThreshold: 0.35,  // fraction of the strengths/philosophy block visible before it starts typing
    approachDelay: 350,       // ms before its first paragraph starts typing
    approachPause: 300,       // ms between its two paragraphs
    linkDelay: 500,           // ms after an interest's text finishes typing before its link line appears
    portraitUnfoldScale: 1.5, // multiplies unfoldDuration for the portrait
    phase2Threshold: 0.15,    // fraction of phase 2 visible that triggers its entrance
    cordSlack: 0.16,          // how much the cord hangs between two pins, as a fraction of the distance
    cordPortrait: 0.72,       // window height (0 top, 1 bottom) of the portrait's pin when the cord reaches it
    cordEnd: 0.66,            // window height of the last pin, beside "Interests", when the cord reaches it
    cordSideways: 0.3         // scroll the cord spends moving sideways, compared with moving down
  },

  contact: {
    dotGrid: {
      dotSize: 4, gap: 20, proximity: 140, strength: 0.5, bounce: 0.3, tension: 0.4,
      returnDuration: 1.4, shockRadius: 320, shockStrength: 5, swell: 0.4, stretch: 0.2,
      glow: 0.25, fade: 0.5
    },
    revealRadius: 110,        // px radius of the colour reveal around the cursor
    mail: {
      open: 700,              // ms the mail window grows out of the email tile
      close: 520,             // ms it shrinks back into the tile
      typeSpeed: 32,          // ms per character of the prompt and [OK] lines
      fieldStagger: 110       // ms between composer rows appearing
    }
  }
};
