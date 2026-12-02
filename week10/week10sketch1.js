// WEEK 10 - SUBWAY NOISE
// Hanyu Jia

// Mouse Right = More Distortion
// Mouse Down = More Echo
// Hold Mouse = More Horror


let audio = document.getElementById("recording")
let button = document.getElementById("playButton")
let scene = document.getElementById("scene")
let statusText = document.getElementById("status")

let context
let source

let distortion
let filter
let delay
let feedback
let dry
let wet
let volume

let harshness = 0

let mouseAmountX = 0.2
let mouseAmountY = 0.2


// -------------------------
// DISTORTION
// -------------------------

function distortionCurve(amount) {

    let curve = new Float32Array(44100)

    let k = amount * 260

    for (let i = 0; i < curve.length; i++) {

        let x = i * 2 / (curve.length - 1) - 1

        curve[i] =
            (1 + k) * x /
            (1 + k * Math.abs(x))

    }

    return curve
}


// -------------------------
// AUDIO SETUP
// -------------------------

function setupAudio() {

    if (context) {
        return
    }

    context = new (
        window.AudioContext ||
        window.webkitAudioContext
    )()

    source = context.createMediaElementSource(audio)

    distortion = context.createWaveShaper()

    filter = context.createBiquadFilter()
    filter.type = "lowpass"

    delay = context.createDelay(1)
    delay.delayTime.value = 0.27

    feedback = context.createGain()
    feedback.gain.value = 0.25

    dry = context.createGain()
    dry.gain.value = 0.8

    wet = context.createGain()
    wet.gain.value = 0.15

    volume = context.createGain()
    volume.gain.value = 0.6


    // Connect audio effects

    source.connect(distortion)

    distortion.connect(filter)

    filter.connect(dry)
    dry.connect(volume)

    filter.connect(delay)

    delay.connect(wet)
    wet.connect(volume)

    delay.connect(feedback)
    feedback.connect(delay)

    volume.connect(context.destination)


    setEffects(0.2, 0.2)

}


// -------------------------
// MOUSE SOUND EFFECTS
// -------------------------

function setEffects(x, y) {

    if (!context) {
        return
    }

    mouseAmountX = x
    mouseAmountY = y

    let amount = Math.min(
        1,
        x + harshness * 0.35
    )

    distortion.curve = distortionCurve(amount)

    filter.frequency.setTargetAtTime(
        800 + (1 - y) * 3600,
        context.currentTime,
        0.06
    )

    wet.gain.setTargetAtTime(
        0.05 + y * 0.43,
        context.currentTime,
        0.06
    )

    feedback.gain.setTargetAtTime(
        0.15 + y * 0.38,
        context.currentTime,
        0.06
    )

}


// -------------------------
// PLAY / PAUSE BUTTON
// -------------------------

button.addEventListener("click", async function () {

    try {

        setupAudio()

        await context.resume()

        if (audio.paused) {

            await audio.play()

            button.textContent = "Ⅱ Pause"

            statusText.textContent = "Now Playing"

        } else {

            audio.pause()

            button.textContent = "▶ Play"

            statusText.textContent = "Paused"

        }

    } catch (error) {

        statusText.textContent = "Audio playback failed"

        console.error(error)

    }

})


// -------------------------
// MOUSE MOVEMENT
// -------------------------

scene.addEventListener("pointermove", function (event) {

    let rect = scene.getBoundingClientRect()

    let x = (event.clientX - rect.left) / rect.width

    let y = (event.clientY - rect.top) / rect.height

    x = Math.max(0, Math.min(1, x))
    y = Math.max(0, Math.min(1, y))

    setEffects(x, y)

})


// -------------------------
// HOLD MOUSE
// -------------------------

scene.addEventListener("pointerdown", function () {

    harshness = 1

    scene.classList.add("pressed")

    setEffects(mouseAmountX, mouseAmountY)

})


// -------------------------
// RELEASE MOUSE
// -------------------------

function releaseMouse() {

    harshness = 0

    scene.classList.remove("pressed")

    setEffects(mouseAmountX, mouseAmountY)

}

window.addEventListener("pointerup", releaseMouse)

window.addEventListener("pointercancel", releaseMouse)


// -------------------------
// AUDIO ERROR
// -------------------------

audio.addEventListener("error", function () {

    statusText.textContent = "Audio file not found"

})


// -------------------------
// AUDIO ENDED
// -------------------------

audio.addEventListener("ended", function () {

    button.textContent = "▶ Play"

    statusText.textContent = "Finished"

})