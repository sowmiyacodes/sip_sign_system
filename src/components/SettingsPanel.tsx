import { Divider, MenuItem, Stack, TextField, Typography } from '@mui/material'

export interface SettingsValues {
  width: number
  height: number
  maxHands: number
  sequenceLength: number
  confidenceThreshold: number
  consecutivePredictions: number
}

interface Props {
  values: SettingsValues
  onChange: (values: SettingsValues) => void
}

export function SettingsPanel({ values, onChange }: Props) {
  const set = (field: keyof SettingsValues, value: number) => onChange({ ...values, [field]: value })
  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2">Settings</Typography>
      <Divider />
      <TextField select size="small" label="Camera resolution" value={`${values.width}x${values.height}`} onChange={(event) => {
        const [width, height] = event.target.value.split('x').map(Number)
        onChange({ ...values, width, height })
      }}>
        <MenuItem value="1280x720">1280 x 720</MenuItem>
        <MenuItem value="960x540">960 x 540</MenuItem>
        <MenuItem value="640x480">640 x 480</MenuItem>
      </TextField>
      <TextField select size="small" label="Maximum hands" value={values.maxHands} onChange={(event) => set('maxHands', Number(event.target.value))}>
        <MenuItem value={1}>One hand</MenuItem><MenuItem value={2}>Two hands</MenuItem>
      </TextField>
      <TextField type="number" size="small" label="Sequence length" value={values.sequenceLength} slotProps={{ htmlInput: { min: 2, max: 120 } }} onChange={(event) => set('sequenceLength', Number(event.target.value))} />
      <TextField type="number" size="small" label="Confidence threshold" value={values.confidenceThreshold} slotProps={{ htmlInput: { min: 0, max: 1, step: 0.05 } }} onChange={(event) => set('confidenceThreshold', Number(event.target.value))} />
      <TextField type="number" size="small" label="Consecutive predictions" value={values.consecutivePredictions} slotProps={{ htmlInput: { min: 1, max: 20 } }} onChange={(event) => set('consecutivePredictions', Number(event.target.value))} />
    </Stack>
  )
}
