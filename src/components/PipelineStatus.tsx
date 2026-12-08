import { Chip, Grid, Paper, Typography } from '@mui/material'

export type StatusTone = 'idle' | 'active' | 'ready' | 'error' | 'waiting'

interface ItemProps {
  label: string
  status: string
  tone: StatusTone
}

const colors: Record<StatusTone, string> = {
  idle: '#64748b', active: '#2563eb', ready: '#0f766e', error: '#dc2626', waiting: '#d97706',
}

export function PipelineStatus({ items }: { items: ItemProps[] }) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>Pipeline status</Typography>
      <Grid container spacing={1}>
        {items.map((item) => (
          <Grid key={item.label} size={{ xs: 12, sm: 6, md: 4 }}>
            <Typography variant="caption" color="text.secondary">{item.label}</Typography>
            <Chip label={item.status} size="small" sx={{ ml: 1, color: '#fff', bgcolor: colors[item.tone] }} />
          </Grid>
        ))}
      </Grid>
    </Paper>
  )
}
