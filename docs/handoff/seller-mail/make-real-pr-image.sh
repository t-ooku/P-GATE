set -e
D=/home/claude/realimg; mkdir -p $D; cd $D
B=https://raw.githubusercontent.com/t-ooku/P-GATE/feature/ui-search-v2/tools/line-worker/public
curl -sf -m 30 -o listing.jpg $B/for-sellers-shots/listing.jpg
curl -sf -m 30 -o og.png $B/og-hoshilu.png
python3 - <<'PY'
from PIL import Image
Image.open('listing.jpg').crop((40,100,740,650)).save('pr_crop.png')
Image.open('og.png').convert('RGB').crop((100,100,530,530)).resize((120,120)).save('logo.png')
open('real.html','w',encoding='utf-8').write('''<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#f6f3ff;font-family:"Noto Sans CJK JP","Noto Sans CJK TC",sans-serif;color:#111530;position:relative;overflow:hidden}
.shot{position:absolute;left:40px;top:40px;width:620px;border-radius:18px;overflow:hidden;box-shadow:0 10px 32px rgba(80,60,160,.22);background:#fff}
.shot img{display:block;width:620px}
.cap{position:absolute;left:40px;top:540px;width:620px;font-size:15px;color:#666;text-align:center}
.side{position:absolute;left:710px;top:60px;width:450px}
.logo{display:flex;align-items:center;gap:14px;font-size:24px;font-weight:800}
.logo img{width:64px;height:64px;border-radius:14px}
.l1{font-size:34px;font-weight:800;line-height:1.45;margin-top:34px}
.l1 b{color:#6d4df2}
.l2{font-size:19px;color:#333;margin-top:18px;line-height:1.7}
.tag{display:inline-block;margin-top:22px;background:#6d4df2;color:#fff;padding:10px 22px;border-radius:24px;font-size:19px;font-weight:700}
</style></head><body>
<div class="shot"><img src="pr_crop.png"></div>
<div class="cap">実際の HOSHILU の検索結果画面（「PR」枠）</div>
<div class="side">
 <div class="logo"><img src="logo.png">HOSHILU ホシル</div>
 <div class="l1">探している人の<br>検索結果の一番上に、<br><b>お店の商品を。</b></div>
 <div class="l2">条件に合う検索の「PR」枠に、商品3点を30日間。商品の URL を 3 つ返信するだけで始められます。</div>
 <span class="tag">無料・カード登録なし</span>
</div></body></html>''')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1200,"height":630})
    pg.goto("file:///home/claude/realimg/real.html"); pg.wait_for_timeout(300)
    pg.screenshot(path="/home/claude/realimg/real.png"); b.close()
PY
file real.png; sha256sum real.png
