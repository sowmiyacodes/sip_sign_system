import { forwardRef } from 'react'
import { Box, Chip } from '@mui/material'

interface Props {
  statusMessage: string
}

export const WebcamPreview = forwardRef<HTMLVideoElement, Props>(function WebcamPreview({ statusMessage }, ref) {
  return (
    <Box sx={{ position: 'relative', aspectRatio: '16 / 9', bgcolor: '#111827', overflow: 'hidden', borderRadius: 1 }}>
      <video ref={ref} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      <Chip
        size="small"
        label={statusMessage}
        sx={{ position: 'absolute', left: 12, bottom: 12, bgcolor: 'rgba(15,23,42,.88)', color: 'white' }}
      />
    </Box>
  )
})
