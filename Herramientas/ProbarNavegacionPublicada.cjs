const {chromium,expect}=require('../SistemaHotelero.Movil/node_modules/@playwright/test');
const fs=require('node:fs');
const origin='https://sistemahotelero-d8699.web.app';

/** Verifica clics reales en versiones actual/anterior y recuperación de un módulo interrumpido. */
async function main(){
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  for(const mode of ['actual','anterior','movil']){
   const context=await browser.newContext({viewport:mode==='movil'?{width:390,height:844}:{width:1440,height:960}});
   const page=await context.newPage();const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   if(mode==='anterior'){
    const html=fs.readFileSync('artifacts/publicacion/20261214-211738/web/index.html','utf8');
    await page.route(origin+'/visitar',r=>r.fulfill({status:200,contentType:'text/html',body:html}));
   }
   await page.goto(origin+'/visitar');
   await expect(page.locator('app-layout')).toBeVisible();
   for(let i=0;i<3;i++){
    if(mode==='movil')await page.locator('.menu-toggle').click();
    await page.locator('nav a[href="/visitar/habitaciones"]').click();
    await expect(page).toHaveURL(origin+'/visitar/habitaciones');
    await expect(page.locator('app-reservar')).toBeVisible();
    if(mode==='movil')await page.locator('.menu-toggle').click();
    await page.locator('nav a[href="/visitar/mis-reservaciones"]').click();
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
    await expect(page.locator('app-login')).toBeVisible();
    await page.locator('a.brand[href="/visitar"]').click();
    await expect(page).toHaveURL(origin+'/visitar');
    await expect(page.locator('.sign-in-link')).toBeVisible();
    await page.locator('.sign-in-link').click();
    await expect(page).toHaveURL(origin+'/login');
    await page.locator('a.brand[href="/visitar"]').click();
    await expect(page.locator('app-layout')).toBeVisible();
   }
   if(errors.length)throw Error(mode+': '+errors.join(';'));
   console.log(mode+': 3 ciclos de habitaciones, reservaciones, login e inicio OK');
   await context.close();
  }
  const context=await browser.newContext();const page=await context.newPage();
  await page.goto(origin+'/visitar');await expect(page.locator('app-layout')).toBeVisible();
  await page.route('**/chunk-*.js',r=>r.abort());
  await page.locator('nav a[href="/visitar/habitaciones"]').click();
  await expect(page.locator('.navigation-error')).toBeVisible();
  await page.unroute('**/chunk-*.js');
  await page.getByRole('button',{name:'Volver a abrir la página'}).click();
  await expect(page.locator('app-reservar')).toBeVisible();
  await expect(page.locator('.navigation-error')).toHaveCount(0);
  console.log('Descarga interrumpida: aviso y recuperación completa OK');
  await context.close();
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
