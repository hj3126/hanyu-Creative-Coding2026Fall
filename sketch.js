// SUBWAY / NOISE DISTORTION
// Move X: distortion; move Y: brightness and echo
// Hold mouse: harsher distortion and tremolo
// Uses p5.js for visuals and Web Audio for real-time sound processing.

let audio, context, source, filter, distortion, delay, feedback, wet, dry, master, analyser;
let started = false;
let intensity = 0.1, space = 0.1, pressing = false;
let waveform = new Uint8Array(1024);

function setup() {
  let canvas = createCanvas(800, 450);
  canvas.parent('sketch-holder');
  textFont('monospace');
  audio = new Audio('subway.mp3');
  audio.loop = true;
  audio.preload = 'auto';
  document.getElementById('play').onclick = startAudio;
  document.getElementById('pause').onclick = () => { audio.pause(); document.getElementById('status').textContent = 'Paused'; };
}

async function startAudio() {
  if (!context) {
    context = new (window.AudioContext || window.webkitAudioContext)();
    source = context.createMediaElementSource(audio);
    filter = context.createBiquadFilter(); filter.type = 'highpass';
    distortion = context.createWaveShaper(); distortion.oversample = '4x';
    dry = context.createGain(); wet = context.createGain();
    delay = context.createDelay(1.0); feedback = context.createGain();
    master = context.createGain(); master.gain.value = 0.32; // deliberately low output
    analyser = context.createAnalyser(); analyser.fftSize = 2048;
    waveform = new Uint8Array(analyser.fftSize);

    source.connect(filter);
    filter.connect(distortion);
    distortion.connect(dry); dry.connect(master);
    distortion.connect(delay); delay.connect(wet); wet.connect(master);
    delay.connect(feedback); feedback.connect(delay);
    master.connect(analyser); analyser.connect(context.destination);
  }
  await context.resume();
  try {
    await audio.play();
    started = true;
    document.getElementById('status').textContent = 'Playing — move mouse inside the canvas';
  } catch (e) {
    document.getElementById('status').textContent = 'Audio could not play. Open through Live Server (not file://).';
  }
}

function makeDistortionCurve(amount) {
  let n = 1024, curve = new Float32Array(n);
  let k = 1 + amount * 260;
  for (let i = 0; i < n; i++) {
    let x = i * 2 / (n - 1) - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function draw() {
  background(9, 11, 18);
  const inside = mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
  if (inside) {
    intensity = lerp(intensity, constrain(mouseX / width, 0, 1), 0.09);
    space = lerp(space, constrain(1 - mouseY / height, 0, 1), 0.09);
  }
  const harsh = constrain(intensity + (pressing ? 0.35 : 0), 0, 1);

  if (started && context) {
    // A fixed curve is cheap enough to update a few times per second.
    if (frameCount % 6 === 0) distortion.curve = makeDistortionCurve(harsh);
    filter.frequency.setTargetAtTime(50 + space * 2700, context.currentTime, 0.04);
    delay.delayTime.setTargetAtTime(0.07 + space * 0.55, context.currentTime, 0.04);
    feedback.gain.setTargetAtTime(0.06 + space * 0.48, context.currentTime, 0.04);
    wet.gain.setTargetAtTime(0.03 + space * 0.42, context.currentTime, 0.04);
    dry.gain.setTargetAtTime(0.85 - space * 0.25, context.currentTime, 0.04);
    // Choppy volume modulation while holding the mouse (not a separate oscillator).
    let chop = pressing ? (0.62 + 0.28 * sin(frameCount * 0.8)) : 1;
    master.gain.setTargetAtTime(0.32 * chop, context.currentTime, 0.02);
    analyser.getByteTimeDomainData(waveform);
  }

  stroke(30, 42, 59); strokeWeight(1);
  for (let y = 45; y < height; y += 45) line(0, y, width, y);
  for (let x = 50; x < width; x += 50) line(x, 0, x, height);
  noFill(); strokeWeight(2);
  stroke(70 + 185 * harsh, 220 - 150 * harsh, 245 - 170 * harsh);
  beginShape();
  for (let x = 0; x < width; x += 2) {
    let index = floor(map(x, 0, width, 0, waveform.length - 1));
    let v = started ? (waveform[index] - 128) / 128 : 0;
    let y = height * 0.54 + v * height * 0.37;
    vertex(x, y);
  }
  endShape();

  noStroke(); fill(230); textSize(18); text('SUBWAY / NOISE', 22, 30);
  textSize(13); fill(170, 195, 208);
  text('DISTORTION  ' + nf(harsh * 100, 1, 0) + '%', 22, height - 48);
  text('ECHO / FILTER  ' + nf(space * 100, 1, 0) + '%', 22, height - 26);
  textAlign(RIGHT); text(pressing ? 'EXTRA HARSH ON' : 'HOLD MOUSE FOR EXTRA HARSHNESS', width - 20, height - 26);
  textAlign(LEFT);
  if (!started) { fill(230); textSize(15); text('CLICK PLAY BELOW TO BEGIN', 22, 65); }
}

function mousePressed() { if (mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) pressing = true; }
function mouseReleased() { pressing = false; }
function touchStarted() { if (mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) pressing = true; }
function touchEnded() { pressing = false; }
