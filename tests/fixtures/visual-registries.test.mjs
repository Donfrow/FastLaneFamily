import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {inflateSync} from 'node:zlib'
import {apply,catalog,createMatch,projectPlayer} from '../../packages/game-core/index.ts'
import {deliveryPhones} from '../../packages/game-core/delivery.ts'
import {costumeByKey,threadsCostumes} from '../../packages/game-core/retail.ts'

const root = new URL('../../',import.meta.url)
const read = (path) => readFileSync(new URL(path,root))
const frozen = JSON.parse(read('tests/fixtures/v1-registry.json'))
const sourceHashes = new Map(frozen.assetChecks.map(({path,sha256})=>[path,sha256]))
const costumes = new Map(frozen.costumes.map(item=>[item.id,item]))
const checksum = (bytes) => createHash('sha256').update(bytes).digest('hex')

function paeth(left,up,diagonal) {
  const prediction = left+up-diagonal
  const leftError = Math.abs(prediction-left)
  const upError = Math.abs(prediction-up)
  const diagonalError = Math.abs(prediction-diagonal)
  if (leftError <= upError && leftError <= diagonalError) return left
  return upError <= diagonalError ? up : diagonal
}

function inspectAlpha(bytes,key) {
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a',key)
  assert.equal(bytes.toString('ascii',12,16),'IHDR',key)
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  assert.deepEqual([width,height],[192,128],key)
  assert.deepEqual([...bytes.subarray(24,29)],[8,6,0,0,0],key)
  const compressed = []
  for (let position=8; position<bytes.length;) {
    const length = bytes.readUInt32BE(position)
    const start = position+8
    if (bytes.toString('ascii',position+4,start) === 'IDAT') compressed.push(bytes.subarray(start,start+length))
    position += length+12
  }
  const pixels = inflateSync(Buffer.concat(compressed))
  const stride = width*4+1
  assert.equal(pixels.length,stride*height,key)

  // In noninterlaced RGBA, each PNG filter references the same channel of neighboring pixels.
  const priorRow = new Uint8Array(width)
  let visible = 0
  let opaque = 0
  let leftEdge = width
  let rightEdge = -1
  let topEdge = height
  let bottomEdge = -1
  for (let y=0; y<height; y++) {
    const start = y*stride
    const filter = pixels[start]
    assert(filter <= 4,key)
    let left = 0
    let diagonal = 0
    for (let x=0; x<width; x++) {
      const up = priorRow[x]
      let delta = 0
      switch (filter) {
        case 1: delta = left; break
        case 2: delta = up; break
        case 3: delta = (left+up) >> 1; break
        case 4: delta = paeth(left,up,diagonal); break
      }
      const alpha = (pixels[start+4+x*4]+delta)&255
      priorRow[x] = alpha
      diagonal = up
      left = alpha
      if (!alpha) continue
      visible++
      if (alpha === 255) opaque++
      if (x < leftEdge) leftEdge = x
      if (x > rightEdge) rightEdge = x
      if (y < topEdge) topEdge = y
      if (y > bottomEdge) bottomEdge = y
    }
  }
  assert(visible > 0 && visible < width*height,key)
  assert(leftEdge > 0 && topEdge > 0 && rightEdge < width-1 && bottomEdge < height-1,key)
  return opaque
}

function assertProduct(item,source,key) {
  assert(item,key)
  assert.equal(item.name,source.name,key)
  assert.equal(item.price,Math.round(source.price*100),key)
  if (source.kind === 'phone') return
  assert.equal(item.kind,source.kind,key)
  assert.equal(item.category,source.category,key)
  assert.equal(item.artPath,source.artPath,key)
}

test('frozen retail offers keep their storefront SKU, exact original PNG and transparent bounds', ()=>{
  const offers = [...frozen.storeItems,...frozen.costumes.map(item=>({...item,venue:'threads'}))]
  const storefronts = new Map([...new Set(offers.map(item=>item.venue))].map(venue=>{
    const products = [...catalog(venue),...deliveryPhones.filter(phone=>phone.venues.includes(venue))]
    assert.equal(new Set(products.map(({id})=>id)).size,products.length,venue+' active catalog')
    return [venue,new Map(products.map(item=>[item.id,item]))]
  }))
  const skuKeys = new Set()
  const artPaths = new Set()
  let translucentOnly = 0
  for (const item of offers) {
    const {venue,id,kind,artPath} = item
    const key = venue+'/'+id
    assert(!skuKeys.has(key),key)
    skuKeys.add(key)
    assert(!artPaths.has(artPath),key)
    artPaths.add(artPath)
    assert(artPath.startsWith('./location-art/') && artPath.endsWith('/'+id+'.png'),key)

    const path = artPath.slice(2)
    const source = read('reference/v1/'+path)
    const referenceHash = sourceHashes.get(path)
    assert.equal(checksum(source),referenceHash,key)
    const art = read('assets/graphics/retail/'+path.slice('location-art/'.length))
    assert(art.equals(source),key)
    if (inspectAlpha(art,key) === 0) translucentOnly++

    if (kind === 'phone') {
      // Storefront phones are displayed from a dedicated venue-specific copy of the same V1 image.
      assertProduct(storefronts.get(venue)?.get(id),item,key)
      assert(read('assets/graphics/phones/'+key+'.png').equals(source),key)
    } else {
      assertProduct(costumeByKey(id) ?? storefronts.get(venue)?.get(id),item,key)
    }
  }
  assert.equal(skuKeys.size,155)
  // Some original art is translucent through the silhouette, including all twenty Threads costumes.
  assert.equal(translucentOnly,60)
})

test('shared SKU names preserve distinct V1 artwork at every storefront', ()=>{
  for (const [id,venues] of [
    ['cbc-newspaper',['corner','wally','south-market']],
    ['budget-cell-phone',['wally','best']],
    ['cell-phone',['wally','best']],
  ]) {
    const offers = frozen.storeItems.filter(item=>item.id === id)
    assert.deepEqual(offers.map(({venue})=>venue).sort(),venues.sort())
    const hashes = offers.map(({artPath})=>sourceHashes.get(artPath.slice(2)))
    assert.equal(new Set(hashes).size,venues.length,id)
  }
})

test('Threads seeded rotations cover all 20 costumes and never repeat a complete stock in consecutive weeks', ()=>{
  assert.equal(costumes.size,20)
  for (const seed of [1,42,7331]) {
    for (const seat of [1,2,3]) {
      const found = new Set()
      let previous
      for (let week=1; week<=64; week++) {
        const key = `seed ${seed}, seat ${seat}, week ${week}`
        const stock = threadsCostumes(seed,seat,week)
        assert.deepEqual(stock,threadsCostumes(seed,seat,week),key)
        assert([2,3].includes(stock.length),key)
        const ids = stock.map(({id})=>id)
        assert.equal(new Set(ids).size,stock.length,key)
        const group = ids.toSorted().join(',')
        assert.notEqual(group,previous,key)
        previous = group
        for (const item of stock) {
          assertProduct(item,costumes.get(item.id),key+' '+item.id)
          found.add(item.id)
        }
      }
      assert.deepEqual([...found].sort(),[...costumes.keys()].sort(),`seed ${seed}, seat ${seat}`)
    }
  }
})

test('Threads live purchase quotes reject an out-of-stock costume without taking cash', ()=>{
  let state = createMatch({names:['Costume buyer'],mode:'local',seed:42})
  const ready = apply(state,{id:'ready',week:1,seat:1,type:'ready'},0)
  assert(ready.receipt.ok)
  state = ready.state
  state.seats[0].location = 'threads'
  const buyer = projectPlayer(state,1)
  const stock = buyer.shop.filter(item=>costumes.has(item.id))
  assert.deepEqual(stock.map(({id})=>id),threadsCostumes(42,1,1).map(({id})=>id))
  const missing = [...costumes.keys()].find(id=>!stock.some(item=>item.id === id))
  assert(missing)
  const failed = apply(state,{id:'missing-costume',week:1,seat:1,type:'buy',item:missing,quoteVersion:buyer.version},1)
  assert.equal(failed.receipt.ok,false)
  assert.equal(projectPlayer(failed.state,1).cash,buyer.cash)
  const selected = stock[0]
  const bought = apply(state,{id:'listed-costume',week:1,seat:1,type:'buy',item:selected.id,quoteVersion:buyer.version},1)
  assert(bought.receipt.ok)
  assert.equal(bought.receipt.amount,selected.price)
  assert.equal(projectPlayer(bought.state,1).retail.gear.find(({item})=>item.id === selected.id).count,1)
})
