// BROWSER=chromium (default) | chrome | msedge | firefox | webkit. CHROMIUM_PATH points at another Chromium. HEADED=1 shows the window.
import * as pw from 'playwright-core';
export const NAME=process.env.BROWSER||'chromium',FILES=!/firefox|webkit/.test(NAME);
export const launch=()=>{const o={headless:!process.env.HEADED,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{})};
  if(/^(chrome|msedge)$/.test(NAME))return pw.chromium.launch({...o,channel:NAME});return pw[NAME].launch(o)};
