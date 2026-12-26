"""Offline smoke test of the export sheet with Chromium and Python Playwright.

Run from the repository root with python3 tests/export_browser.py.
Set FLOWCUT_CHROMIUM to use an existing Chrome executable.
"""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


def exercise(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**/*", lambda route: route.abort())
    # Only the OS dialogs are mocked. No real files leave the browser.
    page.add_init_script("""
      Element.prototype.requestFullscreen=undefined;
      window.shared=[];
      Object.defineProperty(navigator,'canShare',{value:({files})=>files.length===1});
      Object.defineProperty(navigator,'share',{value:async({files})=>{
        shared.push(files[0]);
        if(window.cancelShare)throw new DOMException('Cancel','AbortError');
      }});
      window.showSaveFilePicker=async()=>({
        name:'test.mp4',createWritable:async()=>({
          write:async file=>{window.written=file},
          close:async()=>{window.saved=true}
        })
      });
    """)
    page.goto(url)
    page.evaluate("""async()=>{
      const still=document.createElement('canvas');
      const blob=await new Promise(resolve=>still.toBlob(resolve));
      await importFiles([new File([blob],'test.png',{type:'image/png'})]);
      current().end=1.5;
      ui();
    }""")
    page.wait_for_selector("#mtRail .mt-block")
    assert page.locator("#mtRail .mt-row").count() == 4
    page.tap("#mtMore")
    box = page.locator("#mtArea").bounding_box()
    page.touchscreen.tap(box["x"] + box["width"] / 2 + 80, box["y"] + 10)
    page.wait_for_function('Math.abs(scrubPosition - .5) < .02')
    page.tap('#mtKeys [aria-label="Pôvodný zvuk"]')
    assert not page.locator("#mtVolume").is_visible()  # still photo
    page.tap('#mtKeys [aria-label="Video"]')
    page.click("#previewExpand")
    assert page.locator("#screenViewer[open] #canvas").is_visible()
    page.click("#screenPlay")
    page.wait_for_function('playing && $("screenSeek").value>0')
    page.click("#screenExit")
    assert page.evaluate('!playing && canvas.closest(".stage")!==null')

    page.click("#export")
    page.locator("#motionDestinations label").last.click()
    # Simulate the iOS file error, first with a lost source and then
    # with a readable file but an unavailable encoder.
    page.evaluate("""()=>{
      window.oldLoader=loadPrecision;
      loadPrecision=async()=>{throw new DOMException('The object can not be found here.','NotFoundError')};
      current().file.slice=()=>{throw Error('offline')};
    }""")
    page.click("#motionGallery")
    page.wait_for_selector("#recoverMedia")
    assert "test.png" in page.inner_text("#motionExportStatus")
    page.evaluate("""async()=>{
      const photo=document.createElement('canvas');
      photo.width=120;photo.height=80;
      photo.getContext('2d').fillRect(0,0,20,20);
      const blob=await new Promise(resolve=>photo.toBlob(resolve));
      const dt=new DataTransfer();
      dt.items.add(new File([blob],'nahradna-fotka.png',{type:blob.type}));
      $('recoverInput').files=dt.files;
      return $('recoverInput').onchange({target:$('recoverInput')});
    }""")
    assert page.evaluate('current().end===1.5 && current().file.name==="nahradna-fotka.png" && !missingSource')
    assert page.evaluate('async()=> (await store("readonly",s=>s.get("draft:"+cineProjectId))).clips[0].file.name==="nahradna-fotka.png"')
    page.click("#motionGallery")
    page.click("#recoverExport")
    assert page.evaluate('$("qualityEngine").value==="realtime"')
    page.evaluate('()=>{loadPrecision=window.oldLoader}')
    page.wait_for_function("""()=>{
      if(!motionEncoding || !$('motionProgress').value || $('motionCancel').disabled)return false;
      $('motionCancel').click();return true;
    }""")
    page.wait_for_function("!motionEncoding")
    assert page.evaluate('!motionReadyFile && motionExport.dataset.phase==="setup"')

    page.click("#motionGallery")
    page.wait_for_function('$("motionProgress").value>0 && $("motionProgress").value<100')
    assert "%" in page.inner_text("#motionPercent")
    page.wait_for_function("!motionEncoding")
    assert page.evaluate('finishedSaved && motionReadyFile.size>0 && $("motionProgress").value===100')
    assert page.locator("#motionShareNow.primary").is_visible()
    page.click("#motionShareNow")
    assert page.evaluate("shared[0]===motionReadyFile")
    page.evaluate("window.cancelShare=true")
    page.click("#motionShareNow")
    assert "zrušený" in page.inner_text("#motionExportStatus")
    page.click("#saveToFiles")
    assert page.evaluate("saved && written===motionReadyFile")
    page.click("#finishedExpand")
    assert page.locator("#screenViewer[open] video").is_visible()
    page.click("#screenExit")
    page.click("#motionExportClose")
    page.reload()
    page.click("#finishedOpen")
    page.wait_for_selector("#finishedList video")
    assert page.locator("#finishedList video").count() == 1
    assert not errors, errors


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=Path(__file__).resolve().parents[1])
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(executable_path=os.getenv("FLOWCUT_CHROMIUM"))
            tab = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True,
                                   is_mobile=True, service_workers="block")
            exercise(tab, f"http://127.0.0.1:{server.server_port}/")
            browser.close()
            print("Export, playback and storage checks passed.")
        finally:
            server.shutdown()
