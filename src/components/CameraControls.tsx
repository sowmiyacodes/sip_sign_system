import { Button, Stack } from '@mui/material'
import { PlayArrow, Stop } from '@mui/icons-material'

interface Props {
  active: boolean
  onStart: () => void
  onStop: () => void
}

export function CameraControls({ active, onStart, onStop }: Props) {
  return (
    <Stack direction="row" spacing={1}>
      <Button variant="contained" startIcon={<PlayArrow />} onClick={onStart} disabled={active}>Start camera</Button>
      <Button variant="outlined" color="inherit" startIcon={<Stop />} onClick={onStop} disabled={!active}>Stop camera</Button>
    </Stack>
  )
}
