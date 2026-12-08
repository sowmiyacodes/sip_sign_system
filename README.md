# LifeSign-AI

Client-side emergency Indian Sign Language gesture recognition prototype built with React, Vite, TypeScript, Material UI, MediaPipe Tasks Vision, and TensorFlow.js.

## Run

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite. Camera access requires `localhost` or HTTPS.

```powershell
npm run test
npm run build
npm run lint
```

## Processing pipeline

Webcam frame -> MediaPipe Hand Landmarker -> feature extraction -> identity preprocessing -> 30-frame rolling buffer -> optional TensorFlow.js classifier -> temporal verification.

All webcam frames and inference stay in the browser. No video or landmark stream is sent to a backend.

## Feature representation

Each frame contains 126 values:

- `Left` hand: 21 landmarks, each `(x, y, z)`, values 0-62
- `Right` hand: 21 landmarks, each `(x, y, z)`, values 63-125
- Missing hands are zero-filled
- Invalid coordinates are replaced with zero
- Default preprocessing is identity: no scaling or normalization is applied

The sequence shape is `[1, 30, 126]`. The preprocessing implementation must be replaced or expanded with the exact preprocessing recipe used to train the real model.

## Model integration

The app intentionally starts in `Model not loaded — inference unavailable.` mode.

Set `VITE_GESTURE_MODEL_URL` to a TensorFlow.js LayersModel `model.json` URL. Copy the JSON and binary weight shards under `public/models/gesture/`:

```text
public/models/gesture/model.json
public/models/gesture/group1-shard1of1.bin
```

Then set:

```text
VITE_GESTURE_MODEL_URL=/models/gesture/model.json
```

Convert a trained Keras model for TensorFlow.js using the compatible converter package:

```python
model.save("gesture.keras")
```

```powershell
tensorflowjs_converter --input_format=keras gesture.keras public/models/gesture
```

Only a TensorFlow.js LayersModel is loaded directly. Keras `.keras`, `.h5`, TensorFlow SavedModel, and TFLite `.tflite` formats are source formats, not interchangeable browser artifacts.

The model must accept `[batch,30,126]` and output one softmax probability per class. Update `src/config/gestureClasses.ts` so label order exactly matches output index order. Unknown/uncertain handling is applied below the configurable confidence threshold.

## MediaPipe asset

The official Hand Landmarker asset is downloaded at runtime by default from:

```text
https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
```

Override it with `VITE_HAND_LANDMARKER_MODEL_URL` if an approved asset copy is hosted locally.

## Verification and calibration

The 0.75 confidence threshold and 3-consecutive-prediction settings are safe initial defaults. They are not calibration claims. Calibrate both using held-out validation data and operational testing.

The event panel is a simulation only. It does not send SMS, calls, or backend notifications.

## Future Tapo C200 input

The pipeline consumes a standard `VideoSource` plus an HTML video element. The current `WebcamSource` can be replaced with a WebRTC video source without changing MediaPipe, feature extraction, sequence, or inference modules.

RTSP cannot be played directly by an HTML video element. A future prototype requires an RTSP-to-WebRTC bridge that only forwards video. The React client must continue to run MediaPipe and inference.
