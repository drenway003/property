export const website='https://book.staginternational.co';
export const sampleId=(id:string)=>/^22222222-2222-4222-8222-22222222220[1-6]$/.test(id);
export function visibleListing(row:{id:string}){
  return !sampleId(row.id)||process.env.PB_DEMO_LOGIN==='true'||process.env.NODE_ENV!=='production'||process.env.PB_TEST_ENVIRONMENT==='true';
}
