import { useCallback, useEffect, useRef, useState } from 'react'
import { AppBar, Box, Container, CssBaseline, Grid, Stack, Toolbar, Typography } from '@mui/material'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'
import { WebcamPreview } from './components/WebcamPreview'
import { CameraControls } from './components/CameraControls'
import { HandLandmarkOverlay } from './components/HandLandmarkOverlay'
import { PredictionPanel } from './components/PredictionPanel'
import { PipelineStatus, type StatusTone } from './components/PipelineStatus'
import { EmergencyEventPanel } from './components/EmergencyEventPanel'
import { SettingsPanel, type SettingsValues } from './components/SettingsPanel'
import { useWebcam } from './hooks/useWebcam'
import { useHandLandmarker } from './hooks/useHandLandmarker'
import { extractFeatureVector } from './vision/featureExtractor'
import { preprocessSequence } from './vision/preprocessing'
import { SequenceBuffer } from './vision/sequenceBuffer'
import { GestureClassifier } from './inference/gestureClassifier'
import { BrowserModelLoader } from './inference/modelLoader'
import type { ModelLoadState } from './inference/modelTypes'
import { TemporalVerifier } from './verification/temporalVerifier'
import type { EmergencyEvent, Prediction } from './types/gesture'
import type { LandmarkFrame } from './types/landmarks'
import { MODEL_CONFIG } from './config/modelConfig'

const theme = createTheme({
  palette: { mode: 'light', primary: { main: '#14532d' }, background: { default: '#f1f5f9', paper: '#ffffff' } },
  shape: { borderRadius: 6 },
  typography: { fontFamily: 'Trebuchet MS, Segoe UI, sans-serif' },
})

export function AppNew() {
  const [settings, setSettings] = useState<SettingsValues>({ width: 1280, height: 720, maxHands: 2, sequenceLength: 30, confidenceThreshold: 0.75, consecutivePredictions: 3 })
  const { videoRef, status: cameraStatus, start, stop } = useWebcam(settings.width, settings.height)
  const active = cameraStatus.state === 'active'
  const [handResult, setHandResult] = useState<HandLandmarkerResult | null>(null)
  const [handStatus, setHandStatus] = useState('No hands')
  const [sequenceStatus, setSequenceStatus] = useState('Waiting for landmarks')
  const [prediction, setPrediction] = useState<Prediction | null>(null)
  const [modelLoadState, setModelLoadState] = useState<ModelLoadState>('not-loaded')
  const [modelError, setModelError] = useState('')
  const [inferenceStatus, setInferenceStatus] = useState('Idle')
  const [event, setEvent] = useState<EmergencyEvent>({ type: 'none' })

  const sequenceRef = useRef(new SequenceBuffer(settings.sequenceLength))
  const classifierRef = useRef(new GestureClassifier())
  const verifierRef = useRef(new TemporalVerifier({ confidenceThreshold: settings.confidenceThreshold, consecutivePredictions: settings.consecutivePredictions, cooldownMilliseconds: 15000 }))
  const inferenceRunningRef = useRef(false)

  useEffect(() => { sequenceRef.current = new SequenceBuffer(settings.sequenceLength) }, [settings.sequenceLength])
  useEffect(() => { verifierRef.current.updateConfig({ confidenceThreshold: settings.confidenceThreshold, consecutivePredictions: settings.consecutivePredictions, cooldownMilliseconds: 15000 }) }, [settings.confidenceThreshold, settings.consecutivePredictions])

  useEffect(() => {
    let cancelled = false
    async function loadModel() {
      if (!MODEL_CONFIG.modelUrl) { setModelLoadState('not-loaded'); return }
      setModelLoadState('loading')
      setModelError('')
      try {
        const loaded = await new BrowserModelLoader().loadLayersModel(MODEL_CONFIG.modelUrl)
        if (cancelled) { loaded.model.dispose(); return }
        classifierRef.current.setModel(loaded.model, loaded.metadata)
        setModelLoadState('loaded')
      } catch (cause) {
        if (!cancelled) { setModelLoadState('error'); setModelError(cause instanceof Error ? cause.message : 'Model loading failed.') }
      }
    }
    void loadModel()
    return () => { cancelled = true }
  }, [])

  const handleLandmarks = useCallback((result: HandLandmarkerResult) => {
    setHandResult(result)
    const hands: LandmarkFrame = { Left: null, Right: null }
    result.landmarks.forEach((landmarks, index) => {
      const handedness = result.handedness[index]?.[0]?.categoryName
      if (handedness === 'Left') hands.Left = landmarks
      if (handedness === 'Right') hands.Right = landmarks
    })

    const leftCount = hands.Left ? 1 : 0
    const rightCount = hands.Right ? 1 : 0
    setHandStatus(leftCount && rightCount ? 'Both hands' : leftCount ? 'Left hand' : rightCount ? 'Right hand' : 'No hands')

    const sequence = sequenceRef.current.add(extractFeatureVector(hands))
    setSequenceStatus(sequence ? 'Sequence ready' : sequenceRef.current.getStatus() === 'waiting' ? 'Waiting for landmarks' : 'Collecting sequence')
    if (!sequence || !classifierRef.current.isLoaded() || inferenceRunningRef.current) return

    inferenceRunningRef.current = true
    setInferenceStatus('Inference running')
    void classifierRef.current.classify(preprocessSequence(sequence)).then((nextPrediction) => {
      const uncertain = nextPrediction.confidence < settings.confidenceThreshold
      const safePrediction: Prediction = uncertain ? { ...nextPrediction, label: 'Unknown / Uncertain' } : nextPrediction
      setPrediction(safePrediction)
      setEvent(verifierRef.current.verify(safePrediction, Date.now(), true))
    }).catch((cause) => {
      setInferenceStatus(cause instanceof Error ? cause.message : 'Inference failed')
    }).finally(() => {
      inferenceRunningRef.current = false
      setInferenceStatus('Idle')
    })
  }, [settings.confidenceThreshold])

  const { status: mediapipeStatus, error: mediapipeError } = useHandLandmarker(videoRef, active, settings.maxHands, handleLandmarks)

  const stopCamera = () => {
    stop()
    sequenceRef.current.reset()
    setSequenceStatus('Waiting for landmarks')
    setHandResult(null)
    setHandStatus('No hands')
  }

  const cameraTone: StatusTone = cameraStatus.state === 'active' ? 'active' : cameraStatus.state === 'error' ? 'error' : 'idle'
  const mediaTone: StatusTone = mediapipeStatus === 'ready' ? 'ready' : mediapipeStatus === 'error' ? 'error' : mediapipeStatus === 'loading' ? 'active' : 'idle'
  const modelStatus = modelLoadState === 'loaded' ? 'Loaded' : modelLoadState === 'loading' ? 'Loading' : modelLoadState === 'error' ? 'Error' : 'Not loaded'
  const pipelineItems = [
    { label: 'Video input', status: cameraStatus.message, tone: cameraTone },
    { label: 'MediaPipe initialization', status: mediapipeStatus === 'ready' ? 'Ready' : mediapipeStatus === 'loading' ? 'Loading' : mediapipeStatus === 'error' ? 'Error' : 'Idle', tone: mediaTone },
    { label: 'Hand landmark detection', status: handStatus, tone: (active ? 'active' : 'idle') as StatusTone },
    { label: 'Feature extraction', status: active ? '126 values/frame' : 'Idle', tone: (active ? 'active' : 'idle') as StatusTone },
    { label: 'Preprocessing', status: active ? 'Identity (configured)' : 'Idle', tone: (active ? 'ready' : 'idle') as StatusTone },
    { label: 'Sequence buffer', status: sequenceStatus, tone: (sequenceStatus === 'Sequence ready' ? 'ready' : 'waiting') as StatusTone },
    { label: 'Model loading', status: modelStatus, tone: (modelLoadState === 'loaded' ? 'ready' : modelLoadState === 'error' ? 'error' : modelLoadState === 'loading' ? 'active' : 'idle') as StatusTone },
    { label: 'Classification', status: modelLoadState === 'loaded' ? inferenceStatus : 'Unavailable', tone: (modelLoadState === 'loaded' ? 'active' : 'idle') as StatusTone },
    { label: 'Temporal verification', status: event.type === 'pending' ? 'Pending' : event.type === 'confirmed' ? 'Confirmed' : event.type === 'cancelled' ? 'Cancelled' : 'Clear', tone: (event.type === 'pending' ? 'waiting' : event.type === 'confirmed' ? 'error' : 'idle') as StatusTone },
  ]

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AppBar position="static" elevation={0} sx={{ bgcolor: '#16382a' }}>
        <Toolbar><Typography variant="h6" sx={{ fontWeight: 800 }}>LifeSign-AI</Typography><Typography variant="caption" sx={{ ml: 2, opacity: .75 }}>Emergency gesture monitoring</Typography></Toolbar>
      </AppBar>
      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 8 }}>
            <Stack spacing={2}><Box sx={{ position: 'relative' }}><WebcamPreview ref={videoRef} statusMessage={cameraStatus.message} /><HandLandmarkOverlay video={null} result={handResult} /></Box><CameraControls active={active} onStart={start} onStop={stopCamera} />{(cameraStatus.state === 'error' || mediapipeStatus === 'error' || modelLoadState === 'error') && <Typography color="error" variant="body2">{[cameraStatus.message, mediapipeError, modelError].filter(Boolean).join(' · ')}</Typography>}</Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}><Stack spacing={2}><PredictionPanel prediction={prediction} sequenceReady={sequenceStatus === 'Sequence ready'} modelLoaded={modelLoadState === 'loaded'} verificationStatus={event.type} /><SettingsPanel values={settings} onChange={setSettings} /></Stack></Grid>
          <Grid size={{ xs: 12, md: 8 }}><EmergencyEventPanel event={event} onCancel={() => setEvent(verifierRef.current.cancel())} /></Grid>
          <Grid size={{ xs: 12 }}><PipelineStatus items={pipelineItems} /></Grid>
        </Grid>
      </Container>
    </ThemeProvider>
  )
}
