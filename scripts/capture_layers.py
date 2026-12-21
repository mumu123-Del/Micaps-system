"""Capture local screenshots for human review. Run after npm run build."""
import csv
import subprocess
import time
from pathlib import Path
from tempfile import mkdtemp
from playwright.sync_api import sync_playwright

out = Path(mkdtemp(prefix='micaps-layers-'))
print(out, flush=True)
srv = subprocess.Popen(['node', 'node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3584'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(3)
    if srv.poll() is not None:
        raise RuntimeError('工作台启动失败')
    with sync_playwright() as pw, (out / 'review.csv').open('w', encoding='utf-8-sig', newline='') as report:
        browser = pw.chromium.launch(channel='msedge')
        page = browser.new_page(viewport={'width': 1600, 'height': 960})
        page.goto('http://127.0.0.1:3584/', wait_until='domcontentloaded')
        items = page.locator('input[data-layer-id]')
        items.first.wait_for()
        page.evaluate('document.fonts.ready')
        writer = csv.writer(report)
        writer.writerow(['截图', '图层', '中文名', '提示', '名称截断', '勾选', '人工检查中文/单位', '人工检查绘制/定位', '备注'])
        page.screenshot(path=out / 'default.png')
        for i in range(items.count()):
            box = items.nth(i)
            name = box.get_attribute('aria-label')
            key = box.get_attribute('data-layer-id')
            label = box.locator('..').locator('button').first
            original = box.is_checked()
            box.scroll_into_view_if_needed()
            if not original:
                box.click()
            page.mouse.move(1, 1)
            page.wait_for_timeout(1000)
            shot = f'{i+1:03}.png'
            page.screenshot(path=out / shot)
            writer.writerow([shot, key, name, label.get_attribute('title'), label.evaluate('e=>e.scrollWidth>e.clientWidth'), box.is_checked(), '待核验', '待核验', ''])
            report.flush()
            if not original and box.is_checked():
                box.click()
        browser.close()
finally:
    srv.terminate()
    srv.wait()
