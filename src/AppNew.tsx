import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert,
  AppBar,
  Button,
  Checkbox,
  Chip,
  CssBaseline,
  FormControlLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'
import {
  Add,
  DatasetOutlined,
  Download,
  Emergency,
  FactCheckOutlined,
  FolderOpenOutlined,
  ModelTrainingOutlined,
  OpenInNew,
  PlayArrow,
  ShieldOutlined,
  VideocamOutlined,
} from '@mui/icons-material'
import { WebcamPreview } from './components/WebcamPreview'
import { CameraControls } from './components/CameraControls'
import { HandLandmarkOverlay } from './components/HandLandmarkOverlay'
import { PipelineStatus, type StatusTone } from './components/PipelineStatus'
import { SettingsPanel, type SettingsValues } from './components/SettingsPanel'
import { useWebcam } from './hooks/useWebcam'
import { useHandLandmarker } from './hooks/useHandLandmarker'
import { extractFeatureVector } from './vision/featureExtractor'
import { preprocessSequence, PREPROCESSING_VERSION } from './vision/preprocessing'
import { SequenceBuffer } from './vision/sequenceBuffer'
import { GestureClassifier } from './inference/gestureClassifier'
import { BrowserModelLoader } from './inference/modelLoader'
import type { ModelLoadState } from './inference/modelTypes'
import { TemporalVerifier } from './verification/temporalVerifier'
import type { EmergencyEvent, Prediction } from './types/gesture'
import type { LandmarkFrame } from './types/landmarks'
import { MODEL_CONFIG } from './config/modelConfig'
import { GESTURE_CLASSES } from './config/gestureClasses'
import { listDatasetSamples, saveDatasetSample, type DatasetSample } from './services/sampleStore'
import './App.css'

type View = 'overview' | 'recognition' | 'dataset' | 'model' | 'events'
type RecordedEvent = {
  id: string
  gesture: string
  confidence: number
  timestamp: Date
  status: 'Verified'
  resolution: 'Open' | 'Resolved'
  alertStatus: 'Not sent'
}
type EvaluationMetrics = {
  accuracy: number
  test_loss: number
  test_sample_count: number
  test_participant_count: number
  classification_report: Record<string, { precision?: number; recall?: number; 'f1-score'?: number }>
  confusion_matrix: number[][]
  training_history: Record<string, number[]>
  preprocessing_version: string
}
type ModelVersionSummary = {
  version: string
  accuracy: number | null
  test_sample_count: number | null
  model_url: string
}
type DatasetCandidate = {
  name: string
  repo_id: string
  url: string
  sign_language: string
  verification_status: string
  license: string | null
  sample_count: number | null
  file_format: string | null
  gesture_classes: string[] | null
  compatible_classes: string[] | null
  attribution: string | null
  download_available: boolean
}
type DatasetFile = { path: string; size: number }

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#116149', dark: '#0b4536', light: '#e5f1eb' },
    secondary: { main: '#4d8c83' },
    background: { default: '#f4f6f3', paper: '#ffffff' },
    text: { primary: '#1d2925', secondary: '#68756f' },
    error: { main: '#ad3f36' },
    warning: { main: '#a66b17' },
  },
  shape: { borderRadius: 8 },
  typography: { fontFamily: 'Inter, Manrope, "Segoe UI", sans-serif' },
})

const initialSettings: SettingsValues = {
  width: 1280,
  height: 720,
  maxHands: 2,
  sequenceLength: 30,
  confidenceThreshold: 0.75,
  consecutivePredictions: 3,
}

const navItems: { id: View; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <ShieldOutlined /> },
  { id: 'recognition', label: 'Live recognition', icon: <VideocamOutlined /> },
  { id: 'dataset', label: 'Dataset studio', icon: <DatasetOutlined /> },
  { id: 'model', label: 'Model lab', icon: <ModelTrainingOutlined /> },
  { id: 'events', label: 'Emergency events', icon: <Emergency /> },
]

const pageTitles: Record<View, { title: string; subtitle: string }> = {
  overview: { title: 'Overview', subtitle: 'A clear view of your local recognition system.' },
  recognition: { title: 'Live recognition', subtitle: 'Monitor each step from camera input to verified event.' },
  dataset: { title: 'Dataset studio', subtitle: 'Collect consented samples and review source provenance.' },
  model: { title: 'Model lab', subtitle: 'Review model readiness and run training when data is prepared.' },
  events: { title: 'Emergency monitoring', subtitle: 'Review events confirmed by consecutive model predictions.' },
}

export function AppNew() {
  const [view, setView] = useState<View>('overview')
  const [settings, setSettings] = useState<SettingsValues>(initialSettings)
  const [initialSampleState] = useState(readSampleState)
  const { videoRef, status: cameraStatus, start, stop } = useWebcam(settings.width, settings.height)
  const active = cameraStatus.state === 'active'
  const [handResult, setHandResult] = useState<HandLandmarkerResult | null>(null)
  const [handStatus, setHandStatus] = useState('No hands detected')
  const [bufferLength, setBufferLength] = useState(0)
  const [sequenceStatus, setSequenceStatus] = useState('Waiting for landmarks')
  const [prediction, setPrediction] = useState<Prediction | null>(null)
  const [modelLoadState, setModelLoadState] = useState<ModelLoadState>('not-loaded')
  const [modelError, setModelError] = useState('')
  const [activeModelUrl, setActiveModelUrl] = useState(MODEL_CONFIG.modelUrl)
  const [activeModelVersion, setActiveModelVersion] = useState('')
  const [backendMetrics, setBackendMetrics] = useState<EvaluationMetrics | null>(null)
  const [modelVersions, setModelVersions] = useState<ModelVersionSummary[]>([])
  const [inferenceStatus, setInferenceStatus] = useState('Idle')
  const [event, setEvent] = useState<EmergencyEvent>({ type: 'none' })
  const [events, setEvents] = useState<RecordedEvent[]>([])
  const [samples, setSamples] = useState<DatasetSample[]>(initialSampleState.samples)
  const [sampleError, setSampleError] = useState(initialSampleState.error)
  const [participantId, setParticipantId] = useState('')
  const [selectedGesture, setSelectedGesture] = useState<string>(GESTURE_CLASSES[1])
  const [signLanguageConfirmed, setSignLanguageConfirmed] = useState(false)
  const [consentConfirmed, setConsentConfirmed] = useState(false)
  const [discoveryState, setDiscoveryState] = useState<'idle' | 'loading' | 'error' | 'ready'>('idle')
  const [discoveryError, setDiscoveryError] = useState('')
  const [candidates, setCandidates] = useState<DatasetCandidate[]>([])
  const [reviewingRepo, setReviewingRepo] = useState('')
  const [sourceFiles, setSourceFiles] = useState<DatasetFile[]>([])
  const [selectedSourceFiles, setSelectedSourceFiles] = useState<string[]>([])
  const [sourceReviewConfirmed, setSourceReviewConfirmed] = useState(false)
  const [acquisitionMessage, setAcquisitionMessage] = useState('')
  const [uploadMessage, setUploadMessage] = useState('')
  const [trainingState, setTrainingState] = useState('Not requested')
  const [modelBackendStatus, setModelBackendStatus] = useState('Not checked')
  const latestSequenceRef = useRef<number[][] | null>(null)
  const sequenceRef = useRef(new SequenceBuffer(initialSettings.sequenceLength))
  const classifierRef = useRef(new GestureClassifier())
  const verifierRef = useRef(new TemporalVerifier({
    confidenceThreshold: initialSettings.confidenceThreshold,
    consecutivePredictions: initialSettings.consecutivePredictions,
    cooldownMilliseconds: 15000,
  }))
  const inferenceRunningRef = useRef(false)
  const lastRecordedEventRef = useRef('')

  useEffect(() => {
    verifierRef.current.updateConfig({
      confidenceThreshold: settings.confidenceThreshold,
      consecutivePredictions: settings.consecutivePredictions,
      cooldownMilliseconds: 15000,
    })
  }, [settings.confidenceThreshold, settings.consecutivePredictions])

  useEffect(() => {
    let cancelled = false
    async function loadModel() {
      if (!MODEL_CONFIG.modelUrl) {
        setModelLoadState('not-loaded')
        return
      }
      setModelLoadState('loading')
      setModelError('')
      try {
        const loaded = await new BrowserModelLoader().loadLayersModel(MODEL_CONFIG.modelUrl)
        if (cancelled) {
          loaded.model.dispose()
          return
        }
        classifierRef.current.setModel(loaded.model, loaded.metadata)
        setModelLoadState('loaded')
      } catch (cause) {
        if (!cancelled) {
          setModelLoadState('error')
          setModelError(cause instanceof Error ? cause.message : 'Model loading failed.')
        }
      }
    }
    void loadModel()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (event.type !== 'confirmed' || !event.gesture || !event.timestamp) return
    const id = `${event.gesture}:${event.timestamp.getTime()}`
    if (lastRecordedEventRef.current === id) return
    lastRecordedEventRef.current = id
    setEvents((current) => [{
      id,
      gesture: event.gesture!,
      confidence: prediction?.confidence ?? 0,
      timestamp: event.timestamp!,
      status: 'Verified',
      resolution: 'Open',
      alertStatus: 'Not sent',
    }, ...current])
  }, [event, prediction])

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
    setHandStatus(leftCount && rightCount ? 'Both hands' : leftCount ? 'Left hand' : rightCount ? 'Right hand' : 'No hands detected')

    const sequence = sequenceRef.current.add(extractFeatureVector(hands))
    setBufferLength(sequenceRef.current.getLength())
    setSequenceStatus(sequence ? 'Sequence ready' : sequenceRef.current.getStatus() === 'waiting' ? 'Waiting for landmarks' : 'Collecting sequence')
    if (!sequence) return

    latestSequenceRef.current = preprocessSequence(sequence)
    if (!classifierRef.current.isLoaded() || inferenceRunningRef.current) return

    inferenceRunningRef.current = true
    setInferenceStatus('Classifying')
    void classifierRef.current.classify(latestSequenceRef.current).then((nextPrediction) => {
      const uncertain = nextPrediction.confidence < settings.confidenceThreshold
      const safePrediction: Prediction = uncertain ? { ...nextPrediction, label: 'Unknown / Uncertain' } : nextPrediction
      setPrediction(safePrediction)
      setEvent(verifierRef.current.verify(safePrediction, Date.now(), true))
    }).catch((cause) => {
      setInferenceStatus(cause instanceof Error ? cause.message : 'Inference failed.')
    }).finally(() => {
      inferenceRunningRef.current = false
      setInferenceStatus('Idle')
    })
  }, [settings.confidenceThreshold])

  const { status: mediapipeStatus, error: mediapipeError } = useHandLandmarker(videoRef, active, settings.maxHands, handleLandmarks)

  const stopCamera = () => {
    stop()
    sequenceRef.current.reset()
    latestSequenceRef.current = null
    setBufferLength(0)
    setSequenceStatus('Waiting for landmarks')
    setHandResult(null)
    setHandStatus('No hands detected')
  }

  const captureSample = () => {
    const sequence = latestSequenceRef.current
    if (!sequence || sequence.length !== 30) {
      setSampleError('Collect a complete 30-frame sequence before saving a sample.')
      return
    }
    if (!participantId.trim() || !consentConfirmed || !signLanguageConfirmed) {
      setSampleError('Enter a participant ID and confirm both consent and ISL label verification.')
      return
    }
    try {
      const sample: DatasetSample = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        gesture: selectedGesture,
        participantId: participantId.trim(),
        source: 'webcam',
        signLanguageConfirmed: true,
        consentConfirmed: true,
        preprocessingVersion: PREPROCESSING_VERSION,
        sequence,
      }
      setSamples(saveDatasetSample(sample))
      setSampleError('')
    } catch (cause) {
      setSampleError(cause instanceof Error ? cause.message : 'Sample could not be saved.')
    }
  }

  const exportSamples = () => {
    if (!samples.length) return
    const blob = new Blob([JSON.stringify({ formatVersion: 1, samples }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'lifesign-manual-samples.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const discoverDatasets = async () => {
    setDiscoveryState('loading')
    setDiscoveryError('')
    try {
      const response = await fetch('/api/datasets/discover?q=Indian%20Sign%20Language')
      if (!response.ok) throw new Error(await responseMessage(response, 'Dataset discovery failed.'))
      const result = await response.json() as { candidates?: DatasetCandidate[] }
      setCandidates(result.candidates ?? [])
      setDiscoveryState('ready')
    } catch (cause) {
      setDiscoveryState('error')
      setDiscoveryError(cause instanceof Error ? cause.message : 'Dataset discovery is unavailable.')
    }
  }

  const uploadVideo = async (file: File | undefined) => {
    if (!file) return
    if (!participantId.trim() || !consentConfirmed || !signLanguageConfirmed) {
      setUploadMessage('Before upload, provide a participant ID and confirm consent and the ISL gesture label.')
      return
    }
    setUploadMessage('Uploading video to the configured local backend...')
    const body = new FormData()
    body.append('file', file)
    try {
      const response = await fetch('/api/datasets/upload', { method: 'POST', body })
      if (!response.ok) throw new Error(await responseMessage(response, 'Video upload failed.'))
      const upload = await response.json() as { upload_id?: string; message?: string }
      if (!upload.upload_id) throw new Error('Backend response did not include a video upload ID.')
      const query = new URLSearchParams({
        gesture: selectedGesture,
        participant_id: participantId.trim(),
        consent_confirmed: 'true',
        sign_language_confirmed: 'true',
      })
      const processing = await fetch(`/api/datasets/process-video/${upload.upload_id}?${query}`, { method: 'POST' })
      if (!processing.ok) throw new Error(await responseMessage(processing, 'Video was received but could not be processed.'))
      const result = await processing.json() as { message?: string }
      setUploadMessage(result.message ?? 'Video processed into a labeled sequence.')
    } catch (cause) {
      setUploadMessage(cause instanceof Error ? cause.message : 'Video upload is unavailable.')
    }
  }

  const importSamples = async (file: File | undefined) => {
    if (!file) return
    try {
      const payload: unknown = JSON.parse(await file.text())
      const response = await fetch('/api/datasets/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) throw new Error(await responseMessage(response, 'Sample import failed.'))
      const result = await response.json() as { message?: string }
      setUploadMessage(result.message ?? 'Sample export imported to the local backend.')
    } catch (cause) {
      setUploadMessage(cause instanceof Error ? cause.message : 'Sample export could not be imported.')
    }
  }

  const reviewDatasetFiles = async (repoId: string) => {
    setReviewingRepo(repoId)
    setSourceFiles([])
    setSelectedSourceFiles([])
    setSourceReviewConfirmed(false)
    setAcquisitionMessage('')
    try {
      const response = await fetch(`/api/datasets/files?repo_id=${encodeURIComponent(repoId)}`)
      if (!response.ok) throw new Error(await responseMessage(response, 'Could not list source files.'))
      const result = await response.json() as { files?: DatasetFile[] }
      setSourceFiles(result.files ?? [])
    } catch (cause) {
      setAcquisitionMessage(cause instanceof Error ? cause.message : 'Source file listing is unavailable.')
    }
  }

  const downloadDatasetFiles = async (repoId: string) => {
    try {
      const response = await fetch('/api/datasets/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repo_id: repoId,
          files: selectedSourceFiles,
          language_reviewed: sourceReviewConfirmed,
          license_reviewed: sourceReviewConfirmed,
        }),
      })
      if (!response.ok) throw new Error(await responseMessage(response, 'Dataset download failed.'))
      const result = await response.json() as { message?: string }
      setAcquisitionMessage(result.message ?? 'Selected files were downloaded with provenance.')
    } catch (cause) {
      setAcquisitionMessage(cause instanceof Error ? cause.message : 'Dataset download is unavailable.')
    }
  }

  const refreshModelStatus = async () => {
    try {
      const response = await fetch('/api/model/status')
      if (!response.ok) throw new Error(await responseMessage(response, 'Could not read model status.'))
      const result = await response.json() as {
        status?: string
        message?: string
        version?: string | null
        model_url?: string | null
        metrics?: EvaluationMetrics | null
        versions?: ModelVersionSummary[]
        training_error?: string | null
      }
      setModelBackendStatus([
        result.message ?? `${result.status ?? 'Unknown'}${result.version ? ` · ${result.version}` : ''}`,
        result.training_error,
      ].filter(Boolean).join(' · '))
      setActiveModelVersion(result.version ?? '')
      setBackendMetrics(result.metrics ?? null)
      setModelVersions(result.versions ?? [])
      if (result.model_url) setActiveModelUrl(result.model_url)
    } catch (cause) {
      setModelBackendStatus(cause instanceof Error ? cause.message : 'Backend status unavailable.')
    }
  }

  const loadBackendModel = async () => {
    try {
      const response = await fetch('/api/model/status')
      if (!response.ok) throw new Error(await responseMessage(response, 'Could not read model status.'))
      const result = await response.json() as {
        model_url?: string | null
        version?: string | null
        metrics?: EvaluationMetrics | null
        versions?: ModelVersionSummary[]
      }
      if (!result.model_url) throw new Error('No exported TensorFlow.js model is available in the backend yet.')
      setModelLoadState('loading')
      const loaded = await new BrowserModelLoader().loadLayersModel(result.model_url)
      classifierRef.current.setModel(loaded.model, loaded.metadata)
      setActiveModelUrl(result.model_url)
      setActiveModelVersion(result.version ?? '')
      setBackendMetrics(result.metrics ?? null)
      setModelVersions(result.versions ?? [])
      setModelError('')
      setModelLoadState('loaded')
    } catch (cause) {
      setModelLoadState('error')
      setModelError(cause instanceof Error ? cause.message : 'Could not load the backend model.')
    }
  }

  const trainModel = async () => {
    setTrainingState('Submitting training request...')
    try {
      const response = await fetch('/api/model/train', { method: 'POST' })
      if (!response.ok) throw new Error(await responseMessage(response, 'Training request failed.'))
      const result = await response.json() as { status?: string; message?: string }
      setTrainingState(result.message ?? result.status ?? 'Training request accepted.')
      for (let attempt = 0; attempt < 150; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 2000))
        const statusResponse = await fetch('/api/model/training-status')
        if (!statusResponse.ok) throw new Error(await responseMessage(statusResponse, 'Could not read training status.'))
        const status = await statusResponse.json() as { status?: string; message?: string; error?: string | null }
        setTrainingState(status.error ? `${status.message ?? 'Training failed.'} ${status.error}` : status.message ?? status.status ?? 'Training in progress.')
        if (status.status === 'ready' || status.status === 'error') break
      }
      await refreshModelStatus()
    } catch (cause) {
      setTrainingState(cause instanceof Error ? cause.message : 'Training service unavailable.')
    }
  }

  const resolveEvent = (id: string) => {
    setEvents((current) => current.map((item) => item.id === id
      ? { ...item, resolution: item.resolution === 'Resolved' ? 'Open' : 'Resolved' }
      : item))
  }

  const cameraTone: StatusTone = active ? 'active' : cameraStatus.state === 'error' ? 'error' : 'idle'
  const mediaTone: StatusTone = mediapipeStatus === 'ready' ? 'ready' : mediapipeStatus === 'error' ? 'error' : mediapipeStatus === 'loading' ? 'active' : 'idle'
  const modelTone: StatusTone = modelLoadState === 'loaded' ? 'ready' : modelLoadState === 'error' ? 'error' : modelLoadState === 'loading' ? 'active' : 'idle'
  const modelStatus = modelLoadState === 'loaded' ? 'Loaded' : modelLoadState === 'loading' ? 'Loading' : modelLoadState === 'error' ? 'Error' : 'Not loaded'
  const pipelineItems = [
    { label: 'Video input', status: cameraStatus.message, tone: cameraTone },
    { label: 'MediaPipe', status: mediapipeStatus, tone: mediaTone },
    { label: 'Hand detection', status: handStatus, tone: (handStatus === 'No hands detected' ? 'waiting' : 'active') as StatusTone },
    { label: 'Feature extraction', status: '126 values / frame', tone: active ? 'ready' as StatusTone : 'idle' as StatusTone },
    { label: 'Preprocessing', status: PREPROCESSING_VERSION, tone: active ? 'ready' as StatusTone : 'idle' as StatusTone },
    { label: 'Sequence buffer', status: `${bufferLength} / 30 frames`, tone: bufferLength === 30 ? 'ready' as StatusTone : 'waiting' as StatusTone },
    { label: 'Browser model', status: modelStatus, tone: modelTone },
    { label: 'Classification', status: inferenceStatus, tone: modelLoadState === 'loaded' ? 'active' as StatusTone : 'idle' as StatusTone },
    { label: 'Temporal verification', status: event.type, tone: event.type === 'confirmed' ? 'error' as StatusTone : event.type === 'pending' ? 'waiting' as StatusTone : 'idle' as StatusTone },
  ]
  const presentClasses = new Set(samples.map((sample) => sample.gesture))
  const missingClasses = GESTURE_CLASSES.filter((gesture) => !presentClasses.has(gesture))
  const operational = active && mediapipeStatus === 'ready' && modelLoadState === 'loaded'
  const heading = pageTitles[view]

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <div className="app-shell">
        <aside className="side-nav">
          <div className="brand-lockup">
            <div className="brand-mark"><ShieldOutlined /></div>
            <div><strong>LifeSign<span>-AI</span></strong><small>Intelligent Emergency Gesture Monitoring</small></div>
          </div>
          <div className="nav-caption">WORKSPACE</div>
          <nav aria-label="Main navigation">
            {navItems.map((item) => (
              <button
                className={`nav-item ${view === item.id ? 'selected' : ''}`}
                key={item.id}
                onClick={() => setView(item.id)}
                type="button"
              >
                {item.icon}<span>{item.label}</span>
                {item.id === 'events' && events.length > 0 && <span className="nav-count">{events.length}</span>}
              </button>
            ))}
          </nav>
          <div className="nav-bottom">
            <div className="privacy-note"><ShieldOutlined /><span><b>Private by design</b><small>Video stays local unless you upload it.</small></span></div>
            <small className="build-label">LOCAL PROTOTYPE · MODEL OPTIONAL</small>
          </div>
        </aside>

        <main className="app-main">
          <AppBar className="top-bar" position="static" elevation={0}>
            <Toolbar className="top-toolbar">
              <div><Typography className="eyebrow">LIFESIGN-AI / WORKSPACE</Typography><Typography className="top-context">Intelligent Emergency Gesture Monitoring</Typography></div>
              <div className="top-status">
                <span className={`health-dot ${operational ? 'ok' : 'attention'}`} />
                <span>{operational ? 'System operational' : 'System needs attention'}</span>
                <Chip size="small" label="Local session" variant="outlined" />
              </div>
            </Toolbar>
          </AppBar>

          <div className="main-content">
            <div className="page-intro"><div><Typography variant="h4">{heading.title}</Typography><Typography color="text.secondary">{heading.subtitle}</Typography></div></div>
            <div className="workspace-grid">
              <section className="primary-column">
                {view === 'overview' && (
                  <OverviewPage
                    active={active}
                    cameraMessage={cameraStatus.message}
                    modelStatus={modelStatus}
                    modelUrl={activeModelUrl}
                    modelError={modelError}
                    operational={operational}
                    samples={samples}
                    missingClasses={missingClasses}
                    events={events}
                    onNavigate={setView}
                  />
                )}
                {view === 'recognition' && (
                  <RecognitionPage
                    prediction={prediction}
                    modelLoaded={modelLoadState === 'loaded'}
                    sequenceStatus={sequenceStatus}
                    bufferLength={bufferLength}
                    handStatus={handStatus}
                    event={event}
                    settings={settings}
                    onCancel={() => setEvent(verifierRef.current.cancel())}
                    pipelineItems={pipelineItems}
                    error={[cameraStatus.state === 'error' ? cameraStatus.message : '', mediapipeError, modelError].filter(Boolean).join(' · ')}
                  />
                )}
                {view === 'dataset' && (
                  <DatasetPage
                    samples={samples}
                    missingClasses={missingClasses}
                    sequenceStatus={sequenceStatus}
                    bufferLength={bufferLength}
                    participantId={participantId}
                    selectedGesture={selectedGesture}
                    consentConfirmed={consentConfirmed}
                    signLanguageConfirmed={signLanguageConfirmed}
                    sampleError={sampleError}
                    discoveryState={discoveryState}
                    discoveryError={discoveryError}
                    candidates={candidates}
                    reviewingRepo={reviewingRepo}
                    sourceFiles={sourceFiles}
                    selectedSourceFiles={selectedSourceFiles}
                    sourceReviewConfirmed={sourceReviewConfirmed}
                    acquisitionMessage={acquisitionMessage}
                    uploadMessage={uploadMessage}
                    onParticipantChange={setParticipantId}
                    onGestureChange={setSelectedGesture}
                    onConsentChange={setConsentConfirmed}
                    onSignLanguageChange={setSignLanguageConfirmed}
                    onCapture={captureSample}
                    onExport={exportSamples}
                    onImport={importSamples}
                    onReviewFiles={reviewDatasetFiles}
                    onSelectSourceFiles={setSelectedSourceFiles}
                    onSourceReviewChange={setSourceReviewConfirmed}
                    onDownloadSource={downloadDatasetFiles}
                    onDiscover={discoverDatasets}
                    onUpload={uploadVideo}
                  />
                )}
                {view === 'model' && (
                  <ModelPage
                    modelStatus={modelStatus}
                    modelError={modelError}
                    modelUrl={activeModelUrl}
                    modelVersion={activeModelVersion}
                    metrics={backendMetrics}
                    versions={modelVersions}
                    backendStatus={modelBackendStatus}
                    trainingState={trainingState}
                    sampleCount={samples.length}
                    onRefresh={refreshModelStatus}
                    onLoadModel={loadBackendModel}
                    onTrain={trainModel}
                  />
                )}
                {view === 'events' && <EventsPage events={events} onResolve={resolveEvent} />}
              </section>

              <aside className="right-column">
                <Paper className="surface camera-card" variant="outlined">
                  <div className="section-heading"><div><Typography variant="subtitle1">Camera feed</Typography><Typography variant="caption" color="text.secondary">Live processing stays in this browser</Typography></div><StatusPill label={active ? 'LIVE' : 'OFFLINE'} tone={active ? 'green' : 'neutral'} /></div>
                  <div className="video-frame"><WebcamPreview ref={videoRef} statusMessage={cameraStatus.message} /><HandLandmarkOverlay video={null} result={handResult} /></div>
                  <CameraControls active={active} onStart={start} onStop={stopCamera} />
                  <div className="camera-footnote"><span className={`health-dot ${active ? 'ok' : ''}`} />{handStatus}<span className="footnote-divider" />{mediapipeStatus === 'ready' ? 'Hand tracking ready' : `MediaPipe ${mediapipeStatus}`}</div>
                </Paper>
                <Paper className="surface" variant="outlined">
                  <div className="section-heading"><div><Typography variant="subtitle1">Recognition settings</Typography><Typography variant="caption" color="text.secondary">Applied to live inference</Typography></div></div>
                  <SettingsPanel values={settings} onChange={setSettings} />
                </Paper>
                {view !== 'recognition' && (
                  <Paper className="surface compact-pipeline" variant="outlined">
                    <div className="section-heading"><Typography variant="subtitle1">Pipeline health</Typography><button className="text-button" onClick={() => setView('recognition')} type="button">View all <OpenInNew fontSize="small" /></button></div>
                    <Stack spacing={1}>
                      {pipelineItems.slice(0, 5).map((item) => (
                        <div className="pipeline-row" key={item.label}><span>{item.label}</span><StatusPill label={item.status} tone={item.tone === 'error' ? 'red' : item.tone === 'ready' || item.tone === 'active' ? 'green' : 'neutral'} /></div>
                      ))}
                    </Stack>
                  </Paper>
                )}
              </aside>
            </div>
            <footer className="app-footer">LifeSign-AI · Prototype for research and evaluation. Not a substitute for emergency services.</footer>
          </div>
        </main>
      </div>
    </ThemeProvider>
  )
}

function OverviewPage(props: {
  active: boolean
  cameraMessage: string
  modelStatus: string
  modelUrl: string | undefined
  modelError: string
  operational: boolean
  samples: DatasetSample[]
  missingClasses: readonly string[]
  events: RecordedEvent[]
  onNavigate: (view: View) => void
}) {
  const { active, cameraMessage, modelStatus, modelUrl, modelError, operational, samples, missingClasses, events, onNavigate } = props
  return (
    <Stack spacing={2}>
      <Paper className="hero-panel" variant="outlined">
        <div className="hero-copy"><span className="hero-kicker">SYSTEM OVERVIEW</span><Typography variant="h5">{operational ? 'Recognition system is ready.' : 'Your workspace is standing by.'}</Typography><Typography color="text.secondary">{operational ? 'Camera, hand tracking, and model inference are available.' : 'Connect a camera and configure a trained model to enable verified recognition.'}</Typography></div>
        <Button variant="contained" startIcon={<PlayArrow />} onClick={() => onNavigate('recognition')}>Open recognition</Button>
      </Paper>
      {(modelError || !active) && <Alert severity={modelError ? 'error' : 'info'}>{modelError || 'Camera is not connected. Start it from the camera panel when you are ready.'}</Alert>}
      <div className="status-grid">
        <StatusCard label="System status" value={operational ? 'Operational' : 'Limited'} hint={operational ? 'All core stages ready' : 'One or more stages unavailable'} tone={operational ? 'green' : 'amber'} />
        <StatusCard label="Camera" value={active ? 'Connected' : 'Disconnected'} hint={cameraMessage} tone={active ? 'green' : 'neutral'} />
        <StatusCard label="Gesture model" value={modelStatus} hint={modelUrl ? 'Model URL available' : 'No model URL configured'} tone={modelStatus === 'Loaded' ? 'green' : 'amber'} />
        <StatusCard label="Manual samples" value={String(samples.length)} hint={`${GESTURE_CLASSES.length - missingClasses.length} of ${GESTURE_CLASSES.length} configured classes represented`} tone="neutral" />
      </div>
      <div className="overview-lower">
        <Paper className="surface" variant="outlined">
          <div className="section-heading"><div><Typography variant="subtitle1">Recognition activity</Typography><Typography variant="caption" color="text.secondary">Verified events recorded in this session</Typography></div><StatusPill label={`${events.length} events`} tone="neutral" /></div>
          {events.length ? <EventRows events={events.slice(0, 4)} /> : <EmptyState title="No verified events yet" body="Confirmed events will appear here after the model meets the configured confidence and repetition thresholds." />}
        </Paper>
        <Paper className="surface readiness-card" variant="outlined">
          <div className="section-heading"><div><Typography variant="subtitle1">Dataset readiness</Typography><Typography variant="caption" color="text.secondary">Browser-local webcam samples</Typography></div><DatasetOutlined color="primary" /></div>
          <Typography className="readiness-count">{samples.length} <small>samples</small></Typography>
          <Typography variant="body2" color="text.secondary">{missingClasses.length ? `${missingClasses.length} configured classes have no samples.` : 'Every configured class has at least one sample.'}</Typography>
          <Button className="inline-action" onClick={() => onNavigate('dataset')}>Open dataset studio <OpenInNew fontSize="small" /></Button>
          <Typography className="subtle-caption">No evaluation metrics are available until a model has been trained and evaluated.</Typography>
        </Paper>
      </div>
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">System stages</Typography><Typography variant="caption" color="text.secondary">Live pipeline state</Typography></div><Button size="small" onClick={() => onNavigate('recognition')}>Inspect pipeline</Button></div>
        <PipelineStatus items={[
          { label: 'Camera', status: cameraMessage, tone: active ? 'active' : 'idle' },
          { label: 'Model', status: modelStatus, tone: modelStatus === 'Loaded' ? 'ready' : 'idle' },
          { label: 'Dataset', status: `${samples.length} local samples`, tone: samples.length ? 'ready' : 'waiting' },
        ]} />
      </Paper>
    </Stack>
  )
}

function RecognitionPage(props: {
  prediction: Prediction | null
  modelLoaded: boolean
  sequenceStatus: string
  bufferLength: number
  handStatus: string
  event: EmergencyEvent
  settings: SettingsValues
  onCancel: () => void
  pipelineItems: { label: string; status: string; tone: StatusTone }[]
  error: string
}) {
  const { prediction, modelLoaded, sequenceStatus, bufferLength, handStatus, event, settings, onCancel, pipelineItems, error } = props
  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      {!modelLoaded && <Alert severity="warning">Model not loaded — inference unavailable. Set <code>VITE_GESTURE_MODEL_URL</code> to a compatible TensorFlow.js LayersModel to enable predictions.</Alert>}
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Current prediction</Typography><Typography variant="caption" color="text.secondary">No prediction is displayed until a model returns one</Typography></div><StatusPill label={modelLoaded ? inferenceStateLabel(sequenceStatus) : 'MODEL UNAVAILABLE'} tone={modelLoaded ? 'green' : 'amber'} /></div>
        <div className="prediction-display"><div><span className="field-label">GESTURE</span><Typography variant="h4">{prediction?.label ?? (modelLoaded ? 'Waiting for sequence' : 'Unavailable')}</Typography></div><div className="prediction-confidence"><span className="field-label">CONFIDENCE</span><Typography variant="h5">{prediction ? `${(prediction.confidence * 100).toFixed(1)}%` : '—'}</Typography></div></div>
        {prediction && <Stack spacing={1} className="probability-list">{GESTURE_CLASSES.map((label, index) => <div key={label} className="probability-row"><span>{label}</span><LinearProgress variant="determinate" value={(prediction.probabilities[index] ?? 0) * 100} /><b>{((prediction.probabilities[index] ?? 0) * 100).toFixed(1)}%</b></div>)}</Stack>}
      </Paper>
      <div className="status-grid status-grid-two">
        <StatusCard label="Hand detection" value={handStatus} hint="MediaPipe live result" tone={handStatus === 'No hands detected' ? 'amber' : 'green'} />
        <StatusCard label="Sequence buffer" value={`${bufferLength} / 30`} hint={sequenceStatus} tone={bufferLength === 30 ? 'green' : 'neutral'} />
        <StatusCard label="Verification" value={event.type === 'confirmed' ? 'Confirmed' : event.type === 'pending' ? 'Pending' : event.type === 'cancelled' ? 'Cancelled' : 'Clear'} hint={`${settings.consecutivePredictions} consecutive predictions · ${(settings.confidenceThreshold * 100).toFixed(0)}% threshold`} tone={event.type === 'confirmed' ? 'red' : event.type === 'pending' ? 'amber' : 'neutral'} />
      </div>
      {(event.type === 'pending' || event.type === 'confirmed') && <Alert severity={event.type === 'confirmed' ? 'error' : 'warning'} action={<Button color="inherit" size="small" onClick={onCancel}>Cancel</Button>}>{event.type === 'confirmed' ? `Verified emergency gesture: ${event.gesture}` : `Verifying ${event.gesture ?? 'gesture'}…`}</Alert>}
      <Paper className="surface" variant="outlined"><div className="section-heading"><div><Typography variant="subtitle1">Recognition pipeline</Typography><Typography variant="caption" color="text.secondary">End-to-end runtime stages and current state</Typography></div></div><PipelineStatus items={pipelineItems} /></Paper>
    </Stack>
  )
}

function DatasetPage(props: {
  samples: DatasetSample[]
  missingClasses: readonly string[]
  sequenceStatus: string
  bufferLength: number
  participantId: string
  selectedGesture: string
  consentConfirmed: boolean
  signLanguageConfirmed: boolean
  sampleError: string
  discoveryState: string
  discoveryError: string
  candidates: DatasetCandidate[]
  reviewingRepo: string
  sourceFiles: DatasetFile[]
  selectedSourceFiles: string[]
  sourceReviewConfirmed: boolean
  acquisitionMessage: string
  uploadMessage: string
  onParticipantChange: (value: string) => void
  onGestureChange: (value: string) => void
  onConsentChange: (value: boolean) => void
  onSignLanguageChange: (value: boolean) => void
  onCapture: () => void
  onExport: () => void
  onImport: (file: File | undefined) => void
  onDiscover: () => void
  onReviewFiles: (repoId: string) => void
  onSelectSourceFiles: (files: string[]) => void
  onSourceReviewChange: (value: boolean) => void
  onDownloadSource: (repoId: string) => void
  onUpload: (file: File | undefined) => void
}) {
  const {
    samples, missingClasses, sequenceStatus, bufferLength, participantId, selectedGesture, consentConfirmed,
    signLanguageConfirmed, sampleError, discoveryState, discoveryError, candidates, reviewingRepo, sourceFiles,
    selectedSourceFiles, sourceReviewConfirmed, acquisitionMessage, uploadMessage,
    onParticipantChange, onGestureChange, onConsentChange, onSignLanguageChange, onCapture, onExport, onImport,
    onDiscover, onReviewFiles, onSelectSourceFiles, onSourceReviewChange, onDownloadSource, onUpload,
  } = props
  const counts = GESTURE_CLASSES.map((gesture) => ({ gesture, count: samples.filter((sample) => sample.gesture === gesture).length }))
  return (
    <Stack spacing={2}>
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Manual webcam collection</Typography><Typography variant="caption" color="text.secondary">Samples are stored only in this browser until exported · {sequenceStatus}</Typography></div><StatusPill label={`${bufferLength} / 30 frames`} tone={bufferLength === 30 ? 'green' : 'neutral'} /></div>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Frame a single signer in the live camera preview, then capture one labeled 30-frame sequence. Confirm the label and participant consent before saving.</Typography>
        <div className="form-grid">
          <TextField size="small" label="Participant ID" value={participantId} onChange={(event) => onParticipantChange(event.target.value)} placeholder="e.g. participant-01" />
          <TextField select size="small" label="Gesture label" value={selectedGesture} onChange={(event) => onGestureChange(event.target.value)}>
            {GESTURE_CLASSES.map((gesture) => <MenuItem value={gesture} key={gesture}>{gesture}</MenuItem>)}
          </TextField>
        </div>
        <div className="attestations">
          <FormControlLabel control={<Checkbox checked={consentConfirmed} onChange={(event) => onConsentChange(event.target.checked)} />} label="I have consent to record and use this participant's sample." />
          <FormControlLabel control={<Checkbox checked={signLanguageConfirmed} onChange={(event) => onSignLanguageChange(event.target.checked)} />} label="I have verified this is the intended ISL gesture label." />
        </div>
        {sampleError && <Alert severity="error" sx={{ mb: 1.5 }}>{sampleError}</Alert>}
        <Button variant="contained" startIcon={<Add />} onClick={onCapture} disabled={bufferLength < 30}>Save labeled sample</Button>
        {bufferLength < 30 && <Typography className="helper-text">Start the camera and wait until all 30 frames are collected.</Typography>}
      </Paper>
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Dataset inventory</Typography><Typography variant="caption" color="text.secondary">Actual browser-local sample counts</Typography></div><div className="inventory-actions"><Button component="label" variant="text">Import export<input hidden type="file" accept="application/json,.json" onChange={(event) => onImport(event.target.files?.[0])} /></Button><Button startIcon={<Download />} onClick={onExport} disabled={!samples.length}>Export JSON</Button></div></div>
        <div className="inventory-summary"><b>{samples.length}</b><span>samples · {missingClasses.length} classes missing samples</span></div>
        <div className="class-distribution">{counts.map(({ gesture, count }) => <div className="class-row" key={gesture}><span>{gesture}</span><div className="class-track"><span style={{ width: `${samples.length ? Math.min(100, count / Math.max(1, ...counts.map((item) => item.count)) * 100) : 0}%` }} /></div><b>{count}</b></div>)}</div>
        {samples.length > 0 && <Typography className="subtle-caption">Every sample includes participant ID, timestamp, consent confirmation, source, and preprocessing version. Use participant IDs for participant-independent splits.</Typography>}
      </Paper>
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Public dataset discovery</Typography><Typography variant="caption" color="text.secondary">Search Hugging Face dataset cards; language/licence metadata may be unverified.</Typography></div><Button variant="outlined" onClick={onDiscover} disabled={discoveryState === 'loading'}>{discoveryState === 'loading' ? 'Searching…' : 'Discover sources'}</Button></div>
        {discoveryState === 'error' && <Alert severity="warning">{discoveryError}</Alert>}
        {discoveryState === 'ready' && candidates.length === 0 && <EmptyState title="No candidate datasets returned" body="No results were returned for this search. This is not evidence that no ISL datasets exist." />}
        {candidates.map((candidate) => <div className="source-card" key={candidate.repo_id}>
          <div className="source-row">
            <div><b>{candidate.name}</b><small>{candidate.repo_id} · {candidate.sign_language} · {candidate.license ?? 'Licence not stated'}</small><small>{candidate.sample_count === null ? 'Sample count unavailable' : `${candidate.sample_count} samples`} · {candidate.file_format ?? 'File format unknown'}</small><small>Gesture classes: {candidate.gesture_classes?.join(', ') ?? 'Not stated'} · exact compatible labels: {candidate.compatible_classes?.join(', ') ?? 'Cannot determine'}</small><small>{candidate.attribution ?? 'Attribution requirements unavailable'}</small></div>
            <div><StatusPill label={candidate.verification_status} tone={candidate.verification_status.toLowerCase() === 'verified' ? 'green' : 'amber'} /><a className="source-link" href={candidate.url} target="_blank" rel="noreferrer">Source <OpenInNew fontSize="small" /></a>{candidate.download_available && <Button size="small" onClick={() => onReviewFiles(candidate.repo_id)}>{reviewingRepo === candidate.repo_id ? 'Refresh file list' : 'Review import'}</Button>}</div>
          </div>
          {reviewingRepo === candidate.repo_id && <div className="source-review">
            <Typography variant="caption" color="text.secondary">Review the source card and licence before selecting files. At most 20 files and 500 MB total can be downloaded.</Typography>
            {sourceFiles.map((file) => <FormControlLabel className="source-file" key={file.path} control={<Checkbox checked={selectedSourceFiles.includes(file.path)} onChange={(event) => {
              const next = event.target.checked
                ? [...selectedSourceFiles, file.path].slice(0, 20)
                : selectedSourceFiles.filter((path) => path !== file.path)
              onSelectSourceFiles(next)
            }} />} label={`${file.path} · ${formatBytes(file.size)}`} />)}
            {!sourceFiles.length && <Typography variant="caption" color="text.secondary">No files listed yet. Resolve the file-listing message or check repository access.</Typography>}
            <FormControlLabel control={<Checkbox checked={sourceReviewConfirmed} onChange={(event) => onSourceReviewChange(event.target.checked)} />} label="I reviewed and accept the dataset's ISL declaration, licence, and attribution requirements." />
            <Button size="small" variant="contained" disabled={!selectedSourceFiles.length || !sourceReviewConfirmed} onClick={() => onDownloadSource(candidate.repo_id)}>Download selected files</Button>
          </div>}
        </div>)}
        {acquisitionMessage && <Alert severity={acquisitionMessage.toLowerCase().includes('failed') || acquisitionMessage.toLowerCase().includes('could not') ? 'warning' : 'info'} sx={{ mt: 1.5 }}>{acquisitionMessage}</Alert>}
        {discoveryState === 'idle' && <EmptyState title="No datasets have been imported" body="Discovery checks public metadata only. It never labels a dataset as ISL based on its name or starts a download without verified metadata and licence review." />}
      </Paper>
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Upload local video dataset</Typography><Typography variant="caption" color="text.secondary">Explicitly selected video is sent only to your configured local backend.</Typography></div><FolderOpenOutlined color="primary" /></div>
        <div className="upload-row"><Button component="label" variant="outlined">Choose video<input hidden type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(event) => onUpload(event.target.files?.[0])} /></Button><Typography variant="caption" color="text.secondary">One configured gesture per clip. Participant ID and both confirmations above are required.</Typography></div>
        {uploadMessage && <Alert severity={uploadMessage.toLowerCase().includes('unavailable') || uploadMessage.toLowerCase().includes('failed') ? 'warning' : 'info'} sx={{ mt: 1.5 }}>{uploadMessage}</Alert>}
      </Paper>
    </Stack>
  )
}

function ModelPage(props: {
  modelStatus: string
  modelError: string
  modelUrl: string | undefined
  modelVersion: string
  metrics: EvaluationMetrics | null
  versions: ModelVersionSummary[]
  backendStatus: string
  trainingState: string
  sampleCount: number
  onRefresh: () => void
  onLoadModel: () => void
  onTrain: () => void
}) {
  const {
    modelStatus, modelError, modelUrl, modelVersion, metrics, versions, backendStatus, trainingState,
    sampleCount, onRefresh, onLoadModel, onTrain,
  } = props
  const weightedMetrics = metrics?.classification_report['weighted avg']
  return (
    <Stack spacing={2}>
      {modelError && <Alert severity="error">{modelError}</Alert>}
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Active browser model</Typography><Typography variant="caption" color="text.secondary">TensorFlow.js LayersModel</Typography></div><StatusPill label={modelStatus} tone={modelStatus === 'Loaded' ? 'green' : modelStatus === 'Error' ? 'red' : 'amber'} /></div>
        <div className="model-detail-grid"><div><span className="field-label">MODEL URL</span><b className="breakable">{modelUrl ?? 'Not configured'}</b></div><div><span className="field-label">ACTIVE VERSION</span><b>{modelVersion || 'Not supplied'}</b></div><div><span className="field-label">INPUT SHAPE</span><b>[batch, 30, 126]</b></div><div><span className="field-label">OUTPUT CLASSES</span><b>{GESTURE_CLASSES.length} configured labels</b></div><div><span className="field-label">PREPROCESSING</span><b>{PREPROCESSING_VERSION}</b></div><div><span className="field-label">TRAINING BASELINE</span><b>LSTM(128) → LSTM(64) → Dense(64) → 8-class softmax</b></div></div>
        <Button size="small" variant="outlined" onClick={onLoadModel}>Load latest backend model</Button>
      </Paper>
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Evaluation metrics</Typography><Typography variant="caption" color="text.secondary">Metrics appear only after an actual held-out evaluation.</Typography></div><FactCheckOutlined color="primary" /></div>
        {metrics ? (
          <>
            <div className="evaluation-grid">
              <StatusCard label="Test accuracy" value={`${(metrics.accuracy * 100).toFixed(2)}%`} hint={`${metrics.test_sample_count} held-out samples`} tone="green" />
              <StatusCard label="Test loss" value={metrics.test_loss.toFixed(4)} hint="Participant-independent test set" tone="neutral" />
              <StatusCard label="Precision" value={percentage(weightedMetrics?.precision)} hint="Weighted average" tone="neutral" />
              <StatusCard label="Recall" value={percentage(weightedMetrics?.recall)} hint="Weighted average" tone="neutral" />
              <StatusCard label="F1-score" value={percentage(weightedMetrics?.['f1-score'])} hint="Weighted average" tone="neutral" />
              <StatusCard label="Test participants" value={String(metrics.test_participant_count)} hint="Held-out participant groups" tone="neutral" />
            </div>
            <div className="training-charts">
              <TrainingChart title="Loss" training={metrics.training_history.loss ?? []} validation={metrics.training_history.val_loss ?? []} />
              <TrainingChart title="Accuracy" training={metrics.training_history.accuracy ?? []} validation={metrics.training_history.val_accuracy ?? []} />
            </div>
            <ConfusionMatrix matrix={metrics.confusion_matrix} />
          </>
        ) : <div className="metrics-unavailable"><span>—</span><div><b>No evaluation report</b><small>Precision, recall, F1, accuracy, loss, and confusion matrix are unavailable until a model is trained and evaluated on participant-independent data.</small></div></div>}
      </Paper>
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Training service</Typography><Typography variant="caption" color="text.secondary">Local FastAPI integration</Typography></div><Button size="small" onClick={onRefresh}>Check status</Button></div>
        <div className="model-detail-grid"><div><span className="field-label">BACKEND STATUS</span><b>{backendStatus}</b></div><div><span className="field-label">LOCAL SAMPLES</span><b>{sampleCount} in this browser</b></div><div><span className="field-label">TRAINING REQUEST</span><b>{trainingState}</b></div></div>
        <Alert severity="info" sx={{ mt: 2 }}>Training uses samples already prepared in the backend. Browser-local samples are not sent automatically; export and import them explicitly.</Alert>
        <Button className="inline-action" startIcon={<ModelTrainingOutlined />} onClick={onTrain}>Request backend training</Button>
      </Paper>
      <Paper className="surface" variant="outlined">
        <div className="section-heading"><div><Typography variant="subtitle1">Model version history</Typography><Typography variant="caption" color="text.secondary">Versions exported by the local training service</Typography></div></div>
        {versions.length ? versions.map((version) => <div className="version-row" key={version.version}><b>{version.version}</b><span>{version.accuracy === null ? 'No evaluation' : `${(version.accuracy * 100).toFixed(2)}% test accuracy`}</span><small>{version.test_sample_count ?? '—'} test samples</small></div>) : <EmptyState title="No model versions recorded" body="Version history will appear when the backend successfully trains and registers a model." />}
      </Paper>
    </Stack>
  )
}

function EventsPage({ events, onResolve }: { events: RecordedEvent[]; onResolve: (id: string) => void }) {
  return (
    <Paper className="surface" variant="outlined">
      <div className="section-heading"><div><Typography variant="subtitle1">Emergency event history</Typography><Typography variant="caption" color="text.secondary">Current browser session only · no external alerts are sent</Typography></div><StatusPill label={`${events.length} verified`} tone={events.length ? 'red' : 'neutral'} /></div>
      {events.length ? <EventRows events={events} onResolve={onResolve} /> : <EmptyState title="No verified emergency events" body="Pending gestures are not counted as emergencies. Events appear here only after consecutive predictions pass the configured confidence threshold." />}
    </Paper>
  )
}

function EventRows({ events, onResolve }: { events: RecordedEvent[]; onResolve?: (id: string) => void }) {
  return <div className="event-list">{events.map((item) => <div className="event-row" key={item.id}><div className="event-icon"><Emergency fontSize="small" /></div><div className="event-info"><b>{item.gesture}</b><small>{item.timestamp.toLocaleString()}</small></div><div className="event-confidence">{(item.confidence * 100).toFixed(1)}%<small>confidence</small></div><div className="event-statuses"><StatusPill label={item.status} tone="red" /><StatusPill label={item.alertStatus} tone="neutral" /><StatusPill label={item.resolution} tone={item.resolution === 'Resolved' ? 'green' : 'amber'} /></div>{onResolve && <Button size="small" onClick={() => onResolve(item.id)}>{item.resolution === 'Resolved' ? 'Reopen' : 'Resolve'}</Button>}</div>)}</div>
}

function StatusCard({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: 'green' | 'amber' | 'red' | 'neutral' }) {
  return <Paper className={`status-card ${tone}`} variant="outlined"><span className="field-label">{label}</span><strong>{value}</strong><small>{hint}</small></Paper>
}

function StatusPill({ label, tone }: { label: string; tone: 'green' | 'amber' | 'red' | 'neutral' }) {
  return <span className={`status-pill ${tone}`}><span />{label}</span>
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return <div className="empty-state"><div className="empty-symbol"><FolderOpenOutlined /></div><b>{title}</b><p>{body}</p></div>
}

function inferenceStateLabel(sequenceStatus: string) {
  return sequenceStatus === 'Sequence ready' ? 'READY' : 'COLLECTING'
}

function percentage(value: number | undefined): string {
  return value === undefined ? '—' : `${(value * 100).toFixed(2)}%`
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function ConfusionMatrix({ matrix }: { matrix: number[][] }) {
  return (
    <div className="confusion-wrap">
      <Typography className="field-label">CONFUSION MATRIX · ROWS ACTUAL / COLUMNS PREDICTED</Typography>
      <div className="confusion-scroll"><table className="confusion-matrix">
        <thead><tr><th>Actual / predicted</th>{GESTURE_CLASSES.map((label) => <th key={label} title={label}>{label.slice(0, 7)}</th>)}</tr></thead>
        <tbody>{matrix.map((row, rowIndex) => <tr key={`row-${rowIndex}`}>
          <th title={GESTURE_CLASSES[rowIndex]}>{GESTURE_CLASSES[rowIndex].slice(0, 7)}</th>
          {row.map((count, columnIndex) => <td className={rowIndex === columnIndex ? 'diagonal' : ''} key={`${rowIndex}-${columnIndex}`}>{count}</td>)}
        </tr>)}</tbody>
      </table></div>
    </div>
  )
}

function TrainingChart({ title, training, validation }: { title: string; training: number[]; validation: number[] }) {
  const allValues = [...training, ...validation]
  if (!allValues.length) return null
  const width = 560
  const height = 145
  const padding = 18
  const minimum = Math.min(...allValues)
  const range = Math.max(...allValues) - minimum || 1
  const pathFor = (values: number[]) => values.map((value, index) => {
    const x = padding + (values.length > 1 ? index / (values.length - 1) : 0) * (width - padding * 2)
    const y = height - padding - ((value - minimum) / range) * (height - padding * 2)
    return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
  }).join(' ')
  return (
    <div className="training-chart">
      <div className="chart-heading"><b>{title}</b><span><i className="chart-train-key" />Train <i className="chart-validation-key" />Validation</span></div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} over training epochs`}>
        <path className="chart-axis" d={`M ${padding} ${padding} V ${height - padding} H ${width - padding}`} />
        {training.length > 0 && <path className="chart-train-line" d={pathFor(training)} />}
        {validation.length > 0 && <path className="chart-validation-line" d={pathFor(validation)} />}
      </svg>
      <small>{training.length} training epochs · range {minimum.toFixed(3)}–{Math.max(...allValues).toFixed(3)}</small>
    </div>
  )
}

async function responseMessage(response: Response, fallback: string): Promise<string> {
  try {
    const result = await response.json() as { detail?: string; message?: string }
    return result.detail ?? result.message ?? fallback
  } catch {
    return fallback
  }
}

function readSampleState(): { samples: DatasetSample[]; error: string } {
  try {
    return { samples: listDatasetSamples(), error: '' }
  } catch (cause) {
    return {
      samples: [],
      error: cause instanceof Error ? cause.message : 'Could not read local samples.',
    }
  }
}
