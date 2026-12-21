// GitHub Pages fallback for resolvers still pointing at the previous host.
if (/^\/fandango(?:\/(?:movie|theater)\/[a-z0-9-]+)?\/?$/.test(location.pathname)) {
  try {
    const page=await fetch('/projects/fandango/web/index.html')
    if(!page.ok)throw Error('Missing page')
    const doc=new DOMParser().parseFromString(await page.text(),'text/html')
    doc.querySelector('.brand img').src='/projects/fandango/web/logo.svg'
    document.body.replaceChildren(...doc.body.childNodes)
    document.title=doc.title
    await import('/projects/fandango/web/app.js')
  }catch{
    document.body.textContent='Could not load SeatScout. Please reload this page.'
  }
}
