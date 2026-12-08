import http, { unwrap } from './http'
import type { VirtualTourAccessVO } from '@/types/virtualTour'

export const virtualTourApi = {
  getAccess: (spotId: number) =>
    unwrap<VirtualTourAccessVO>(http.get(`/spots/${spotId}/virtual-tour/access`))
}
