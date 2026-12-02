// BLACK HEART — p5.js + Tone.js + ml5.js HandPose
// Open hand -> make a fist to trigger one heartbeat.
// Fast repeated fists summon the monster. Type HELP to banish it.

let heartSynth, helpSynth, monsterSynth, filter, delay, waveform;
let audioReady = false;
let fear = 0;
let monsterActive = false;
let helpProgress = 0;
let lastFistAt = -10000;
let heartbeatAt = -10000;
let monsterOpacity = 0;
let soundEnergy = 0;
let gameStarted = false;
let firstAudioError = false;

// ml5.js HandPose — webcam + fist recognition
let handPoseModel;
let handVideo;
let cameraStarting = false;
let cameraRunning = false;
let fistCandidate = false;
let fistCandidateSince = 0;
let fistStable = false;
window.uiMessage = 'CLICK ANYWHERE TO START AUDIO';

function setup() {
  createCanvas(windowWidth, windowHeight);
  textFont('Arial');
}

window.startSound = async function () {
  try {
    await Tone.start();
    if (audioReady) return;

    delay = new Tone.FeedbackDelay({ delayTime: 0.34, feedback: 0.42, wet: 0.4 });
    filter = new Tone.Filter({ type: 'lowpass', frequency: 850, Q: 1.5 }).toDestination();
    delay.connect(filter);
    waveform = new Tone.Waveform(512);
    filter.connect(waveform);

    // Short, low heartbeat: oscillator + ADSR envelope
    heartSynth = new Tone.PolySynth().connect(delay);
    heartSynth.volume.value = -9;
    heartSynth.set({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.005, decay: 0.17, sustain: 0, release: 0.10 }
    });

    // Low dissonant monster drone
    monsterSynth = new Tone.PolySynth().connect(delay);
    monsterSynth.volume.value = -25;
    monsterSynth.set({
      oscillator: { type: 'fatsawtooth', count: 3, spread: 28 },
      envelope: { attack: 1.2, decay: 0.4, sustain: 0.7, release: 1.5 }
    });

    // Letters in HELP produce a little musical phrase
    helpSynth = new Tone.PolySynth().connect(delay);
    helpSynth.volume.value = -14;
    helpSynth.set({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.02, decay: 0.17, sustain: 0.15, release: 0.5 }
    });

    audioReady = true;
  } catch (error) {
    console.error('Audio could not start:', error);
    if (!firstAudioError) {
      firstAudioError = true;
      window.uiMessage = 'AUDIO UNAVAILABLE — CHECK CONSOLE';
    }
  }
};

window.registerFist = function () {
  const now = millis();
  if (!audioReady) return;
  if (monsterActive) return;  // Once summoned, HELP is the only escape.
  if (now - lastFistAt < 250) return; // Prevent double detections.

  let interval = now - lastFistAt;
  lastFistAt = now;
  heartbeatAt = now;
  gameStarted = true;

  // Faster repeated fists raise fear faster.
  if (interval < 650) fear += 25;
  else if (interval < 1200) fear += 18;
  else fear += 11;
  fear = constrain(fear, 0, 100);

  // Two hits make the heart sound more organic.
  let t = Tone.now();
  heartSynth.triggerAttackRelease('C2', 0.12, t, 0.95);
  heartSynth.triggerAttackRelease('G1', 0.10, t + 0.13, 0.65);

  if (fear >= 100) summonMonster();
};

function summonMonster() {
  monsterActive = true;
  fear = 100;
  helpProgress = 0;
  monsterSynth.triggerAttack(['C2', 'Db2']);
  filter.frequency.rampTo(2200, 0.8);
  window.uiMessage = 'TYPE H E L P';
}

function banishMonster() {
  monsterActive = false;
  helpProgress = 0;
  fear = 0;
  lastFistAt = millis();
  if (audioReady) {
    monsterSynth.triggerRelease(['C2', 'Db2']);
    filter.frequency.rampTo(850, 1);
  }
  window.uiMessage = 'SIGNAL RESTORED — MAKE A FIST AGAIN';
}

function draw() {
  background(4);
  if (!monsterActive) fear = max(0, fear - deltaTime * 0.0015);
  monsterOpacity = lerp(monsterOpacity, monsterActive ? 1 : fear / 150, 0.045);

  if (audioReady) {
    const values = waveform.getValue();
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += abs(values[i]);
    soundEnergy = lerp(soundEnergy, sum / values.length, 0.2);
  }

  drawAtmosphere();
  drawMonster();
  drawHeart();
  drawHUD();
}

// Quiet VHS scanlines and a single horizontal reference line.
function drawAtmosphere() {
  noStroke();
  for (let y = 0; y < height; y += 5) {
    fill(140, 140, 140, 8);
    rect(0, y, width, 1);
  }
  for (let i = 0; i < 30; i++) {
    fill(150, random(5, 24));
    rect(random(width), random(height), random(1, 2), 1);
  }
  stroke(135, 135, 135, 165);
  strokeWeight(1);
  const lineY = height * 0.505;
  line(0, lineY, width, lineY);
}

function drawMonster() {
  if (monsterOpacity < 0.01) return;
  push();
  const sizeFactor = min(width / 900, height / 650, 1.1);
  translate(width / 2, height * 0.46);
  scale(max(0.65, sizeFactor));
  const a = monsterOpacity * 200;
  const jitter = monsterActive ? 2 : 0.5;
  translate(random(-jitter, jitter), random(-jitter, jitter));
  drawingContext.save();
  drawingContext.filter = 'blur(20px)';
  noStroke();
  fill(68, 68, 68, a * 0.55);
  ellipse(0, -135, 148, 195);
  ellipse(0, 55, 205, 330);
  ellipse(-100, 65, 61, 260);
  ellipse(100, 65, 61, 260);
  drawingContext.restore();
  if (monsterOpacity > 0.43) {
    const eyeAlpha = map(monsterOpacity, 0.43, 1, 0, 210, true);
    noStroke();
    fill(200, 200, 200, eyeAlpha);
    ellipse(-27, -145, 7, 4);
    ellipse(27, -145, 7, 4);
  }
  pop();
}

// A black heart: barely visible until your hand makes it beat.
function drawHeart() {
  push();
  translate(width / 2, height * 0.51);
  const age = millis() - heartbeatAt;
  const pulse = age >= 0 ? 0.25 * exp(-age / 300) * abs(sin(age * 0.027)) : 0;
  const size = min(width * 0.15, height * 0.23, 135);
  scale(size / 140 * (1 + pulse + soundEnergy * 0.5));

  drawingContext.save();
  drawingContext.shadowBlur = 9 + fear * 0.23 + pulse * 65;
  drawingContext.shadowColor = `rgba(170,170,170,${0.12 + fear / 850})`;
  stroke(57 + fear * 0.46, 57 + fear * 0.46, 57 + fear * 0.46, 160);
  strokeWeight(1.6);
  fill(1, 1, 1);
  beginShape();
  vertex(0, -34);
  bezierVertex(-34, -90, -89, -51, -70, 5);
  bezierVertex(-59, 43, -12, 73, 0, 94);
  bezierVertex(18, 70, 61, 39, 71, 5);
  bezierVertex(88, -52, 29, -90, 0, -34);
  endShape(CLOSE);
  drawingContext.restore();
  pop();
}

function drawHUD() {
  push();
  textAlign(CENTER, CENTER);
  textFont('Courier New');
  noStroke();

  // Screenshot-inspired quiet title and subtitle.
  fill(170);
  textSize(15);
  text('S I G N A L   L O S T', width / 2, 46);
  fill(108);
  textSize(10);
  text(audioReady ? 'Audio connected' : 'Click anywhere to start audio', width / 2, 85);

  // The heart stays in the center; all other elements are subtle.
  const bottom = height * 0.85;
  fill(monsterActive ? 185 : 104);
  textSize(10);
  if (monsterActive) {
    text('TYPE  H E L P', width / 2, bottom);
    fill(220);
    textSize(16);
    const typed = 'HELP'.slice(0, helpProgress);
    text(typed + '_'.repeat(4 - helpProgress), width / 2, bottom + 34);
  } else {
    text(fear > 0 ? 'HEART RATE  ' + floor(fear) + '%' : 'WAITING FOR SIGNAL', width / 2, bottom);
    fill(83);
    textSize(9);
    text(gameStarted ? 'OPEN HAND  /  CLOSE FIST' : 'MAKE A FIST TO BEGIN', width / 2, bottom + 40);
  }
  fill(75);
  textSize(9);
  text('Hand gestures  ·  Type HELP when it appears', width / 2, bottom + 65);
  if (window.uiMessage && window.uiMessage !== 'CLICK ANYWHERE TO START AUDIO') {
    fill(110);
    textSize(9);
    text(window.uiMessage, width / 2, min(height - 57, bottom + 88));
  }
  pop();
}

// Browsers require an actual user gesture to unlock sound.
function mousePressed() {
  if (!audioReady) window.startSound();
}

function keyPressed() {
  if (key === ' ' || keyCode === 32) {
    window.startSound().then(() => window.registerFist());
    return false;
  }

  if (!monsterActive) return;
  const letter = key.toLowerCase();
  const word = 'help';

  if (letter === word[helpProgress]) {
    if (audioReady) {
      const notes = ['C4', 'D4', 'E4', 'G4'];
      helpSynth.triggerAttackRelease(notes[helpProgress], '8n');
    }
    helpProgress++;
    if (helpProgress === 4) banishMonster();
  } else if (letter.length === 1 && /[a-z]/.test(letter)) {
    helpProgress = letter === 'h' ? 1 : 0;
    if (helpProgress === 1 && audioReady) helpSynth.triggerAttackRelease('C4', '8n');
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}


// ml5.js v1.x — the same handPose API used in class.
window.startCamera = async function () {
  if (cameraStarting || cameraRunning) return;
  cameraStarting = true;
  const button = document.getElementById('startButton');
  button.textContent = 'CONNECTING...';

  try {
    await window.startSound();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera requires localhost or HTTPS.');
    }

    // Create the camera inside p5. ml5's detectStart expects a p5 media element.
    handVideo = createCapture(VIDEO);
    handVideo.size(640, 480);
    handVideo.hide();

    handPoseModel = await ml5.handPose();
    handPoseModel.detectStart(handVideo, gotHands);

    cameraRunning = true;
    button.textContent = 'CAMERA CONNECTED';
    window.uiMessage = 'OPEN HAND, THEN CLOSE FIST';
  } catch (error) {
    console.error('ml5 camera/handPose error:', error);
    button.textContent = 'RETRY CAMERA';
    window.uiMessage = 'CAMERA UNAVAILABLE — USE SPACE';
    if (handVideo && handVideo.elt && handVideo.elt.srcObject) {
      handVideo.elt.srcObject.getTracks().forEach(track => track.stop());
    }
    if (handVideo) handVideo.remove();
    handVideo = null;
  } finally {
    cameraStarting = false;
  }
};

// Each detected hand contains 21 landmarks (keypoints).
// A fist generally has four fingertips nearer to the wrist than their middle joints.
function handIsFist(keypoints) {
  if (!keypoints || keypoints.length < 21) return false;
  const wrist = keypoints[0];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let fingersCurled = 0;
  for (const [tip, middle] of [[8, 6], [12, 10], [16, 14], [20, 18]]) {
    if (dist(keypoints[tip], wrist) < dist(keypoints[middle], wrist) * 1.13) {
      fingersCurled++;
    }
  }
  return fingersCurled >= 3;
}

function gotHands(hands) {
  const isFist = hands.length > 0 && handIsFist(hands[0].keypoints);
  const now = millis();

  // Ignore quick fluctuations in tracking; trigger only on open -> closed.
  if (isFist !== fistCandidate) {
    fistCandidate = isFist;
    fistCandidateSince = now;
  }
  if (now - fistCandidateSince > 140 && fistStable !== fistCandidate) {
    fistStable = fistCandidate;
    if (fistStable) window.registerFist();
  }
}
