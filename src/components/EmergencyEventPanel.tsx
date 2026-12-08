import { Cancel, CheckCircle, Schedule, Shield } from '@mui/icons-material'
import { Button, Paper, Stack, Typography } from '@mui/material'
import type { EmergencyEvent } from '../types/gesture'

interface Props {
  event: EmergencyEvent
  onCancel: () => void
}

export function EmergencyEventPanel({ event, onCancel }: Props) {
  const icon = event.type === 'confirmed' ? <CheckCircle color="error" /> : event.type === 'pending' ? <Schedule color="warning" /> : event.type === 'cancelled' ? <Cancel color="action" /> : <Shield color="success" />
  const title = event.type === 'confirmed' ? 'Confirmed emergency' : event.type === 'pending' ? 'Pending verification' : event.type === 'cancelled' ? 'Event cancelled' : 'No emergency detected'

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>Emergency event</Typography>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        {icon}
        <BoxDetails event={event} title={title} />
        {(event.type === 'pending' || event.type === 'confirmed') && <Button size="small" color="inherit" onClick={onCancel}>Cancel</Button>}
      </Stack>
    </Paper>
  )
}

function BoxDetails({ event, title }: { event: EmergencyEvent; title: string }) {
  return (
    <Stack sx={{ flex: 1 }}>
      <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
      {event.gesture && <Typography variant="caption">Type: {event.gesture}</Typography>}
      {event.timestamp && <Typography variant="caption" color="text.secondary">Time: {event.timestamp.toLocaleTimeString()}</Typography>}
    </Stack>
  )
}
