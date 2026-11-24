export const origin = 'https://embed.diagrams.net';
export const embedURL = origin + '/?embed=1&proto=json&spin=1&noSaveBtn=1&noExitBtn=1&saveAndExit=0';

export function exportSVG({listener, frame, xml, timeout = 25_000}) {
  if (typeof xml !== 'string' || !xml.includes('<mxfile') || xml.length > 64_000)
    return Promise.reject(new Error('Expected a generated draw.io document'));
  return new Promise((resolve, reject) => {
    let phase = 'waiting-init', settled = false, timer;
    function complete(error, data) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      listener.removeEventListener('message', receive);
      if (error) reject(error); else resolve(data);
    }
    function receive(event) {
      if (event.origin !== origin || event.source !== frame || typeof event.data !== 'string' || event.data.length > 10_000_000) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg?.event === 'init' && phase === 'waiting-init') {
        phase = 'waiting-load';
        frame.postMessage(JSON.stringify({action:'load', xml, readOnly:true}), origin);
      } else if (msg?.event === 'load' && phase === 'waiting-load') {
        if (msg.error) return complete(new Error('draw.io could not load the diagram'));
        phase = 'waiting-export';
        frame.postMessage(JSON.stringify({action:'export', format:'svg', embedFonts:false, embedImages:false, theme:'light'}), origin);
      } else if (msg?.event === 'export' && phase === 'waiting-export' && msg?.format === 'svg') {
        if (typeof msg.data !== 'string' || !/^data:image\/svg\+xml(?:;[^,]*)?,/i.test(msg.data))
          return complete(new Error('draw.io did not return SVG data'));
        complete(null, msg.data);
      }
    }
    timer = setTimeout(() => complete(new Error('draw.io export timed out: ' + phase)), timeout);
    listener.addEventListener('message', receive);
  });
}
