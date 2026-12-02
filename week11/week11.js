// BLACK HEART: ml5 hand gestures + Tone sound + real audio waveform.
// Open your hand, then close it. Rapid repetitions summon a shadow.
// Type HELP to release it. SPACE also tests a single heartbeat.
let heart, drone, filter, echo, waveform;
let helpBuffer = null, helpLoad = null, helpOutput;
let soundReady = false, soundStarting = null;
let fear = 0, monster = false, progress = 0, opacity = 0;
let lastBeat = -10000, pulseAt = -10000;
let model, stream, starting = false, running = false;
let armed = false, candidate = '', candidateAt = 0;
let lastDetection = 0, lastSeen = 0, handPoints = [];
const overlay = document.getElementById('landmarks');
const overlayContext = overlay.getContext('2d');
const statusBox = document.getElementById('status');
const camera = document.getElementById('camera');
const cameraButton = document.getElementById('start');
const say = message => { statusBox.textContent = message; };

// Local artwork loads independently so camera/audio controls remain available.
const heartArt = new Image();
const monsterArt = new Image();
heartArt.src = 'heart.png';
monsterArt.src = 'monster.png';
heartArt.onerror = () => say('heart.png missing — keep all four files in the same folder.');
monsterArt.onerror = () => say('monster.png missing — keep all four files in the same folder.');
function paintArt(art, x, y, size, alpha) {
  if (!art.complete || !art.naturalWidth) return;
  drawingContext.save();
  drawingContext.globalAlpha = Math.max(0, Math.min(1, alpha));
  drawingContext.globalCompositeOperation = 'screen';
  drawingContext.drawImage(art, x-size/2, y-size/2, size, size);
  drawingContext.restore();
}
function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1);
  textFont('monospace');
}

// Initialize once, inside a click/key event (browser audio permission).
async function startSound() {
  if (soundStarting) return soundStarting;
  soundStarting = (async () => {
    if (typeof Tone === 'undefined') throw new Error('Tone.js did not load. Check your internet and reload.');
    await Tone.start();
    if (soundReady) return;
    const limiter = new Tone.Limiter(-3).toDestination();
    waveform = new Tone.Waveform(256);
    limiter.connect(waveform);
    filter = new Tone.Filter(900, 'lowpass').connect(limiter);
    echo = new Tone.FeedbackDelay({delayTime:0.22, feedback:0.18, wet:0.12}).connect(filter);
    heart = new Tone.MembraneSynth({pitchDecay:0.035, octaves:2,
      envelope:{attack:0.003, decay:0.16, sustain:0, release:0.08}, volume:-7}).connect(echo);
    // Route the uploaded HELP sound through the same output and waveform analyzer.
    helpOutput = limiter;
    helpLoad = new Promise((resolve, reject) => {
      new Tone.ToneAudioBuffer('help.mp3', buffer => {
        helpBuffer = buffer;
        resolve(buffer);
      }, reject);
    });
    helpLoad.catch(() => {
      document.getElementById('error').textContent = 'HELP sound could not load. Keep help.mp3 in the same folder and reload.';
    });
    drone = new Tone.PolySynth(Tone.Synth, {oscillator:{type:'sawtooth'},
      envelope:{attack:0.5, decay:0.3, sustain:0.5, release:0.8}, volume:-28}).connect(filter);
    soundReady = true;
  })();
  try { await soundStarting; } finally { soundStarting = null; }
}

function beat() {
  const now = performance.now();
  if (!soundReady || monster || now-lastBeat < 280) return;
  const gap = now-lastBeat;
  lastBeat = pulseAt = now;
  const t = Tone.now();
  heart.triggerAttackRelease('C2', 0.07, t, 0.9);
  heart.triggerAttackRelease('G1', 0.06, t+0.18, 0.6);
  fear = Math.min(100, fear + (gap < 1300 ? 24 : 5));
  if (fear >= 100) {
    monster = true;
    progress = 0;
    drone.triggerAttack(['C2','Db2']);
    filter.frequency.rampTo(1600,0.5);
    say('Something is here. Type H E L P.');
  }
}
async function testBeat() {
  try { await startSound(); beat(); }
  catch (error) { say(error.message); }
}

// Wait for actual video frames before starting ml5 detection.
async function startCamera() {
  if (starting || running) return;
  starting = true;
  cameraButton.disabled = true;
  try {
    await startSound();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Open with Live Server or GitHub Pages to use the camera.');
    say('Allow camera access in your browser…');
    stream = await navigator.mediaDevices.getUserMedia({video:{width:640,height:480},audio:false});
    camera.width = 640; camera.height = 480;
    camera.srcObject = stream;
    await camera.play();
    if (camera.readyState < 2) await new Promise((resolve,reject) => {
      const timer = setTimeout(() => reject(new Error('Camera has no frames. Retry camera.')),15000);
      camera.addEventListener('loadeddata',() => {clearTimeout(timer);resolve();},{once:true});
    });
    camera.hidden = false;
    overlay.hidden = false;
    say('Loading hand tracking… First load may take a little time.');
    if (typeof ml5 === 'undefined') throw new Error('ml5.js did not load. Check your internet and reload.');
    // Current ml5 API: await model loading, then detectStart(video, callback).
    if (!model) model = await ml5.handPose({maxHands:1});
    camera.width = camera.videoWidth || 640;
    camera.height = camera.videoHeight || 480;
    overlay.width = camera.width; overlay.height = camera.height;
    lastDetection = performance.now();
    model.detectStart(camera, gotHands);
    running = true;
    cameraButton.textContent = 'CAMERA CONNECTED';
    say('Show an OPEN hand, then close your fist.');
  } catch (error) {
    if (stream) stream.getTracks().forEach(track => track.stop());
    camera.srcObject = null;
    camera.hidden = true;
    cameraButton.textContent = 'RETRY CAMERA';
    say(error.name === 'NotAllowedError' ? 'Camera permission denied. Allow camera access or use SPACE.' : error.message + ' You can still use SPACE.');
  } finally { starting = false; cameraButton.disabled = running; }
}

// Compare finger reach with palm size to estimate an open hand or a fist.
function classifyHand(points) {
  if (!points || points.length < 21) return 'none';
  if (!points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) return 'none';
  const d = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const palm = Math.max(1,d(points[0],points[9]));
  let curled = 0, extended = 0;
  for (const [base,joint,tip] of [[5,6,8],[9,10,12],[13,14,16],[17,18,20]]) {
    const reach = d(points[tip],points[0]) / Math.max(1,d(points[joint],points[0]));
    const length = d(points[tip],points[base]) / palm;
    if (reach < 1.18 || length < 0.55) curled++;
    else if (reach > 1.20 && length > 0.65) extended++;
  }
  return curled >= 3 ? 'closed' : extended >= 3 ? 'open' : 'uncertain';
}
function drawLandmarks(points) {
  const ctx = overlayContext;
  ctx.clearRect(0,0,overlay.width,overlay.height);
  if (!points.length) return;
  ctx.strokeStyle = '#cccccc'; ctx.fillStyle = '#cccccc'; ctx.lineWidth = 3;
  for (const chain of [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]) {
    ctx.beginPath();
    chain.forEach((index,i) => {const p=points[index];if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);});
    ctx.stroke();
  }
  for (const p of points) {ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fill();}
}
function gotHands(hands) {
  const now = performance.now();
  lastDetection = now;
  handPoints = hands.length ? hands[0].keypoints : [];
  const state = classifyHand(handPoints);
  if (state === 'none') handPoints = [];
  drawLandmarks(handPoints);
  if (state !== 'none') lastSeen = now;
  // Brief tracking gaps do not cancel an already-open hand.
  if (state === 'none' && now-lastSeen > 700) armed = false;
  if (state !== candidate) {candidate = state;candidateAt = now;}
  if (!monster && now-candidateAt >= 65) {
    if (state === 'open') armed = true;
    if (state === 'closed' && armed) {armed = false;beat();}
  }
  if (monster) {say('TYPE H E L P');return;}
  say(state === 'none' ? 'NO HAND — Place your whole hand inside the camera view.' :
    state === 'open' ? 'OPEN HAND — Now close your fist.' :
    state === 'closed' ? 'FIST — Open your hand before closing it again.' :
    'HAND FOUND — Fully open your hand or close your fist.');
}
setInterval(() => {
  if (running && performance.now()-lastDetection > 10000) {
    say('Camera is on, but hand tracking is not responding. Refresh the page and try again.');
  }
},2000);

function draw() {
  background(0);
  if (!monster) fear = Math.max(0,fear-Math.min(deltaTime,100)*0.003);
  opacity = lerp(opacity,monster ? 1 : fear/200,0.05);
  const age = performance.now()-pulseAt;
  const pulse = Math.exp(-age/110) + 0.65*Math.exp(-Math.pow((age-180)/65,2));
  // Generated monster illustration fades in behind the heart.
  paintArt(monsterArt, width/2, height*0.48,
    Math.min(width*0.92,height*0.92), opacity);

  // Draw a waveform from the current audio samples.
  const samples = soundReady ? waveform.getValue() : new Float32Array(256);
  let energy = 0;
  noFill();stroke(170);strokeWeight(1);
  beginShape();
  for (let i=0;i<samples.length;i++) {
    energy += samples[i]*samples[i];
    vertex(i/(samples.length-1)*width,height*0.53+samples[i]*height*0.22);
  }
  endShape();energy = Math.sqrt(energy/samples.length);

  // Black anatomical heart is visible from the opening screen.
  // Screen compositing lets both black backgrounds merge without a square border.
  const heartSize = Math.min(width*0.60,height*0.53,430);
  paintArt(heartArt,width/2,height*0.50,
    heartSize*(1+pulse*0.16+energy*0.3),1-opacity*0.70);
  noStroke();fill(160);textAlign(CENTER,CENTER);textSize(15);
  text('S I G N A L   L O S T',width/2,35);
  textSize(12);fill(180);
  text(monster ? 'TYPE  '+ 'HELP'.slice(0,progress)+'_'.repeat(4-progress) : 'TENSION  '+Math.round(fear)+'%',width/2,height-130);
  fill(105);textSize(10);
  text(monster ? 'H → E → L → P' : 'OPEN HAND → FIST  /  REPEAT QUICKLY',width/2,height-104);
  text('LIVE AUDIO WAVEFORM',width/2,height-82);
}

// A separate player allows quick letters to overlap without cutting the sample off.
async function playHelpSound() {
  try {
    await helpLoad;
    if (!helpBuffer || !helpOutput) return;
    const player = new Tone.Player(helpBuffer).connect(helpOutput);
    player.volume.value = -6;
    player.onstop = () => player.dispose();
    player.start();
  } catch (error) {
    document.getElementById('error').textContent = 'HELP sound could not load. Check help.mp3.';
  }
}

window.addEventListener('keydown',async event => {
  if (event.repeat) return;
  if (event.code === 'Space') {event.preventDefault();await testBeat();return;}
  if (!monster) return;
  const letter = event.key.toLowerCase();
  if (!/^[a-z]$/.test(letter)) return;
  if (letter === 'help'[progress]) {
    playHelpSound();
    progress++;
    if (progress === 4) {
      drone.releaseAll();monster=false;fear=0;progress=0;armed=false;
      lastBeat=-10000;filter.frequency.rampTo(900,0.5);
      say('Signal restored. Open your hand to begin again.');
    }
  } else {progress = letter === 'h' ? 1 : 0;}
});
function windowResized() {resizeCanvas(windowWidth,windowHeight);}
cameraButton.addEventListener('click',startCamera);
document.getElementById('test').addEventListener('click',testBeat);
if (typeof p5 === 'undefined') document.getElementById('error').textContent = 'p5.js did not load. Check your internet connection and reload.';
window.addEventListener('pagehide',() => {
  if (model && running) model.detectStop();
  if (stream) stream.getTracks().forEach(track => track.stop());
});
