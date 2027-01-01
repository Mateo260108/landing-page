export const config = {
  transitions: {
    viewOut: 420,             // ms for the leaving section to fade/blur out
    reveal: 800,              // ms for each element of the entering section
    revealStagger: 90,        // ms between consecutive elements
    revealDistance: 18,       // px elements rise while appearing
    langFade: 260,            // ms text fades out (and 1.4x back in) when the language changes
    home: 1150                // ms of the circle that opens or closes the home page while the signature flies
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
    galleryRatio: [2, 1.5, 1],// most device pixels per CSS pixel of the photo wall, per level
    dotGrid: [                // contact background overrides per level
      { maxRatio: 2 },
      { maxRatio: 1.5, gap: 26 },
      { maxRatio: 1, gap: 32, tension: 0 }
    ]
  },

  githubUser: 'Mateo260108',
  defaultLang: 'en',

  intro: {
    strokeSpeed: 1.35,        // px of path per ms; higher = faster signature
    stepGap: 90,              // ms pause between signature steps
    scribbleStagger: 160,     // ms the H scribble starts after the M scribble
    holdAfterSignature: 350,  // ms before the dot enters
    dotSize: 16,              // px, starting dot diameter
    dotGrowth: [1, 1.9],      // dot scale at the bounce and on landing in the centre
    hopDuration: [620, 820],  // ms per parabolic hop (entry, final hop)
    hopHeight: [0.13, 0.3],   // apex height as a fraction of viewport height
    squash: 0.55,             // 0..1 vertical squash at impact
    squashDuration: 320,      // ms elastic recovery
    openDuration: 1250,       // ms for the circle to reach the corners and leave the photos in view
    skipDuration: 620         // same, when the intro is skipped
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
    gallery: {
      cell: 0.18,             // width of a cell, as a fraction of the window (root of width x height); lower = more photos
      minCell: 118,           // px it never goes below
      fill: 0.86,             // part of its cell a photo takes up
      lens: 1.12,             // fisheye: 0 = flat wall; 1.3 = very curved (never above 1.5)
      line: 1,                // px of the lines between photos
      brightness: 0.82,       // light of the photos
      edge: 0.75,             // how much they darken towards the corners
      speed: 0.11,            // cells per second of the slow turn
      settle: 1.5,            // how soon a push or a change of direction returns to the slow turn; lower = longer
      maxSpeed: 14,           // cells per second a push can reach
      enterSpeed: 3.2,        // cells per second on arriving at the page
      enterZoom: 1.55,        // how close the photos start on arriving
      enterDuration: 2200,    // ms to step back from there
      fade: 600,              // ms for each photo to appear once loaded
      texture: [512, 256]     // px kept of each photo: computer, phone (powers of two)
    }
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
