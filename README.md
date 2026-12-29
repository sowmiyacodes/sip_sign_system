# LifeSign-AI

Client-side emergency Indian Sign Language gesture recognition prototype built with React, Vite, TypeScript, Material UI, MediaPipe Tasks Vision, and TensorFlow.js.

## Run the application

The application has a Vite frontend and an optional local FastAPI service. Start the backend in one PowerShell terminal:

```powershell
cd d:\sign_sip\sign-app\backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In another terminal, start the frontend:

```powershell
cd d:\sign_sip\sign-app\frontend
npm install
npm run dev
```

Open the local URL printed by Vite. The development server proxies `/api` requests to `127.0.0.1:8000`. Camera access requires `localhost` or HTTPS.

The Python environment needs the dependencies in `backend/requirements.txt`. Video preprocessing also requires a local MediaPipe Hand Landmarker `.task` asset. Place it at `backend/data/hand_landmarker.task` or set `MEDIAPIPE_TASK_ASSET` to its path. The frontend's default runtime asset URL is independent.

All backend uploads, imported dataset files, sample metadata, model versions, and evaluation reports are stored under `backend/data/` by default. Override this with `LIFESIGN_DATA_DIR`. To persist sample, dataset-import, and model-version metadata in PostgreSQL, set `DATABASE_URL` in the backend process before starting Uvicorn; the service creates its three metadata tables on startup. PostgreSQL is optional for local development.

```powershell
cd d:\sign_sip\sign-app\frontend
npm run test
npm run build
npm run lint
```

Backend checks:

```powershell
cd d:\sign_sip\sign-app\backend
py -m unittest discover -s tests -v
```

## Processing pipeline

Webcam frame -> MediaPipe Hand Landmarker -> 126-value feature extraction -> wrist-relative normalization -> 30-frame rolling buffer -> optional TensorFlow.js classifier -> temporal verification.

Live webcam frames and inference stay in the browser; the webcam stream is never sent to the backend. A video file is sent to the local backend only after the user explicitly selects it, and browser-collected landmark samples are sent only after explicitly exporting and importing them.

## Feature representation and preprocessing

Each frame contains 126 values:

- `Left` hand: 21 landmarks, each `(x, y, z)`, values 0-62
- `Right` hand: 21 landmarks, each `(x, y, z)`, values 63-125
- Missing hands are zero-filled
- Invalid coordinates are replaced with zero
- Each detected hand is translated to its wrist origin and scaled by the wrist-to-middle-MCP distance
- Missing hands remain zero-filled after preprocessing
- Preprocessing version: `hand-wrist-relative-v1`

The model input shape is `[1, 30, 126]`. The TypeScript live path and Python dataset/training path use the same preprocessing version. Models trained with a different preprocessing recipe are incompatible.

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

Emergency events are recorded in the current browser session only. The prototype does not send SMS, calls, or external notifications.

## Dataset and model workflow

- The Dataset Studio can capture labeled webcam sequences in browser storage, export them as JSON, and import that export into the local backend.
- Participant ID, consent confirmation, and explicit ISL label confirmation are recorded with manual samples.
- Dataset discovery queries the public Hugging Face metadata API only. Search results are unverified unless the dataset card explicitly declares Indian Sign Language; counts and labels are left unknown if the source does not state them.
- Public file downloads are limited to user-selected files from datasets declaring ISL and an allowlisted licence. The user must confirm language and licence review. Source provenance is saved alongside downloaded files.
- Uploaded video is processed only after selecting it, supplying participant and label metadata, and confirming consent. Unprocessed uploads are not used in training.
- Model training requires samples for all eight configured classes and at least three distinct participants. Train/validation/test partitions are participant-independent. Evaluation reports are generated from held-out samples; no metrics are displayed before evaluation.
- After training, use **Check status** and **Load latest backend model** in Model Lab to load the exported TensorFlow.js model into browser inference.

The backend stores payloads and model artifacts as local JSON and NumPy files; PostgreSQL stores metadata only when configured. The prototype does not send alerts to emergency services.

## Future Tapo C200 input

The pipeline consumes a standard `VideoSource` plus an HTML video element. The current `WebcamSource` can be replaced with a WebRTC video source without changing MediaPipe, feature extraction, sequence, or inference modules.

RTSP cannot be played directly by an HTML video element. A future prototype requires an RTSP-to-WebRTC bridge that only forwards video. The React client must continue to run MediaPipe and inference.
