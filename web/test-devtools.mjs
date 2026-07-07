import puppeteer from 'puppeteer';

(async () => {
  console.log("Launching browser...");
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      errors.push(`[${msg.type()}] ${msg.text()}`);
    }
  });
  page.on('pageerror', err => {
    errors.push(`[PAGE ERROR] ${err.toString()}`);
  });
  
  console.log("Navigating to http://localhost:4173 ...");
  await page.goto('http://localhost:4173', { waitUntil: 'networkidle0' });
  
  console.log("Waiting 4 seconds for CFR iterations and DAG/table animations...");
  await new Promise(r => setTimeout(r, 4000));
  
  console.log("Taking screenshot (demo-verify.png)...");
  await page.screenshot({ path: 'demo-verify.png', fullPage: true });
  
  if (errors.length > 0) {
    console.error("FAIL: Found console errors or warnings:");
    errors.forEach(e => console.error(e));
    process.exit(1);
  } else {
    console.log("PASS: Clean console! No errors or warnings.");
  }
  
  await browser.close();
})();
