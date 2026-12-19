// WebSocket handler par campagne. Path : /_ws/campaign/<campaignId>
// Protege par la couche cyrion-core : cookie de session de notre origine (voir defineCyrionWebSocket).
import { joinRoom, leaveRoom } from '~/server/utils/wsHub'

function extractCampaignId(url: string | undefined): number | null {
  if (!url) return null
  const m = url.match(/_ws\/campaign\/(\d+)/)
  if (!m) return null
  const n = parseInt(m[1])
  return isNaN(n) ? null : n
}

type CampaignPeer = { send: (d: string) => void; close?: () => void; request?: { url?: string }; url?: string }

export default defineCyrionWebSocket<CampaignPeer>({
  authed(peer) {
    const url = peer.request?.url || peer.url || ''
    const campaignId = extractCampaignId(String(url))
    if (!campaignId) {
      try { peer.send(JSON.stringify({ type: 'error', message: 'Invalid campaign id' })) } catch {}
      peer.close?.()
      return
    }
    ;(peer as any)._campaignId = campaignId
    joinRoom(campaignId, peer as any)
    try { peer.send(JSON.stringify({ type: 'hello', campaignId })) } catch {}
  },
  leave(peer) {
    const cid = (peer as any)._campaignId
    if (typeof cid === 'number') leaveRoom(cid, peer as any)
  }
})
