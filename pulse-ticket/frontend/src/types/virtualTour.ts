export interface VirtualTourHotspotVO {
  id: string
  title: string
  subtitle: string
  era: string
  description: string
  markerX: number
  markerY: number
  markerZ: number
  standX: number
  standZ: number
  lookAtX: number
  lookAtY: number
  lookAtZ: number
}

export interface VirtualTourAccessVO {
  spotId: number
  spotCode: string
  spotName: string
  sceneCode: string
  sceneTitle: string
  sceneSubtitle: string
  accessMode: 'TICKET_HOLDER' | 'ADMIN_PREVIEW'
  ticketCode?: string | null
  visitorName?: string | null
  playDate?: string | null
  timeSlotLabel?: string | null
  customModelUrl?: string | null
  hotspots: VirtualTourHotspotVO[]
}
