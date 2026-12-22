import town from './town-data.json' with {type:'json'}

// A row/column lists every intersection in order. Weights are half-hour
// walking ticks, independent of the screen coordinates used by each atlas.
export const gridRoads:typeof town.roads = []
function street(line:string, ...weights:number[]) {
  const nodes = line.split(' ')
  if (nodes.length !== weights.length+1) throw Error('Missing travel cost on '+line)
  weights.forEach((ticks,i)=>{
    const a = nodes[i], b = nodes[i+1]
    const id = [a,b].sort().join(':')
    const kind = town.roads.find(road=>road.id===id)?.kind ?? 'road'
    gridRoads.push({a,b,id,kind,ticks})
  })
}

street('west-nw slum dollar west-ne ring-west',1,2,1,2)
street('west-sw pawn liquor west-se',1,1,1)
street('west-bw west-park west-be',2,1)
street('west-nw west-sw west-bw',2,1)
street('west-ne west-se west-be',2,1)

street('ring-west corner main-campus poutine tavern main-ne',1,1,2,1,1)
street('main-mw threads news main-me',1,2,1)
street('main-sw cinema bank main-se',1,1,1)
street('ring-west main-mw main-sw south-mw',3,1,3)
street('main-ne ring-east main-me main-se south-me',1,2,1,3)
street('ring-east retail-nw',2)

street('south-mw south-market bare south-me',1,5,1)
street('south-sw employment casino south-se industry-corner',2,3,2,2)
street('south-mw south-sw',1)
street('south-me south-se',1)

street('campus-nw gated uni techno hospital campus-ne',1,2,2,1,1)
street('campus-sw library campus-link pizza campus-se',1,1,1,1)
street('campus-bw campus-bottom river-park campus-be',1,4,1)
street('campus-nw campus-sw campus-bw',1,1)
street('campus-ne campus-se campus-be',2,1)
street('campus-link campus-bottom main-campus',1,1)

street('retail-nw wally best dave retail-ne',1,1,1,1)
street('retail-sw tom retail-freight bulk retail-se',1,1,2,2)
street('retail-bw retail-bottom bud retail-be',2,2,1)
street('retail-nw retail-sw retail-bw',2,1)
street('retail-ne retail-se retail-be',2,1)
street('retail-freight retail-bottom industry-upper-west',1,1)

street('industry-upper-west hernias-lumber industry-upper-east',1,3)
street('industry-middle-west cracker-factory industry-middle-east',2,2)
street('industry-corner leaky box-factory industry-lower-east warehouse',1,3,3,2)
street('industry-upper-west industry-middle-west industry-corner',1,1)
street('industry-upper-east industry-middle-east industry-lower-east',3,3)
