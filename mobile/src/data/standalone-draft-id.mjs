const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const valid=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
export function standaloneDraftId(userId,requestId,uuidV5){
 if(!valid(userId)||!valid(requestId)||typeof uuidV5!=='function')throw TypeError('A fixed owner, request UUID and UUIDv5 adapter are required.');
 const id=uuidV5(`homeofferflow:standalone-draft:v1:${userId.toLowerCase()}:${requestId.toLowerCase()}`,'6ba7b811-9dad-11d1-80b4-00c04fd430c8');
 if(!valid(id))throw TypeError('The request identity could not be confirmed.');
 return id;
}
