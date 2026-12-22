import assert from 'node:assert/strict';
const calls=[];
globalThis.fetch=async(url)=>{calls.push({url:String(url),t:Date.now()});
  const u=new URL(url);
  const body=u.pathname==='/search'?[{lat:'12.6208',lon:'80.1945',display_name:'Mahabalipuram, Tamil Nadu, India'}]:{display_name:'ECR, Chennai, India'};
  return {ok:true,json:async()=>body};};
const {searchAddress,reverseGeocode}=await import('./geocode.service.js');
const {isValidCoordinate,TILE_PROVIDERS}=await import('../components/map/mapConfig.js');

// search: parses numbers, encodes the query, hits Nominatim, sends NO api key
const hit=await searchAddress('Mahabalipuram & ECR');
assert.deepEqual([hit.lat,hit.lng],[12.6208,80.1945]);
assert.ok(calls[0].url.startsWith('https://nominatim.openstreetmap.org/search?'));
assert.ok(calls[0].url.includes('q=Mahabalipuram+%26+ECR'));
assert.ok(!/key=/.test(calls[0].url));
// cache: same query = no second request
await searchAddress('mahabalipuram & ecr'); assert.equal(calls.length,1);
// too short / empty never hit the network
assert.equal(await searchAddress('ab'),null); assert.equal(await searchAddress(null),null); assert.equal(calls.length,1);
// throttle: two different lookups are >= ~1.1s apart (Nominatim policy is 1 req/s)
const [a,b]=await Promise.all([reverseGeocode(12.6,80.19),reverseGeocode(12.7,80.2)]);
assert.equal(a,'ECR, Chennai, India');
assert.ok(calls[2].t-calls[1].t>=1000,'gap '+(calls[2].t-calls[1].t));
// bad coordinates
assert.equal(await reverseGeocode('x',1),null);
// coordinate validation: 0,0 / NaN / out of range are rejected (these used to be pinned in the ocean)
assert.equal(isValidCoordinate(0,0),false); assert.equal(isValidCoordinate(undefined,80),false);
assert.equal(isValidCoordinate(95,10),false); assert.equal(isValidCoordinate('12.9','80.2'),true);
// providers: no provider URL needs a key
assert.ok(TILE_PROVIDERS.length>=3 && TILE_PROVIDERS.every(p=>!/key|token/i.test(p.url)));
console.log('GEOCODER + MAP CONFIG TESTS PASSED (',calls.length,'network calls, 0 keys )');
