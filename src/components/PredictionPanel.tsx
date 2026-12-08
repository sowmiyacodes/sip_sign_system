import { Box, LinearProgress, Paper, Stack, Typography } from '@mui/material'
import { GESTURE_CLASSES } from '../config/gestureClasses'
import type { Prediction } from '../types/gesture'

interface Props {
  prediction: Prediction | null
  sequenceReady: boolean
  modelLoaded: boolean
  verificationStatus: string
}

export function PredictionPanel({ prediction, sequenceReady, modelLoaded, verificationStatus }: Props) {
  return (
    <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
      <Typography variant="subtitle2">Live recognition</Typography>
      {modelLoaded ? (
        <Stack spacing={1.5} sx={{ mt: 2 }}>
          <Box>
            <Typography variant="caption" color="text.secondary">Current gesture</Typography>
            <Typography variant="h5">{prediction?.label ?? 'Waiting for sequence'}</Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary">Confidence</Typography>
            <Typography variant="h6">{prediction ? `${(prediction.confidence * 100).toFixed(1)}%` : '--'}</Typography>
          </Box>
          {GESTURE_CLASSES.map((label, index) => (
            <Box key={label}>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography variant="caption">{label}</Typography><Typography variant="caption">{prediction ? `${((prediction.probabilities[index] ?? 0) * 100).toFixed(1)}%` : '--'}</Typography></Stack>
              <LinearProgress variant="determinate" value={prediction ? (prediction.probabilities[index] ?? 0) * 100 : 0} sx={{ height: 5, borderRadius: 1 }} />
            </Box>
          ))}
        </Stack>
      ) : (
        <Typography sx={{ mt: 2, color: 'warning.main', fontWeight: 700 }}>Model not loaded — inference unavailable.</Typography>
      )}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
        Sequence: {sequenceReady ? 'Ready' : 'Collecting'} · Verification: {verificationStatus}
      </Typography>
    </Paper>
  )
}
