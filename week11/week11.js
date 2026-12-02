
let heart, melody, drone, filter, echo, waveform;
let soundReady = false, soundStarting = null;
let fear = 0, monster = false, progress = 0, opacity = 0;
let lastBeat = -10000, pulseAt = -10000;
let model, stream, starting = false, running = false;
let armed = false, candidate = '', candidateAt = 0;
const statusBox = document.getElementById('status');
const camera = document.getElementById('camera');
const cameraButton = document.getElementById('start');
const say = message => { statusBox.textContent = message; };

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
    melody = new Tone.Synth({oscillator:{type:'triangle'},
      envelope:{attack:0.01, decay:0.12, sustain:0.1, release:0.3}, volume:-16}).connect(echo);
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
    camera.srcObject = stream;
    await camera.play();
    if (camera.readyState < 2) await new Promise((resolve,reject) => {
      const timer = setTimeout(() => reject(new Error('Camera has no frames. Retry camera.')),15000);
      camera.addEventListener('loadeddata',() => {clearTimeout(timer);resolve();},{once:true});
    });
    camera.hidden = false;
    say('Loading hand tracking… First load may take a little time.');
    if (typeof ml5 === 'undefined') throw new Error('ml5.js did not load. Check your internet and reload.');
    // Current ml5 API: await model loading, then detectStart(video, callback).
    if (!model) model = await ml5.handPose({maxHands:1});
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

function classifyHand(points) {
  if (!points || points.length < 21) return 'none';
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  let curled = 0, extended = 0;
  for (const [tip,joint] of [[8,6],[12,10],[16,14],[20,18]]) {
    const ratio = distance(points[tip],points[0]) / Math.max(1,distance(points[joint],points[0]));
    if (ratio < 1.12) curled++;
    if (ratio > 1.3) extended++;
  }
  return curled >= 3 ? 'closed' : extended >= 3 ? 'open' : 'uncertain';
}
function gotHands(hands) {
  const state = hands.length ? classifyHand(hands[0].keypoints) : 'none';
  const now = performance.now();
  // Losing tracking never counts as opening the hand.
  if (state === 'none') armed = false;
  if (state !== candidate) {candidate = state;candidateAt = now;return;}
  if (now-candidateAt < 110 || monster) return;
  if (state === 'open') armed = true;
  if (state === 'closed' && armed) {armed = false;beat();}
  if (monster) return;
  say(state === 'none' ? 'No hand detected. Hold one hand in the camera view.' :
    state === 'open' ? 'OPEN HAND — close your fist to beat.' :
    state === 'closed' ? 'FIST — open your hand before the next beat.' : 'Show your palm clearly to the camera.');
}

function draw() {
  background(5);
  if (!monster) fear = Math.max(0,fear-Math.min(deltaTime,100)*0.003);
  opacity = lerp(opacity,monster ? 1 : fear/200,0.05);
  const age = performance.now()-pulseAt;
  const pulse = Math.exp(-age/110) + 0.65*Math.exp(-Math.pow((age-180)/65,2));
  // Shadow is drawn without external images.
  push();translate(width/2,height*0.46);
  scale(Math.min(width/600,height/650));
  drawingContext.filter = 'blur(16px)';
  noStroke();fill(125,opacity*100);
  ellipse(0,-100,135,190);ellipse(0,100,190,320);
  ellipse(-105,110,45,270);ellipse(105,110,45,270);
  drawingContext.filter = 'none';
  fill(220,Math.max(0,opacity-0.5)*400);
  ellipse(-24,-110,7,4);ellipse(24,-110,7,4);pop();

  // Actual audio samples: the line is NOT a pre-drawn fake ECG.
  const samples = soundReady ? waveform.getValue() : new Float32Array(256);
  let energy = 0;
  noFill();stroke(170);strokeWeight(1);
  beginShape();
  for (let i=0;i<samples.length;i++) {
    energy += samples[i]*samples[i];
    vertex(i/(samples.length-1)*width,height*0.53+samples[i]*height*0.22);
  }
  endShape();energy = Math.sqrt(energy/samples.length);

  push();translate(width/2,height*0.50);
  scale(Math.min(width/500,height/550)*(1+pulse*0.16+energy*0.3));
  fill(3);stroke(105+fear);strokeWeight(1.5);
  beginShape();vertex(0,-28);
  bezierVertex(-42,-88,-103,-38,-66,19);
  bezierVertex(-47,49,-16,64,0,88);
  bezierVertex(16,64,47,49,66,19);
  bezierVertex(103,-38,42,-88,0,-28);endShape(CLOSE);pop();
  noStroke();fill(160);textAlign(CENTER,CENTER);textSize(15);
  text('S I G N A L   L O S T',width/2,35);
  textSize(12);fill(180);
  text(monster ? 'TYPE  '+ 'HELP'.slice(0,progress)+'_'.repeat(4-progress) : 'TENSION  '+Math.round(fear)+'%',width/2,height-130);
  fill(105);textSize(10);
  text(monster ? 'H → E → L → P' : 'OPEN HAND → FIST  /  REPEAT QUICKLY',width/2,height-104);
  text('LIVE AUDIO WAVEFORM',width/2,height-82);
}

window.addEventListener('keydown',async event => {
  if (event.repeat) return;
  if (event.code === 'Space') {event.preventDefault();await testBeat();return;}
  if (!monster) return;
  const letter = event.key.toLowerCase();
  if (!/^[a-z]$/.test(letter)) return;
  if (letter === 'help'[progress]) {
    melody.triggerAttackRelease(['C4','D4','E4','G4'][progress],0.12);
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
