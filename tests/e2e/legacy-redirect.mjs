import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Recreate a held redirect from an earlier client through the current authority.
export async function holdLegacyRedirect(page, destination) {
  const session = await page.request.get('/api/session');
  assert(session.ok());
  const {snapshot} = await session.json();
  const trip = snapshot.player.trip;
  const response = await page.request.post('/api/action',{
    headers:{Origin:new URL(page.url()).origin},
    data:{command:{type:'reviewRedirect',id:randomUUID(),seat:snapshot.seat,week:snapshot.game.week,
      destination,tripId:trip.id,routeRevision:trip.routeRevision ?? 0}},
  });
  assert(response.ok(),await response.text());
  return (await response.json()).snapshot.player.trip.hold;
}
