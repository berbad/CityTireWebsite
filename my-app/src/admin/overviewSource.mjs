export async function loadOverview(){
 const {api}=await import('./api.js');
 return api.google();
}
