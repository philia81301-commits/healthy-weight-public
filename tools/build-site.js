#!/usr/bin/env node
/**
 * 把 content/*.md 轉成 docs/ 底下的靜態網站（GitHub Pages 用）。
 * 改造自姊妹專案 obesity-education-clinic 的 build-site.js（零相依極簡 markdown 轉換）。
 * 民眾版差異：
 *   - 「醫師備註」是編輯層資訊，build 時剝除不上站；「出處」轉為模組末小字
 *   - 「民眾版」bullet 解開成正文；審稿追蹤段與開頭 meta 引言不上站
 *   - 支援圖片語法；第②章插圖複製進 docs/assets 並改寫路徑
 *   - 多一頁 check-tool.html：BMI／腰圍自評工具（純前端計算，不回傳任何資料）
 * 用法：node tools/build-site.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CONTENT = path.join(ROOT, 'content');
const DOCS = path.join(ROOT, 'docs');

/** 章目錄：檔名 → 輸出網址、標題 */
const CHAPTERS = [
  { md: '01-體重與健康風險.md', slug: 'risk', level: '第①章', title: '為什麼要管理體重', desc: '肥胖是慢性病，不是意志力問題。減掉 5–10%，血糖、血壓、脂肪肝、膝蓋都有感。' },
  { md: '02-我需要管理體重嗎.md', slug: 'check', level: '第②章', title: '我需要管理體重嗎', desc: 'BMI＋腰圍，30 秒自我評估；綠黃紅燈告訴你下一步。含腰圍正確量法圖解。' },
  { md: '03-正確的減重模式.md', slug: 'model', level: '第③章', title: '正確的減重模式', desc: '三腳凳：飲食是主引擎、運動守護肌肉、藥物是醫師評估下的助推器——缺一隻腳都站不穩。' },
  { md: '04-吃-飲食實作.md', slug: 'eat', level: '第④章', title: '吃：不是吃少，是吃對', desc: '先戒喝的熱量；菜半盤、蛋白質一掌、飯一拳；外食族與超商族都做得到。' },
  { md: '05-動-運動實作.md', slug: 'move', level: '第⑤章', title: '動：不是苦練，是動得對', desc: '從每天走路開始，每週 150 分鐘＋肌力 2 次；膝蓋不好也有安全的動法。' },
  { md: '06-認識減重藥物.md', slug: 'meds', level: '第⑥章', title: '認識減重藥物', desc: '三類藥物地圖與「瘦瘦針」解析：誰適合、治療長什麼樣、為什麼絕對不要網購。' },
  { md: '07-何時該就醫.md', slug: 'clinic', level: '第⑦章', title: '何時該就醫', desc: '就醫不是最後手段，是最有效率的起點。就診前準備與最常見的三個顧慮。' },
];

/** 第②章插圖與首頁簡報圖：來源 → docs/assets 檔名 */
const ASSETS = [
  // 腰圍照片：由 design/腰圍量測-標示.inline.svg 疊上標示後內嵌顯示（見 mdToHtml 的 .inline.svg 分支）
  { src: path.join(ROOT, 'design', 'generated', 'waist-measure_20260824_070643.png'), out: 'waist-measure.png' },
  { src: path.join(ROOT, 'slides', 'export', 'slide1.png'), out: 'slide1.png' },
  { src: path.join(ROOT, 'slides', 'export', 'slide2.png'), out: 'slide2.png' },
  { src: path.join(ROOT, 'slides', 'export', 'slide3.png'), out: 'slide3.png' },
  { src: path.join(ROOT, 'slides', 'export', 'slide4.png'), out: 'slide4.png' },
];

/** 章末闖關小遊戲：每章 5 題四選一，題目與解說全部出自該章網站內容
 *  （⑤⑥⑦章仍在審訂中，題目跟著現行內容走；審稿若改口徑，這裡要同步） */
const QUIZ = {
  risk: {
    mascot: '🦉', name: '明白人五連闖', badge: '健康明白人',
    next: { href: 'check.html', label: '前往第②章：我需要管理體重嗎 →' },
    qs: [
      { q: '醫學上，肥胖是什麼？', o: ['意志力問題', '一種慢性疾病', '外表問題', '懶惰'], a: 1,
        w: '體重由大腦與荷爾蒙共同調控——肥胖可以被診斷、被治療，也值得看醫生。' },
      { q: '減掉原體重的多少就有感？', o: ['5–10%', '30%', '一半', '要瘦回 20 歲'], a: 0,
        w: '80 公斤的人減 4–8 公斤，血糖、血壓、脂肪肝、膝蓋都有看得見的改善。' },
      { q: 'BMI 24 到 27 之間算什麼？', o: ['健康體位', '過重', '輕度肥胖', '體重過輕'], a: 1,
        w: '台灣標準：24 以上過重、27 以上肥胖。' },
      { q: '男性腰圍標準是幾公分以下？', o: ['80', '85', '90', '100'], a: 2,
        w: '男 90、女 80 公分；超標代表內臟脂肪過多——BMI 正常也一樣有風險。' },
      { q: '減重加規律運動，糖尿病用藥可能？', o: ['由醫師評估後減量', '必須加倍', '要立刻自己停掉', '完全不能調整'], a: 0,
        w: '血糖穩定後用藥常可以跟著減量——但一定要由醫師評估，不可以自己停藥。' },
    ],
  },
  check: {
    mascot: '🐰', name: '量測五連闖', badge: '量測小達人',
    next: { href: 'check-tool.html', label: '用 30 秒自評工具算你的燈號 →' },
    qs: [
      { q: 'BMI 正常但腰圍超標的健康風險？', o: ['內臟脂肪增加', '完全沒有風險', '只是外觀問題', '骨質疏鬆'], a: 0,
        w: '俗稱「泡芙人」：肌肉少、內臟脂肪多，血糖血脂的風險不輸過重的人——BMI 和腰圍要一起看。' },
      { q: '量腰圍的位置大約在哪？', o: ['胸口下方', '與肚臍同高', '骨盆下方', '大腿最粗處'], a: 1,
        w: '肋骨下緣與骨盆上緣的中間點，皮尺水平、正常吐氣結束時讀數。' },
      { q: '女性腰圍標準是幾公分以下？', o: ['70', '90', '80', '100'], a: 2,
        w: '女 80、男 90 公分；腰圍量的是影響血糖血壓的內臟脂肪。' },
      { q: '哪一種情況建議就醫評估？', o: ['BMI 24 加上高血壓', 'BMI 22、腰圍沒超標', 'BMI 20 想再瘦一點', '體重比去年少 1 公斤'], a: 0,
        w: '紅燈＝BMI 27 以上，或 BMI 24 以上加上高血壓、血糖異常、脂肪肝等任一項。' },
      { q: '黃燈的下一步是什麼？', o: ['馬上吃藥', '先調整吃和動', '直接放棄', '斷食三天'], a: 1,
        w: '從第④章（吃）、第⑤章（動）開始調整，3 個月後再量一次。' },
    ],
  },
  model: {
    mascot: '🐻', name: '三腳凳五連闖', badge: '三腳凳大師',
    next: { href: 'eat.html', label: '前往第④章：吃 →' },
    qs: [
      { q: '減重三腳凳的主引擎是？', o: ['藥物', '運動', '飲食', '睡眠'], a: 2,
        w: '飲食決定體重會不會降；運動守肌肉、藥物是醫師評估下的助推器。' },
      { q: '運動在減重裡最重要的工作？', o: ['燒熱量', '保住肌肉', '流汗排毒', '練出腹肌'], a: 1,
        w: '肌肉是身體的引擎——引擎變小、代謝變慢，之後更容易復胖。' },
      { q: '狠狠節食之後常發生什麼？', o: ['一直瘦下去', '胖回去甚至更重', '變成肌肉', '不會怎樣'], a: 1,
        w: '身體把節食當飢荒：飢餓荷爾蒙上升、代謝下降，把體重拉回原點。' },
      { q: '藥物在三腳凳的角色是？', o: ['捷徑', '主角', '助推器', '裝飾品'], a: 2,
        w: '幫忙控制食慾、突破卡關——但一定要經過醫師評估。' },
      { q: '一杯全糖手搖飲的熱量有多少？', o: ['快走一小時都消耗不完', '快走 5 分鐘就抵銷', '幾乎沒有熱量', '跟無糖茶一樣'], a: 0,
        w: '運動消耗的熱量比想像少——所以吃對，比狂動更關鍵。' },
    ],
  },
  eat: {
    mascot: '🐹', name: '吃對五連闖', badge: '點餐高手',
    next: { href: 'move.html', label: '前往第⑤章：動 →' },
    qs: [
      { q: '減重第一步是先戒掉什麼？', o: ['白飯', '含糖飲料', '水果', '雞蛋'], a: 1,
        w: '飲料的糖不佔胃、不會飽，是純多出來的熱量；換成水、無糖茶或黑咖啡。' },
      { q: '餐盤口訣：蔬菜要佔多少？', o: ['半盤', '一小格', '一口', '不用吃'], a: 0,
        w: '菜半盤、蛋白質一掌、飯一拳——自助餐、便當、家裡煮都套得上。' },
      { q: '吃的順序哪個對？', o: ['菜→蛋白質→飯', '飯→菜→肉', '甜點先吃', '順序不重要'], a: 0,
        w: '先菜再蛋白質最後飯，血糖比較平穩、也比較快有飽足感。' },
      { q: '大腦收到吃飽訊號要多久？', o: ['1 分鐘', '馬上', '15–20 分鐘', '2 小時'], a: 2,
        w: '所以要細嚼慢嚥——吃太快的人常在飽足感來之前就吃過量了。' },
      { q: '「一週瘦 5 公斤」掉的多是？', o: ['脂肪', '水分和肌肉', '骨頭', '內臟脂肪'], a: 1,
        w: '極端節食恢復吃飯就反彈，而且更難瘦——看到廣告先想起這一段。' },
    ],
  },
  move: {
    mascot: '🐶', name: '動起來五連闖', badge: '走路冠軍',
    next: { href: 'meds.html', label: '前往第⑥章：認識減重藥物 →' },
    qs: [
      { q: '零基礎運動的起點是？', o: ['每天走路 30 分鐘', '跑馬拉松', '重訓 2 小時', '買健身房會籍'], a: 0,
        w: '可拆成 3 次、每次 10 分鐘——走得到、走得久，比走得快重要。' },
      { q: '每週有氧目標累積幾分鐘？', o: ['30 分鐘', '60 分鐘', '150 分鐘', '600 分鐘'], a: 2,
        w: '大約每天快走 30 分鐘、一週 5 天；挑你不討厭的才做得久。' },
      { q: '「中等強度」的感覺是？', o: ['會喘但還能講話', '喘到說不出話', '完全不喘', '能邊跑邊唱歌'], a: 0,
        w: '能講話但唱不了歌，就是剛剛好的強度。' },
      { q: '肌力運動的建議是每週幾次？', o: ['0 次', '2 次', '7 次', '一個月 1 次'], a: 1,
        w: '每次 15–20 分鐘，在家徒手就夠：椅子起立、扶椅深蹲、橋式。' },
      { q: '運動隔天，哪種情況才要停？', o: ['肌肉痠', '關節痛', '流汗', '肚子餓'], a: 1,
        w: '肌肉痠是正常、代表有練到；痛在關節才要停下來。' },
    ],
  },
  meds: {
    mascot: '🐧', name: '安全用藥五連闖', badge: '不上當專家',
    next: { href: 'clinic.html', label: '前往第⑦章：何時該就醫 →' },
    qs: [
      { q: '「瘦瘦針」的正式類別是？', o: ['燃脂針', '維他命', '腸泌素類針劑', '美容針'], a: 2,
        w: '模擬飽足荷爾蒙讓食慾下降、容易飽——它不是燃脂針。' },
      { q: '什麼人才考慮用減重藥物？', o: ['想瘦就可以', '紅燈且努力過仍困難', '每個人', '未成年也行'], a: 1,
        w: '紅燈族群、且認真調整飲食運動後仍下不來，由醫師評估。' },
      { q: '網購來路不明瘦瘦筆的風險？', o: ['只是比較貴', '假藥與劑量錯誤', '效果更好', '沒有風險'], a: 1,
        w: '仿冒品有的不含有效成分；劑量沒人把關，處方藥轉讓也違法。' },
      { q: '用藥期間特別要顧什麼？', o: ['蛋白質和肌力', '多喝手搖飲', '少喝水', '不用回診'], a: 0,
        w: '食量變小時蛋白質要吃夠、肌力照練，否則瘦掉的有一部分是肌肉。' },
      { q: '停藥後會復胖嗎？', o: ['絕對不會', '有風險，尤其習慣沒建立', '一定會', '跟習慣無關'], a: 1,
        w: '治療期間的重點：讓藥幫你把「吃對、動起來」練成不需要藥的日常。' },
    ],
  },
  clinic: {
    mascot: '🐼', name: '就醫五連闖', badge: '起點勇者',
    next: { href: './', label: '回到總覽，看看你的徽章 →' },
    qs: [
      { q: '就醫在減重裡的定位是？', o: ['最後手段', '丟臉的事', '最有效率的起點', '沒有用'], a: 2,
        w: '自己摸索三年，不如專業陪你走三個月。' },
      { q: '減重門診第一次會做什麼？', o: ['只有開藥', '完整評估＋訂計畫', '量體重就結束', '推銷產品'], a: 1,
        w: '評估、找原因、一起訂計畫、定期回診——拿到的是做得到的計畫。' },
      { q: '去減重門診一定要吃藥嗎？', o: ['一定要', '要先買療程', '不是，需要時才討論', '要簽約'], a: 2,
        w: '多數計畫從飲食運動開始；用不用藥由你和醫師一起決定。' },
      { q: '減重就醫要掛哪一科？', o: ['皮膚科', '家醫科', '耳鼻喉科', '眼科'], a: 1,
        w: '掛家醫科；院所若有「減重門診」「體重管理門診」也可直接掛。' },
      { q: '就診前帶什麼最有幫助？', o: ['用藥清單和想問的問題', '空腹三天', '先自己買好藥', '漂亮衣服'], a: 0,
        w: '加上過去的減重經驗——失敗經驗是最有價值的線索。' },
    ],
  },
};

/* ---------- 民眾版前處理：剝除編輯層 ---------- */
function transform(md) {
  // 審稿追蹤段整段移除
  md = md.replace(/\n## 審稿追蹤[\s\S]*$/, '\n');
  // 開頭 meta 引言（適用／狀態）移除
  md = md.replace(/^(# [^\n]*\n)\n?(?:>[^\n]*\n)+/, '$1\n');
  // 插圖路徑改寫（.inline.svg 不改寫：保留原路徑供 mdToHtml 讀檔內嵌）
  md = md.replace(/\.\.\/design\/generated\/waist-measure_[0-9_]+\.png/g, 'assets/waist-measure.png');
  // ⑤5-6 運動圖卡：design/exercise-cards/ → docs/assets/exercise/
  md = md.replace(/\.\.\/design\/exercise-cards\//g, 'assets/exercise/');
  // ⑤5-6 運動影片：design/exercise-video/ → docs/assets/exercise/
  md = md.replace(/\.\.\/design\/exercise-video\//g, 'assets/exercise/');

  const lines = md.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // 醫師備註：連同縮排續行一起剝除
    if (/^- \*\*醫師備註\*\*/.test(l)) {
      while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1])) i++;
      continue;
    }
    // 出處：轉為小字標記（⚠️審稿旗標不上站）
    if (/^- \*\*出處\*\*：/.test(l)) {
      const t = l.replace(/^- \*\*出處\*\*：/, '').replace(/\s*⚠️.*$/, '').trim();
      if (t) out.push(`※出處：${t}`);
      continue;
    }
    // 民眾版 bullet 解開成正文，縮排續行退兩格
    // （空行後若仍是縮排內容——如表格前的空行——也要繼續吃進來，否則表格保持縮排、解析不出來）
    if (/^- \*\*民眾版\*\*：/.test(l)) {
      out.push(l.replace(/^- \*\*民眾版\*\*：/, ''));
      while (i + 1 < lines.length &&
        (/^\s{2,}/.test(lines[i + 1]) ||
         (lines[i + 1].trim() === '' && i + 2 < lines.length && /^\s{2,}/.test(lines[i + 2])))) {
        i++;
        out.push(lines[i].replace(/^  /, ''));
      }
      continue;
    }
    out.push(l);
  }
  return out.join('\n');
}

/* ---------- 極簡 markdown → HTML（同病人版，加圖片支援） ---------- */
function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inline(s) {
  return esc(s)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" loading="lazy">')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[^"'>=\w])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}

function mdToHtml(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  const headings = [];
  const usedIds = new Set();
  let i = 0;
  let listType = null;

  const closeList = () => { if (listType) { out.push(`</${listType}>`); listType = null; } };

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*$/.test(line)) { closeList(); i++; continue; }

    // ①1-4 效益階梯元件
    if (line.trim() === '[[效益階梯]]') { closeList(); out.push(STAIRS_HTML); i++; continue; }
    // ①1-2 共病風險倍數卡
    if (line.trim() === '[[共病倍數卡]]') { closeList(); out.push(RISK_HTML); i++; continue; }

    // 出處小字
    if (/^※出處：/.test(line)) {
      closeList();
      out.push(`<p class="src">${inline(line.replace(/^※/, ''))}</p>`);
      i++; continue;
    }

    // 表格
    if (/^\|/.test(line) && /^\|[\s:|-]+\|$/.test(lines[i + 1] || '')) {
      closeList();
      const cells = r => r.split('|').slice(1, -1).map(c => inline(c.trim()));
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      out.push('<div class="tw"><table><thead><tr>' + head.map(c => `<th>${c}</th>`).join('') +
        '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') +
        '</tbody></table></div>');
      continue;
    }

    // 標題
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeList();
      const lvl = h[1].length;
      const text = inline(h[2]);
      let id = h[2].replace(/[^\w一-鿿-]/g, '').slice(0, 40) || `h${headings.length}`;
      while (usedIds.has(id)) id += '-';
      usedIds.add(id);
      if (lvl === 2 || lvl === 3) headings.push({ lvl, id, text: h[2].replace(/\*\*/g, '') });
      out.push(`<h${lvl} id="${id}">${text}</h${lvl}>`);
      i++; continue;
    }

    // 引言區塊
    if (/^>\s?/.test(line)) {
      closeList();
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(inline(lines[i].replace(/^>\s?/, ''))); i++; }
      out.push(`<blockquote>${buf.join('<br>')}</blockquote>`);
      continue;
    }

    // 分隔線
    if (/^---+$/.test(line)) { closeList(); out.push('<hr>'); i++; continue; }

    // 圖片獨立成段
    const img = line.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
    if (img) {
      closeList();
      // .inline.svg：把 SVG 內容直接寫進頁面。用 <img> 載入的 SVG 無法讀取外部圖檔，
      // 內嵌後 SVG 裡的 <image href="assets/..."> 才會以頁面網址為基準解析
      if (/\.inline\.svg$/.test(img[2])) {
        const svgPath = path.resolve(CONTENT, img[2]);
        if (fs.existsSync(svgPath)) {
          const svg = fs.readFileSync(svgPath, 'utf8').replace(/<\?xml[^>]*\?>\s*/, '');
          out.push(`<figure>${svg}<figcaption>${esc(img[1])}</figcaption></figure>`);
          i++; continue;
        }
        console.warn(`  ⚠ 找不到內嵌 SVG ${img[2]}，改用 <img>`);
      }
      // .mp4：以 <video> 呈現（同名 -poster.jpg 為封面圖；行動裝置 playsinline 避免強制全螢幕）
      if (/\.mp4$/.test(img[2])) {
        const poster = img[2].replace(/\.mp4$/, '-poster.jpg');
        out.push(`<figure><video src="${esc(img[2])}" poster="${esc(poster)}" controls playsinline preload="metadata"></video><figcaption>${esc(img[1])}</figcaption></figure>`);
        i++; continue;
      }
      out.push(`<figure><img src="${esc(img[2])}" alt="${esc(img[1])}" loading="lazy"><figcaption>${esc(img[1])}</figcaption></figure>`);
      i++; continue;
    }

    // 清單
    const li = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (li) {
      const want = /^\d/.test(li[2]) ? 'ol' : 'ul';
      if (listType !== want) { closeList(); out.push(`<${want}>`); listType = want; }
      let text = li[3];
      while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1]) && !/^\s*([-*]|\d+\.)\s/.test(lines[i + 1])) {
        i++; text += '<br>' + lines[i].trim();
      }
      out.push(`<li>${inline(text)}</li>`);
      i++; continue;
    }

    closeList();
    out.push(`<p>${inline(line)}</p>`);
    i++;
  }
  closeList();
  return { html: out.join('\n'), headings };
}

function buildToc(headings) {
  const secs = [];
  for (const h of headings) {
    if (h.lvl === 2) secs.push({ ...h, kids: [] });
    else if (secs.length) secs[secs.length - 1].kids.push(h);
  }
  if (secs.length < 2) return '';
  const shorten = t => t.split(/[：（(]/)[0].trim();
  const rows = secs.map(s => {
    const kids = s.kids.length
      ? `<div class="toc-k">${s.kids.map(k => `<a href="#${k.id}">${esc(shorten(k.text))}</a>`).join('')}</div>`
      : '';
    return `<div class="toc-s"><a class="toc-h" href="#${s.id}">${esc(s.text)}</a>${kids}</div>`;
  }).join('');
  return `<nav class="toc"><div class="toc-t">本頁內容</div>${rows}</nav>`;
}

/* ---------- 版型（沿用病人版視覺識別） ---------- */
const CSS = `
:root{
  --ink:#21281F; --muted:#66705F; --line:#DFDFD4; --paper:#FBFAF4;
  --diet:#C2620A; --diet-soft:#FCE9D4;
  --move:#0A8A4D; --move-soft:#DCF3E5;
  --rx:#3563C9;   --rx-soft:#E1E9FB;
  --flag:#C82D1B;
  --gold:#9A6B2A; --gold-soft:#F5EDDD;
}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);
  font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif;
  font-size:17px;line-height:1.78;position:relative;
  background-image:linear-gradient(180deg,#fff 0,var(--paper) 420px)}
/* F 能量斜紋底圖（沿用病人版審定視覺）：集中右上、往左下淡出，濃度壓在可讀範圍 */
body::before{content:"";position:absolute;top:0;left:0;right:0;height:480px;
  pointer-events:none;opacity:.12;
  background:repeating-linear-gradient(-58deg,transparent 0 26px,var(--diet) 26px 34px,transparent 34px 44px,var(--rx) 44px 47px);
  -webkit-mask-image:radial-gradient(130% 115% at 100% 0%,#000 0%,transparent 62%);
          mask-image:radial-gradient(130% 115% at 100% 0%,#000 0%,transparent 62%)}
a{color:var(--rx)}
.wrap{max-width:940px;margin:0 auto;padding:0 20px}

.top{border-bottom:1px solid var(--line);background:rgba(255,255,255,.9);
  position:sticky;top:0;z-index:9;backdrop-filter:blur(6px)}
.top .wrap{display:flex;align-items:center;gap:14px;height:68px;font-size:14.5px}
.top a{color:var(--muted);text-decoration:none}
.top a:hover{color:var(--ink)}
.top .home{font-family:"LXGW WenKai TC","DFKai-SB",serif;
  font-weight:700;color:var(--ink);font-size:26px;letter-spacing:.02em}
.top .sp{flex:1}
/* 總覽：黃色立體按鈕（回首頁主要動線，手機也保留） */
.top .ovbtn{display:inline-block;background:linear-gradient(180deg,#FFD75E,#F2B63B);
  color:#5A4520;font-weight:700;font-size:16px;letter-spacing:.08em;
  padding:8px 22px;border-radius:11px;border:1px solid #DDA62C;text-decoration:none;
  box-shadow:0 3px 0 #C08A1F,0 5px 10px rgba(0,0,0,.15);transition:.12s}
.top .ovbtn:hover{filter:brightness(1.06);color:#5A4520}
.top .ovbtn:active{transform:translateY(2px);box-shadow:0 1px 0 #C08A1F,0 2px 5px rgba(0,0,0,.15)}

.hero{padding:44px 0 26px}
.hero h1{font-family:"LXGW WenKai TC",serif;font-size:32px;margin:0 0 10px;letter-spacing:.02em}
.hero p{margin:0;color:var(--muted);font-size:16px;max-width:62ch}
.pill{display:inline-block;background:var(--move-soft);color:var(--move);
  border-radius:99px;padding:2px 13px;font-size:12.5px;font-weight:700;letter-spacing:.06em;margin-bottom:12px}

.sec{margin:34px 0 10px;font-size:13px;font-weight:700;letter-spacing:.12em;color:var(--muted)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(268px,1fr));gap:16px}
.card{display:block;background:#fff;border:1px solid var(--line);border-radius:12px;
  padding:18px 20px;text-decoration:none;color:inherit;transition:.16s;position:relative;overflow:hidden}
.card:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.09);border-color:#C9C9BA}
.card .lv{font-size:11.5px;font-weight:700;letter-spacing:.08em;color:var(--move)}
.card h3{margin:5px 0 7px;font-size:19px;font-family:"LXGW WenKai TC",serif}
.card p{margin:0;font-size:14.5px;color:var(--muted);line-height:1.68}
.card::after{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--move)}
.card.eat::after{background:var(--diet)}   .card.eat .lv{color:var(--diet)}
.card.meds::after{background:var(--rx)}    .card.meds .lv{color:var(--rx)}
.card.clinic::after{background:var(--flag)}.card.clinic .lv{color:var(--flag)}
/* 居家運動頁：一個動作一張卡 */
.exs{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,400px),1fr));gap:22px}
.ex{background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden;scroll-margin-top:84px}
.ex video{display:block;width:100%;aspect-ratio:16/9;background:#E4EBE8}
.ex .bd{padding:16px 20px 20px}
.ex h3{margin:0 0 8px;font-size:23px;font-family:"LXGW WenKai TC",serif}
.ex dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:5px 14px;font-size:16.5px;line-height:1.6}
.ex dt{color:var(--muted);white-space:nowrap} .ex dd{margin:0}
.ex .dose{font-weight:700;color:var(--move)} .ex .no{color:var(--flag);font-weight:700}
.exnav{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 22px}
.exnav a{padding:9px 16px;border:1px solid var(--line);border-radius:999px;background:#fff;color:var(--ink);text-decoration:none;font-size:16px}
.exnav a:hover{border-color:var(--move)}
.card.tool{background:var(--move-soft)}
.card.tool::after{background:var(--move)}

/* 首頁簡報四格（寬版容器，視覺主角） */
.wrapwide{max-width:1240px;margin:0 auto;padding:0 20px}
.slides{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:20px}
@media(max-width:900px){.slides{grid-template-columns:1fr}}

/* 自評工具橫幅（與簡報區同寬，上半版面的行動入口） */
/* 首頁開場情境短片（直式 9:16） */
.hero-intro{display:flex;align-items:center;gap:36px}
.hero-intro .hero-txt{flex:1}
.intro-vid{flex:0 0 230px;display:block;text-decoration:none;color:var(--ink)}
.intro-vid video{display:block;width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:18px;background:#F3E6DA;
  box-shadow:0 10px 26px rgba(0,0,0,.14);border:4px solid #fff}
.intro-vid .iv-cap{display:block;margin-top:10px;font-size:14px;line-height:1.5;text-align:center;color:var(--muted)}
.intro-vid .iv-cap b{color:var(--diet);white-space:nowrap}
.intro-vid:hover video{box-shadow:0 14px 30px rgba(0,0,0,.18)}
@media (max-width:640px){.hero-intro{flex-direction:column;align-items:stretch;gap:20px}.intro-vid{flex:none;width:62%;max-width:240px;margin:0 auto}}
.toolban{display:flex;align-items:center;gap:28px;background:var(--move-soft);
  border:1px solid var(--line);border-left:6px solid var(--move);border-radius:14px;
  padding:28px 34px;text-decoration:none;color:inherit;transition:.16s;margin-bottom:8px}
.toolban:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.10);border-color:#C9C9BA;border-left-color:var(--move)}
.toolban .tb-txt{flex:1}
.toolban .lv{font-size:13px;font-weight:700;letter-spacing:.1em;color:var(--move)}
.toolban h3{margin:6px 0 8px;font-size:26px;font-family:"LXGW WenKai TC",serif}
.toolban p{margin:0;font-size:16px;color:var(--muted);line-height:1.7;max-width:56ch}
.toolban .tb-go{flex:0 0 auto;display:inline-block;background:linear-gradient(180deg,#FFD75E,#F2B63B);
  color:#5A4520;font-weight:700;font-size:19px;letter-spacing:.08em;
  padding:14px 34px;border-radius:13px;border:1px solid #DDA62C;
  box-shadow:0 4px 0 #C08A1F,0 6px 12px rgba(0,0,0,.15);transition:.12s;white-space:nowrap}
.toolban:hover .tb-go{filter:brightness(1.06)}
.toolban:active .tb-go{transform:translateY(3px);box-shadow:0 1px 0 #C08A1F,0 2px 5px rgba(0,0,0,.15)}
@media(max-width:700px){
  .toolban{flex-direction:column;align-items:flex-start;gap:16px;padding:22px 22px}
  .toolban h3{font-size:22px}
  .toolban .tb-go{align-self:stretch;text-align:center}
}
.slides a{display:block;border-radius:12px;overflow:hidden;border:1px solid var(--line);
  transition:.16s;background:#fff}
.slides a:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.12);border-color:#C9C9BA}
.slides img{display:block;width:100%;height:auto}
.dl{font-size:13.5px;color:var(--muted);margin-top:10px}

article{background:#fff;border:1px solid var(--line);border-radius:14px;
  padding:34px 40px 44px;margin:26px 0 40px}
article h1{font-family:"LXGW WenKai TC",serif;font-size:29px;margin:0 0 6px;padding-bottom:14px;border-bottom:2px solid var(--ink)}
article h2{font-family:"LXGW WenKai TC",serif;font-size:22px;margin:36px 0 10px;
  padding-left:11px;border-left:5px solid var(--move)}
article h3{font-size:17.5px;margin:26px 0 6px;color:var(--diet);letter-spacing:.01em}
article p{margin:.5em 0}
article ul,article ol{padding-left:1.35em;margin:.5em 0}
article li{margin:.3em 0}
article blockquote{margin:16px 0;padding:13px 18px;background:var(--gold-soft);
  border-radius:8px;color:#5A4520;font-size:15px}
article hr{border:0;border-top:1px solid var(--line);margin:30px 0}
article code{background:#F0F0E7;border-radius:4px;padding:1px 5px;font-size:.9em}
article strong{font-weight:700}
article figure{margin:18px 0;text-align:center}
article img{max-width:100%;height:auto;border-radius:10px;border:1px solid var(--line)}
article video{width:100%;max-width:960px;height:auto;border-radius:10px;border:1px solid var(--line);background:#000}
article figcaption{font-size:13.5px;color:var(--muted);margin-top:6px}
.src{font-size:13px;color:var(--muted);margin:.2em 0 1.2em;border-left:3px solid var(--line);padding-left:10px}
.draft{background:var(--gold-soft);border-left:4px solid var(--gold);border-radius:8px;
  padding:10px 16px;font-size:14px;color:#5A4520;margin:0 0 20px}
.tw{overflow-x:auto;margin:14px 0}
table{border-collapse:collapse;width:100%;font-size:14.5px;min-width:460px}
th,td{border:1px solid var(--line);padding:7px 10px;text-align:left;vertical-align:top}
th{background:#F4F4EC;font-weight:700;white-space:nowrap}

.toc{background:#F7F7EF;border:1px solid var(--line);border-radius:10px;
  padding:14px 18px 15px;margin:0 0 26px;max-height:40vh;overflow-y:auto;overscroll-behavior:contain}
.toc-t{font-size:12px;font-weight:700;letter-spacing:.1em;color:var(--muted);margin-bottom:8px}
.toc-s{margin-bottom:7px}
.toc-s:last-child{margin-bottom:0}
.toc-h{display:inline-block;font-weight:700;font-size:15.5px;color:var(--ink);text-decoration:none;line-height:1.5}
.toc-h:hover{color:var(--move)}
.toc-k{display:flex;flex-wrap:wrap;gap:3px 14px;margin:1px 0 0 2px}
.toc-k a{font-size:13.6px;color:var(--muted);text-decoration:none;line-height:1.65}
.toc-k a:hover{color:var(--move);text-decoration:underline}
article,article h2,article h3{scroll-margin-top:76px}

/* 章間導航 */
.chnav{display:flex;justify-content:space-between;gap:12px;margin:0 0 40px}
.chnav a{flex:1;background:#fff;border:1px solid var(--line);border-radius:10px;
  padding:12px 16px;text-decoration:none;color:var(--ink);font-size:14.5px;transition:.16s}
.chnav a:hover{border-color:var(--move);color:var(--move)}
.chnav .next{text-align:right}

/* ①1-2 共病風險倍數卡 */
.risks{margin:22px 0 8px;text-align:left}
.risks .rk-lead{margin:0 0 12px;font-size:16px}
.risks .rk-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.risks .rk{background:#fff;border:1px solid var(--line);border-top:4px solid var(--flag);border-radius:12px;padding:14px 16px 12px}
.risks .rk-name{font-weight:700;font-size:15.5px;line-height:1.4}
.risks .rk-x{display:flex;align-items:baseline;gap:4px;margin:4px 0 2px}
.risks .rk-x b{font-size:44px;line-height:1.1;color:var(--flag);font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.risks .rk-x span{font-weight:700}
.risks .rk-note{font-size:13.5px;color:var(--muted);line-height:1.5}
.risks figcaption{text-align:left;margin-top:10px}
@media (max-width:760px){.risks .rk-grid{grid-template-columns:1fr 1fr}.risks .rk-x b{font-size:38px}}

/* ①1-4 效益階梯 */
.stairs{margin:26px 0 8px;text-align:left}
.stairs .st-row{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:end}
.stairs .st{display:flex;flex-direction:column}
.stairs .st-head{display:flex;align-items:flex-end;gap:8px;padding:0 4px 8px}
.stairs .st-fig{width:40px;height:80px;flex:none;fill:#B9C7B0}
.stairs .st3 .st-fig{fill:var(--move)}
.stairs .st-num{line-height:1.2}
.stairs .st-lab{display:block;font-size:13px;font-weight:700;color:var(--muted)}
.stairs .st-num b{font-size:44px;color:var(--move);font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.stairs .st-num small{font-size:22px;margin-left:2px}
.stairs .st-kg{display:block;font-size:12.5px;color:var(--muted)}
.stairs .st-box{background:var(--move-soft);border-radius:12px 12px 4px 4px;padding:14px 16px;border-top:4px solid var(--move)}
.stairs .st1 .st-box{min-height:120px;background:#EEF7F1}
.stairs .st2 .st-box{min-height:200px;background:#E2F2E8}
.stairs .st3 .st-box{min-height:280px;background:#D2EBDC}
.stairs ul{margin:0;padding-left:1.1em;font-size:15.5px;line-height:1.65}
.stairs li+li{margin-top:6px}
.stairs figcaption{text-align:left;margin-top:10px}
/* 進場動畫：只有支援 IntersectionObserver 且沒開「減少動態效果」才加 .st-anim；沒 JS 時全部直接顯示 */
.stairs.st-anim .st{opacity:0;transform:translateY(28px);transition:opacity .6s ease,transform .6s cubic-bezier(.3,.7,.3,1)}
.stairs.st-anim.st-in .st{opacity:1;transform:none}
.stairs.st-anim.st-in .st2{transition-delay:.35s}
.stairs.st-anim.st-in .st3{transition-delay:.7s}
@media (max-width:640px){
  .stairs .st-row{grid-template-columns:1fr;gap:10px}
  .stairs .st{display:grid;grid-template-columns:88px 1fr;align-items:stretch;gap:0}
  .stairs .st-head{flex-direction:column;align-items:flex-start;gap:2px;padding:10px 8px 10px 0}
  .stairs .st-fig{width:26px;height:52px}
  .stairs .st-num b{font-size:32px}
  .stairs .st-lab{font-size:12px}
  .stairs .st-kg{font-size:11.5px}
  .stairs ul{font-size:15px}
  .stairs .st-num small{font-size:18px}
  .stairs .st1 .st-box,.stairs .st2 .st-box,.stairs .st3 .st-box{min-height:0;border-radius:4px 12px 12px 4px;border-top:0;border-left:4px solid var(--move)}
  .stairs .st1 .st-box{margin-right:10%}
  .stairs .st2 .st-box{margin-right:5%}
  .stairs.st-anim .st{transform:translateX(-20px)}
}
@media print{.stairs.st-anim .st{opacity:1;transform:none}}

/* 自評工具 */
.calc{background:#fff;border:1px solid var(--line);border-radius:14px;padding:28px 32px;margin:26px 0}
.calc .row{display:flex;flex-wrap:wrap;gap:14px;margin:14px 0}
.calc label{display:block;font-size:14px;font-weight:700;margin-bottom:5px}
.calc .f{flex:1;min-width:130px}
.calc input[type=number]{width:100%;padding:9px 12px;border:1px solid var(--line);border-radius:8px;
  font-size:17px;font-family:inherit;background:var(--paper)}
.calc .seg{display:flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.calc .seg button{flex:1;padding:9px 0;border:0;background:#fff;font-size:15px;font-family:inherit;cursor:pointer;color:var(--muted)}
.calc .seg button.on{background:var(--move);color:#fff;font-weight:700}
.calc .cbs{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:15px}
.calc .cbs label{font-weight:400;display:flex;align-items:center;gap:6px;margin:0}
.calc .go{margin-top:18px;width:100%;padding:13px 0;border:0;border-radius:10px;
  background:var(--move);color:#fff;font-size:17px;font-weight:700;font-family:inherit;cursor:pointer}
.calc .go:hover{filter:brightness(1.06)}
#res{display:none;margin-top:22px;border-radius:12px;padding:20px 24px;line-height:1.8}
#res.g{display:block;background:var(--move-soft)}
#res.y{display:block;background:#FBF3D9}
#res.r{display:block;background:#FDECEA}
#res.u{display:block;background:var(--rx-soft)}
#res .big{font-size:21px;font-weight:700;margin-bottom:6px}
#res .nums{font-size:15px;color:var(--muted);margin-bottom:10px}
.priv{font-size:13.5px;color:var(--muted);margin-top:14px}
/* 自評工具：兩步驟＋結果卡 */
.stepbar{display:flex;gap:10px;list-style:none;margin:0 0 6px;padding:0;counter-reset:none}
.stepbar li{flex:1;border-top:4px solid var(--line);padding-top:8px;font-size:14.5px;font-weight:700;color:var(--muted);display:flex;align-items:center;gap:8px}
.stepbar li span{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--line);color:#fff;font-size:13px}
.stepbar li.on{border-color:var(--move);color:var(--ink)}
.stepbar li.on span{background:var(--move)}
.stepbar li.ok{border-color:var(--move-soft)}
.stepbar li.ok span{background:var(--move-soft);color:var(--move)}
.calc .err{color:var(--flag);font-size:15px;margin:6px 0 0}
.calc .got{background:var(--paper);border-radius:8px;padding:9px 14px;font-size:15px;margin:16px 0 4px}
.calc .edit{border:0;background:none;color:var(--rx);font-size:14.5px;font-family:inherit;cursor:pointer;text-decoration:underline;padding:0 0 0 8px}
.calc .grp{border:0;margin:18px 0 0;padding:0}
.calc .grp legend{font-size:15px;font-weight:700;margin-bottom:8px;padding:0}
.calc .grp .cbs{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px}
.calc .grp .cbs label{background:var(--paper);border:1px solid var(--line);border-radius:9px;padding:9px 12px;cursor:pointer;line-height:1.5;align-items:flex-start}
.calc .grp .cbs label:has(input:checked){border-color:var(--move);background:var(--move-soft)}
.calc .cbs input,.calc .none input{width:18px;height:18px;margin:2px 0 0;flex:none;accent-color:var(--move)}
.calc .none{display:flex;align-items:center;gap:8px;font-weight:400;font-size:15px;margin:14px 0 0;cursor:pointer}
.calc .btns2{display:flex;gap:12px;margin-top:18px}
.calc .btns2 .go{margin-top:0;flex:1}
.calc .back{padding:12px 20px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);font-size:16px;font-family:inherit;cursor:pointer}
.slip{margin:26px auto 0;max-width:520px}
.slip .slot{height:14px;border-radius:7px;background:linear-gradient(180deg,#3a3a36,#1d1d1b);box-shadow:0 3px 8px rgba(0,0,0,.25);position:relative;z-index:2}
.ticket{background:#fff;margin:-7px 14px 0;padding:22px 24px 18px;border:1px solid var(--line);border-top:0;
  box-shadow:0 10px 24px rgba(0,0,0,.08);font-size:15px;line-height:1.65;position:relative;z-index:1}
.slip.run .ticket{animation:hw-print 1.1s cubic-bezier(.3,.7,.3,1) both}
@keyframes hw-print{from{clip-path:inset(0 0 100% 0);transform:translateY(-24px)}to{clip-path:inset(0 0 0 0);transform:none}}
@media (prefers-reduced-motion:reduce){.slip.run .ticket{animation:none}}
.ticket .th{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px dashed var(--line);padding-bottom:10px;margin-bottom:12px}
.ticket .th{gap:10px}
.ticket .th b{font-size:17px;white-space:nowrap}
.ticket .th span{white-space:nowrap}
.ticket .th span{color:var(--muted);font-size:14px}
.ticket .tlight{display:inline-block;border-radius:99px;padding:3px 14px;font-weight:700;font-size:14.5px;color:#fff}
.ticket .tlight.g{background:var(--move)}
.ticket .tlight.y{background:#B88A00}
.ticket .tlight.r{background:var(--flag)}
.ticket .tlight.u{background:var(--rx)}
.ticket .tbmi{display:flex;align-items:baseline;gap:10px;margin:8px 0 6px}
.ticket .tbmi .lab{font-weight:700;color:var(--muted)}
.ticket .tbmi .val{font-size:46px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}
.ticket .tbmi .gr{font-weight:700}
.ticket .tbar{position:relative;height:10px;border-radius:5px;
  background:linear-gradient(90deg,#9DB6EA 0 17.5%,#7CC99F 17.5% 45%,#EBC856 45% 60%,#E68A7E 60% 100%)}
.ticket .tbar i{position:absolute;top:50%;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:#fff;border:3px solid var(--ink)}
.ticket .tscale{position:relative;height:20px;font-size:12px;color:var(--muted)}
.ticket .tscale span{position:absolute;transform:translateX(-50%);top:2px}
.ticket .tt{width:100%;min-width:0;border-collapse:collapse;margin:10px 0 4px;font-size:15px}
.ticket .tt th,.ticket .tt td{border:0;background:none;padding:4px 0}
.ticket .tt th{text-align:left;font-weight:400;color:var(--muted);width:6em;padding:4px 0;border-bottom:1px dashed var(--line)}
.ticket .tt td{padding:4px 0;border-bottom:1px dashed var(--line)}
.ticket .tt em{font-style:normal;font-size:13px;color:var(--flag);border:1px solid currentColor;border-radius:5px;padding:0 6px;margin-left:8px}
.ticket .tsec{margin-top:12px}
.ticket .tsec ol{margin:4px 0 0;padding-left:1.4em}
.ticket .tsec .nil{margin:2px 0 0;color:var(--muted)}
.ticket .tfoot{margin:14px 0 0;padding-top:10px;border-top:1px dashed var(--line);font-size:12.5px;color:var(--muted)}
.cardbtns{display:flex;gap:12px;margin:18px 14px 0}
.cardbtns .pbtn{flex:1;padding:12px 0;border:0;border-radius:10px;background:var(--rx);color:#fff;font-size:16px;font-weight:700;font-family:inherit;cursor:pointer}
.slip .tip{font-size:14px;color:var(--muted);margin:10px 14px 0}
@media (max-width:640px){.ticket .th b{font-size:15.5px}.calc .grp .cbs{grid-template-columns:1fr}.ticket{padding:18px 16px 14px;margin:-7px 6px 0}.cardbtns,.slip .tip{margin-left:6px;margin-right:6px}}
/* 列印只在結果卡已產生時接管（其他頁照常列印）：把結果卡以外的元素移出版面，只印一頁 */
@media print{
  body:has(#slip:not([hidden])){background:#fff}
  body:has(#slip:not([hidden]))::before{display:none}
  body:has(#slip:not([hidden])) .top,
  body:has(#slip:not([hidden])) footer,
  body:has(#slip:not([hidden])) .totop,
  body:has(#slip:not([hidden])) .chnav,
  body:has(#slip:not([hidden])) article > :not(.calc),
  body:has(#slip:not([hidden])) .calc > :not(.slip),
  body:has(#slip:not([hidden])) .slip > :not(#card){display:none!important}
  body:has(#slip:not([hidden])) article,body:has(#slip:not([hidden])) .calc{border:0;padding:0;margin:0;box-shadow:none;background:none}
  body:has(#slip:not([hidden])) .slip{margin:0 auto}
  #card{margin:0;box-shadow:none;border:1px solid #999;animation:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}
}

footer{border-top:1px solid var(--line);margin-top:20px;padding:26px 0 46px;
  font-size:14px;color:var(--muted)}
footer b{color:var(--ink)}
.warn{background:#FDECEA;border-left:4px solid var(--flag);border-radius:8px;
  padding:14px 18px;font-size:15px;margin:20px 0;color:#7A2016;line-height:1.7}

.totop{position:fixed;right:20px;bottom:20px;width:44px;height:44px;border-radius:50%;
  border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer;
  box-shadow:0 4px 14px rgba(0,0,0,.14);display:flex;align-items:center;justify-content:center;
  opacity:0;visibility:hidden;transition:.18s;z-index:20;padding:0}
.totop.on{opacity:1;visibility:visible}
.totop:hover{border-color:var(--move);color:var(--move)}
.totop svg{width:20px;height:20px}

/* 章首闖關小遊戲（可愛風，移植自姊妹站病人版；放文章前當吸引入口） */
.quiz{margin:26px 0 0}
.quiz-box{background:linear-gradient(160deg,#FFFDF4,#FDF1DE);border:2px solid #F0D9A8;
  border-radius:24px;padding:24px 26px 28px;box-shadow:0 10px 30px rgba(154,107,42,.08);
  position:relative;overflow:hidden}
.quiz-box::before{content:"✦";position:absolute;top:14px;right:20px;font-size:20px;
  color:#E8B83C;opacity:.55;animation:qtwinkle 2.2s ease-in-out infinite}
.quiz-box::after{content:"✦";position:absolute;bottom:18px;left:16px;font-size:13px;
  color:#E8B83C;opacity:.4;animation:qtwinkle 2.2s ease-in-out infinite 1.1s}
@keyframes qtwinkle{0%,100%{opacity:.2;transform:scale(.85)}50%{opacity:.7;transform:scale(1.1)}}
.quiz-head{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
.quiz-mascot{font-size:52px;line-height:1;filter:drop-shadow(0 3px 4px rgba(0,0,0,.12));
  animation:qbob 2.6s ease-in-out infinite}
.quiz-mascot img{width:86px;height:86px;border-radius:26px;display:block;
  border:2.5px solid #fff;box-shadow:0 5px 14px rgba(154,107,42,.22)}
/* 通關獎牌：吉祥物照片嵌進 CSS 畫的金牌（金環＋緞帶），不需另外生徽章圖 */
.qmedalwrap{position:relative;width:150px;margin:10px auto 4px;animation:qpop .6s}
.qmedalwrap::before,.qmedalwrap::after{content:"";position:absolute;bottom:-16px;width:26px;height:44px;
  background:linear-gradient(180deg,#3FA76B,#0A8A4D);z-index:0}
.qmedalwrap::before{left:38px;transform:rotate(9deg);clip-path:polygon(0 0,100% 0,100% 100%,50% 74%,0 100%)}
.qmedalwrap::after{right:38px;transform:rotate(-9deg);clip-path:polygon(0 0,100% 0,100% 100%,50% 74%,0 100%)}
.qmedal{position:relative;z-index:1;width:150px;height:150px;object-fit:cover;border-radius:50%;
  display:block;background:#fff;border:7px solid #E8B83C;
  box-shadow:0 0 0 3px #C79320,0 7px 20px rgba(154,107,42,.3),inset 0 0 0 2px #FFF3CE}
@keyframes qbob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
.quiz-kicker{font-size:14px;font-weight:700;letter-spacing:.12em;color:var(--gold)}
.quiz-title{font-family:"LXGW WenKai TC",serif;margin:2px 0 4px;font-size:27px}
.quiz-sub{margin:0;color:var(--muted);font-size:17px}
.quiz-stars{display:flex;gap:6px;margin-left:auto}
.quiz-stars i{width:38px;height:38px;border-radius:50%;background:#fff;border:2px dashed #E3CFA2;
  display:flex;align-items:center;justify-content:center;font-style:normal;font-size:18px;
  color:#D8C49B;transition:.2s}
.quiz-stars i.on{border-style:solid;border-color:#E8B83C;background:#FFF3CE;animation:qpop .45s}
@keyframes qpop{0%{transform:scale(.4)}60%{transform:scale(1.3)}100%{transform:scale(1)}}
.qcard{background:#fff;border:1.5px solid #EFE3C8;border-radius:18px;padding:18px 20px 20px;
  margin-top:16px;animation:qin .4s}
@keyframes qin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.qnum{display:inline-block;background:var(--move-soft);color:var(--move);font-weight:700;
  font-size:15px;border-radius:99px;padding:3px 13px}
.qtext{font-size:21px;font-weight:700;margin:10px 0 14px}
.qopts{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.qopts button{font:inherit;font-size:18px;text-align:left;background:#FDFBF3;
  border:1.5px solid #E7DDC2;border-radius:99px;padding:10px 18px 10px 10px;cursor:pointer;
  transition:.15s;display:flex;align-items:center;gap:10px}
.qopts button i{width:30px;height:30px;border-radius:50%;background:#F4E7C8;color:#8A6215;
  font-style:normal;font-weight:700;font-size:15px;display:flex;align-items:center;
  justify-content:center;flex-shrink:0;transition:.15s}
.qopts button:hover:not(:disabled){transform:translateY(-2px) rotate(-.4deg);
  border-color:var(--move);background:#fff;box-shadow:0 4px 12px rgba(10,138,77,.12)}
.qopts button:hover:not(:disabled) i{background:var(--move-soft);color:var(--move)}
.qopts button:disabled{cursor:default}
.qopts button.no{opacity:.5;background:#F4F1E7;animation:qshake .4s}
.qopts button.no i{background:#DDD8C8;color:#8B8674}
.qopts button.no::after{content:"💦";margin-left:auto}
.qopts button.yes{background:var(--move-soft);border-color:var(--move);color:#0A6B3D;font-weight:700}
.qopts button.yes i{background:var(--move);color:#fff}
.qopts button.yes::after{content:"⭕";margin-left:auto}
@keyframes qshake{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.qmiss{margin-top:9px;font-size:16px;color:#A8834B}
.qwhy{margin-top:12px;background:var(--gold-soft);color:#5A4520;border-radius:10px;
  padding:10px 14px;font-size:17px;line-height:1.7}
.quiz-done{margin-top:18px;background:linear-gradient(180deg,#FFFDF4,#FFF4D8);
  border:2px solid #E8B83C;border-radius:18px;
  padding:24px 20px;text-align:center;animation:qin .5s}
.quiz-done .party span{display:inline-block;font-size:30px;margin:0 3px;animation:qbob 1.2s ease-in-out infinite}
.quiz-done .party span:nth-child(2){animation-delay:.15s}
.quiz-done .party span:nth-child(3){animation-delay:.3s}
.quiz-done .party span:nth-child(4){animation-delay:.45s}
.quiz-done .party span:nth-child(5){animation-delay:.6s}
.quiz-done h3{font-family:"LXGW WenKai TC",serif;font-size:24px;margin:10px 0 6px}
.quiz-done p{margin:0 0 16px;color:var(--muted);font-size:17px}
.qbtn{display:inline-block;font:inherit;font-size:17px;font-weight:700;border-radius:99px;
  padding:10px 22px;cursor:pointer;text-decoration:none;margin:0 5px 6px;transition:.15s}
.qbtn:hover{transform:translateY(-2px)}
.qbtn.go{background:var(--move);border:2px solid var(--move);color:#fff;
  animation:qpulse 1.8s ease-in-out infinite}
@keyframes qpulse{0%,100%{box-shadow:0 0 0 0 rgba(10,138,77,.35)}50%{box-shadow:0 0 0 7px rgba(10,138,77,0)}}
.qbtn.again{background:#fff;border:2px solid var(--line);color:var(--muted)}
.qbadge{position:absolute;top:10px;right:12px;background:#FFF3CE;border:1.5px solid #E8B83C;
  color:#8A6215;font-size:11.5px;font-weight:700;border-radius:99px;padding:1px 9px}

@media(max-width:640px){
  .qopts{grid-template-columns:1fr}
  .quiz-box{padding:18px 16px 22px;border-radius:18px}
  .quiz-stars{margin-left:0}
  .top .wrap{height:58px;gap:10px}
  .top .home{font-size:21px}
  .top .ovbtn{font-size:14.5px;padding:6px 16px}
  .top .crumb{display:none}
  .hero h1{font-size:26px}
  article{padding:24px 20px 32px;border-radius:10px}
  article h1{font-size:22px}
  .calc{padding:20px 18px}
  .toc{padding:12px 14px 13px;margin-bottom:20px;max-height:38vh}
  .totop{right:14px;bottom:14px}
}
`;

function page({ title, body, crumb = '', desc = '' }) {
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&family=Noto+Sans+TC:wght@400;500;700&display=swap">
<style>${CSS}</style>
</head>
<body>
<nav class="top"><div class="wrap">
  <a class="home" href="./">健康體重管理</a>
  <span class="sp"></span>
  ${crumb}
</div></nav>
${body}
<footer><div class="wrap">
  <b>潘湘如醫師｜家醫科</b>　·　一般民眾健康體重管理衛教<br>
  本站內容為衛教參考，不能取代個別醫療評估；用藥請務必與醫師討論。本站不收集任何個人資料。<br>
  想深入了解 GLP-1 減重治療？請見 <a href="https://philia81301-commits.github.io/obesity-education-clinic/">GLP-1 減重衛教（病人版）</a>　·
  原始碼：<a href="https://github.com/philia81301-commits/healthy-weight-public">GitHub</a>
</div></footer>
<button class="totop" type="button" aria-label="回到頂端">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
</button>
<script>
(function(){
  var b=document.querySelector('.totop');
  if(!b)return;
  var show=function(){ b.classList.toggle('on', window.scrollY>420); };
  window.addEventListener('scroll', show, {passive:true});
  show();
  b.addEventListener('click', function(){ window.scrollTo({top:0, behavior:'smooth'}); });
})();
</script>
</body>
</html>`;
}

/** 遊戲圖檔（吉祥物貼圖與徽章）：來源在 design/assets-quiz/，build 時複製進 docs/assets/quiz/ */
const QUIZ_ASSETS = path.join(ROOT, 'design', 'assets-quiz');
const hasAsset = name => fs.existsSync(path.join(QUIZ_ASSETS, name));

/** 產生章末闖關小遊戲區塊（含互動腳本；一頁一個，資料內嵌） */
function quizHtml(slug) {
  const z = QUIZ[slug];
  if (!z) return '';
  const stars = z.qs.map(() => '<i>☆</i>').join('');
  const mascotImg = hasAsset(`${slug}-mascot.png`)
    ? `<img src="assets/quiz/${slug}-mascot.png" alt="" loading="lazy">`
    : z.mascot;
  // 有專屬徽章圖就用；否則把吉祥物嵌進 CSS 金牌框
  const medalSrc = hasAsset(`${slug}-badge.png`) ? `${slug}-badge.png`
    : hasAsset(`${slug}-mascot.png`) ? `${slug}-mascot.png` : '';
  const medalImg = medalSrc
    ? `<div class="qmedalwrap"><img class="qmedal" src="assets/quiz/${medalSrc}" alt="通關獎牌"></div>`
    : '';
  // 內嵌腳本不用樣板字串，避免與外層樣板衝突
  const js = '(function(){' +
    'var Q=' + JSON.stringify(z.qs) + ';' +
    'var box=document.getElementById("quiz");if(!box)return;' +
    'var qs=box.querySelector(".quiz-qs"),stars=box.querySelectorAll(".quiz-stars i"),done=box.querySelector(".quiz-done"),slug=box.getAttribute("data-slug");' +
    'function reset(){qs.innerHTML="";done.hidden=true;for(var i=0;i<stars.length;i++){stars[i].textContent="\\u2606";stars[i].className="";}show(0);}' +
    'function finish(){done.hidden=false;try{localStorage.setItem("hw-quiz-"+slug,"1");}catch(e){}done.scrollIntoView({behavior:"smooth",block:"nearest"});}' +
    'function show(i){var q=Q[i];var card=document.createElement("div");card.className="qcard";' +
    'var h=\'<span class="qnum">\\u7b2c \'+(i+1)+\' \\u984c</span><div class="qtext"></div><div class="qopts">\';' +
    'for(var j=0;j<q.o.length;j++)h+=\'<button type="button" data-j="\'+j+\'"><i>\'+"ABCD"[j]+\'</i><span></span></button>\';' +
    'h+=\'</div><div class="qmiss" hidden>\\u5dee\\u4e00\\u9ede\\uff0c\\u63db\\u4e00\\u500b\\u8a66\\u8a66\\uff01</div><div class="qwhy" hidden></div>\';' +
    'card.innerHTML=h;card.querySelector(".qtext").textContent=q.q;' +
    'var btns=card.querySelectorAll(".qopts button");' +
    'for(var k=0;k<btns.length;k++)btns[k].querySelector("span").textContent=q.o[k];' +
    'qs.appendChild(card);if(i>0)card.scrollIntoView({behavior:"smooth",block:"nearest"});' +
    'for(var k2=0;k2<btns.length;k2++)(function(b){b.addEventListener("click",function(){' +
    'if(+b.getAttribute("data-j")===q.a){b.className="yes";for(var x=0;x<btns.length;x++)btns[x].disabled=true;' +
    'card.querySelector(".qmiss").hidden=true;var w=card.querySelector(".qwhy");w.textContent="\\ud83d\\udca1 "+q.w;w.hidden=false;' +
    'stars[i].textContent="\\u2b50";stars[i].className="on";' +
    'setTimeout(function(){if(i+1<Q.length)show(i+1);else finish();},700);' +
    '}else{b.className="no";b.disabled=true;card.querySelector(".qmiss").hidden=false;}' +
    '});})(btns[k2]);}' +
    'var again=done.querySelector(".again");if(again)again.addEventListener("click",reset);' +
    'show(0);})();';
  return `<section class="quiz" id="quiz" data-slug="${slug}">
  <div class="quiz-box">
    <div class="quiz-head">
      <div class="quiz-mascot">${mascotImg}</div>
      <div>
        <div class="quiz-kicker">先來闖關</div>
        <h2 class="quiz-title">${z.name}</h2>
        <p class="quiz-sub">一次一題、四選一，答對才會出現下一題。答錯不扣分——答案都在下面的本章內容裡！</p>
      </div>
      <span class="quiz-stars">${stars}</span>
    </div>
    <div class="quiz-qs"></div>
    <div class="quiz-done" hidden>
      <div class="party"><span>🎉</span><span>${z.mascot}</span><span>⭐</span><span>${z.mascot}</span><span>🎉</span></div>
      ${medalImg}
      <h3>五題全通關！獲得稱號「${z.badge}」</h3>
      <p>把答案講給家人聽一遍，記得更牢喔。</p>
      <div>
        <a class="qbtn go" href="#read">往下讀本章完整內容 ↓</a>
        <a class="qbtn again" href="${z.next.href}">${z.next.label}</a>
        <button class="qbtn again" type="button">再玩一次</button>
      </div>
    </div>
  </div>
  <script>${js}</script>
</section>`;
}

/* ---------- ①1-2 共病風險倍數卡（md 裡寫 [[共病倍數卡]] 的位置會換成這段） ---------- */
// Haase 2021（PMID 33841883）BMI 30.0–34.9 vs 18.5–24.9 的 HR；數值出自補充資料 Table S3
// 2026-11-25 已對照 Table S3 原表：T2D 5.17 (5.09–5.25)、睡眠呼吸中止 5.11 (4.90–5.33)、高血壓 1.99 (1.97–2.01)、心衰竭 1.57 (1.55–1.60)，四捨五入到小數一位
const RISKS = [
  { name: '第二型糖尿病', x: 5.2, note: '血糖失控的機會' },
  { name: '睡眠呼吸中止症', x: 5.1, note: '打鼾、睡到一半沒呼吸' },
  { name: '高血壓', x: 2.0, note: '心臟、腦血管的負擔' },
  { name: '心衰竭', x: 1.6, note: '心臟打不動、容易喘' },
];
const RISK_HTML = `<figure class="risks" id="risks">
  <p class="rk-lead">英國一項追蹤 290 萬名成人、平均 11 年的研究：BMI 30–34.9 的人，和 BMI 18.5–24.9 的人相比，得到這些病的機會是</p>
  <div class="rk-grid">
${RISKS.map(r => `    <div class="rk"><div class="rk-name">${r.name}</div><div class="rk-x"><b data-x="${r.x.toFixed(1)}">${r.x.toFixed(1)}</b><span>倍</span></div><div class="rk-note">${r.note}</div></div>`).join('\n')}
  </div>
  <figcaption>BMI 越高，倍數越高。這份研究用的是西方的肥胖標準（BMI 30 以上）；台灣的標準更嚴，BMI 27 以上就算肥胖。</figcaption>
</figure>
<script>
(function(){
  var f=document.getElementById('risks'); if(!f)return;
  if(!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var bs=[].slice.call(f.querySelectorAll('.rk-x b'));
  // 數字平常就是正確值；捲到這裡時才從 1.0 跳上去，列印前一律換回正確值
  var stop=false;
  function fin(){ stop=true; bs.forEach(function(b){b.textContent=b.dataset.x;}); }
  window.addEventListener('beforeprint',fin);
  function run(){
    var t0=null, dur=1200;
    bs.forEach(function(b){b.textContent='1.0';});
    function step(t){
      if(stop)return;
      if(!t0)t0=t; var k=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-k,3);
      bs.forEach(function(b){var x=parseFloat(b.dataset.x); b.textContent=(1+(x-1)*e).toFixed(1);});
      if(k<1)requestAnimationFrame(step); else fin();
    }
    requestAnimationFrame(step);
  }
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){run();io.disconnect();}});},{threshold:.3});
  io.observe(f);
})();
</script>`;

/* ---------- ①1-4 效益階梯（md 裡寫 [[效益階梯]] 的位置會換成這段） ---------- */
// 人形剪影：身形寬度隨階梯變窄（rx 越小越瘦）
const stairPerson = rx => `<svg class="st-fig" viewBox="0 0 60 120" aria-hidden="true"><circle cx="30" cy="14" r="10"/><ellipse cx="30" cy="56" rx="${rx}" ry="29"/><rect x="${30 - rx * 0.5}" y="78" width="${rx * 0.42}" height="40" rx="5"/><rect x="${30 + rx * 0.08}" y="78" width="${rx * 0.42}" height="40" rx="5"/></svg>`;
const STAIRS = [
  { p: 5, kg: 4, rx: 22, items: ['血糖、血壓、三酸甘油酯開始改善'] },
  { p: 10, kg: 8, rx: 19, items: ['脂肪肝的發炎有機會消退', '打鼾、睡眠呼吸中止改善', '心肌梗塞、中風等心血管疾病風險較低'] },
  { p: 15, kg: 12, rx: 16, items: ['第二型糖尿病有機會緩解：不吃降血糖藥，血糖也能維持在正常範圍（罹病年數較短者機會較大；是否減藥由醫師評估，不要自己停藥）'] },
];
const STAIRS_HTML = `<figure class="stairs" id="stairs">
  <div class="st-row">
${STAIRS.map((s, i) => `    <div class="st st${i + 1}">
      <div class="st-head">${stairPerson(s.rx)}<div class="st-num"><span class="st-lab">體重減少</span><b>${s.p}<small>%</small></b><span class="st-kg">80 公斤的人<br>約減 ${s.kg} 公斤</span></div></div>
      <div class="st-box"><ul>${s.items.map(t => `<li>${t}</li>`).join('')}</ul></div>
    </div>`).join('\n')}
  </div>
  <figcaption>每一階的好處會累加：減到 10% 的人，5% 那一階的改善也都有。</figcaption>
</figure>
<script>
(function(){
  var f=document.getElementById('stairs'); if(!f)return;
  if(!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  f.classList.add('st-anim');
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){f.classList.add('st-in');io.disconnect();}});},{threshold:.12});
  io.observe(f);
  setTimeout(function(){f.classList.add('st-in');},8000); // 保險：觀察器沒觸發也會顯示
})();
</script>`;

/* ---------- 自評工具頁 ---------- */
const TOOL_BODY = `<div class="wrap">
<article>
<h1>BMI／腰圍 30 秒自我評估</h1>
<p>兩個步驟：先填身高體重，再勾健康狀況，馬上知道你在<a href="check.html">第②章</a>的哪一燈，並得到一張可以帶去看診的結果卡。
所有計算都在你的手機／電腦上完成，<strong>不會上傳任何資料</strong>。</p>
<div class="calc">
  <ol class="stepbar" aria-label="填寫進度">
    <li class="on" data-s="1"><span>1</span>身高體重</li>
    <li data-s="2"><span>2</span>健康狀況</li>
  </ol>

  <section class="step" id="step1">
    <div class="row">
      <div class="f"><label for="h">身高（公分）</label><input id="h" type="number" inputmode="decimal" min="100" max="230" placeholder="165"></div>
      <div class="f"><label for="w">體重（公斤）</label><input id="w" type="number" inputmode="decimal" min="25" max="300" placeholder="70"></div>
      <div class="f"><label for="wc">腰圍（公分，可留空）</label><input id="wc" type="number" inputmode="decimal" min="40" max="220" placeholder="85"></div>
    </div>
    <div class="row">
      <div class="f"><label>生理性別（腰圍標準用）</label>
        <div class="seg" id="sex">
          <button type="button" data-v="m" class="on">男（標準 90 cm）</button>
          <button type="button" data-v="f">女（標準 80 cm）</button>
        </div>
      </div>
    </div>
    <p class="err" id="err1" role="alert" hidden>請先填身高與體重：身高 100–230 公分、體重 25–300 公斤之間的數字才算得出來。</p>
    <button class="go" type="button" id="next">下一步：健康狀況 →</button>
  </section>

  <section class="step" id="step2" hidden>
    <div class="got" id="got"></div>
    <fieldset class="grp">
      <legend>醫師告知過你有以下疾病嗎？（可複選）</legend>
      <div class="cbs">
        <label><input type="checkbox" class="co dx" value="高血壓">高血壓</label>
        <label><input type="checkbox" class="co dx" value="血糖偏高／糖尿病">血糖偏高、糖尿病前期或糖尿病</label>
        <label><input type="checkbox" class="co dx" value="血脂異常">血脂異常（膽固醇或三酸甘油酯高）</label>
        <label><input type="checkbox" class="co dx" value="脂肪肝">脂肪肝</label>
        <label><input type="checkbox" class="co dx" value="睡眠呼吸中止症">睡眠呼吸中止症</label>
        <label><input type="checkbox" class="co dx" value="曾心肌梗塞或中風">曾經心肌梗塞或中風</label>
      </div>
    </fieldset>
    <fieldset class="grp">
      <legend>最近有這些情況嗎？（可複選，會寫在結果卡上給醫師參考）</legend>
      <div class="cbs">
        <label><input type="checkbox" class="co sx" value="打鼾大聲或白天常想睡">打鼾很大聲，或白天常常想睡</label>
        <label><input type="checkbox" class="co sx" value="膝蓋或關節痛影響走路">膝蓋或關節痛，影響走路或爬樓梯</label>
        <label><input type="checkbox" class="co sx" value="常覺得疲倦沒精神">常覺得疲倦、沒精神</label>
        <label><input type="checkbox" class="co sx" value="長期情緒低落或焦慮">長期情緒低落、焦慮，或對自己的身材很困擾</label>
        <label><input type="checkbox" class="co sx" value="家人有心臟病或中風">父母或兄弟姊妹有心臟病或中風</label>
      </div>
    </fieldset>
    <label class="none"><input type="checkbox" id="none">以上都沒有</label>
    <div class="btns2">
      <button class="back" type="button" id="back">← 上一步</button>
      <button class="go" type="button" id="go">看結果</button>
    </div>
  </section>

  <div id="res" role="status"></div>

  <div class="slip" id="slip" hidden>
    <div class="slot" aria-hidden="true"></div>
    <div class="ticket" id="card" aria-label="自評結果卡"></div>
    <div class="cardbtns">
      <button type="button" class="pbtn" id="print">列印或存成 PDF</button>
      <button type="button" class="back" id="redo">修改資料</button>
    </div>
    <p class="tip">看診時把這張卡給醫師看（手機截圖也可以），醫師能更快掌握你的狀況。</p>
  </div>

  <p class="priv">依據：衛福部國健署成人體位標準（BMI 24 過重／27 肥胖；腰圍男 90、女 80 公分）。腰高比（腰圍 ÷ 身高）0.5 以上表示腹部脂肪偏多，僅供參考、不影響燈號。結果僅供參考，不能取代醫療評估。</p>
</div>
</article>
<div class="chnav">
  <a href="check.html">← 第②章：怎麼量、怎麼看</a>
  <a class="next" href="model.html">第③章：正確的減重模式 →</a>
</div>
</div>
<script>
(function(){
  var sex='m', d=null;
  var $=function(id){return document.getElementById(id);};
  var seg=$('sex');
  seg.addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b)return;
    sex=b.dataset.v;
    seg.querySelectorAll('button').forEach(function(x){x.classList.toggle('on',x===b);});
  });
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function goStep(n){
    $('step1').hidden=n!==1; $('step2').hidden=n!==2;
    document.querySelectorAll('.stepbar li').forEach(function(li){
      var s=+li.dataset.s; li.classList.toggle('on',s===n); li.classList.toggle('ok',s<n);
    });
  }
  function hideResult(){ $('res').className=''; $('res').innerHTML=''; $('slip').hidden=true; }

  $('next').addEventListener('click',function(){
    var h=parseFloat($('h').value), w=parseFloat($('w').value), wc=parseFloat($('wc').value);
    if(!(h>=100&&h<=230)||!(w>=25&&w<=300)){ $('err1').hidden=false; return; }
    $('err1').hidden=true;
    d={h:h,w:w,wc:(wc>=40&&wc<=220)?wc:null,sex:sex};
    $('got').innerHTML='身高 '+h+' 公分｜體重 '+w+' 公斤'+(d.wc?'｜腰圍 '+d.wc+' 公分':'')+' <button type="button" class="edit" id="edit">修改</button>';
    $('edit').addEventListener('click',function(){hideResult();goStep(1);});
    hideResult(); goStep(2);
    $('step2').scrollIntoView({behavior:'smooth',block:'nearest'});
  });
  $('back').addEventListener('click',function(){hideResult();goStep(1);});
  $('redo').addEventListener('click',function(){hideResult();goStep(1);$('step1').scrollIntoView({behavior:'smooth',block:'center'});});
  $('print').addEventListener('click',function(){window.print();});

  // 「以上都沒有」與其他選項互斥
  var cos=[].slice.call(document.querySelectorAll('.co'));
  $('none').addEventListener('change',function(){ if(this.checked) cos.forEach(function(c){c.checked=false;}); });
  cos.forEach(function(c){ c.addEventListener('change',function(){ if(c.checked) $('none').checked=false; }); });

  $('go').addEventListener('click',function(){
    if(!d){goStep(1);return;}
    var picked=function(cls){return [].slice.call(document.querySelectorAll('.'+cls+':checked')).map(function(x){return x.value;});};
    var dx=picked('dx'), sx=picked('sx');
    var bmi=d.w/Math.pow(d.h/100,2), b1=(Math.round(bmi*10)/10).toFixed(1);
    var cut=d.sex==='f'?80:90;
    var wcHigh=d.wc===null?null:(d.wc>=cut);
    var whtr=d.wc===null?null:d.wc/d.h;
    var grade=bmi<18.5?'體重過輕':bmi<24?'健康體位':bmi<27?'過重':bmi<30?'輕度肥胖':bmi<35?'中度肥胖':'重度肥胖';
    var nums='BMI <strong>'+b1+'</strong>（'+grade+'）'+(wcHigh===null?'｜腰圍未填':'｜腰圍 '+d.wc+' cm（標準：未滿 '+cut+' cm）');
    var res=$('res'), html='', light, lightTxt;
    if(bmi<18.5){
      light='u'; lightTxt='體重過輕｜請找醫師評估';
      html='<div class="big">體重過輕</div><div class="nums">'+nums+'</div>本站的減重建議不適用於你。體重過輕也有健康風險，建議找醫師評估原因。';
    }else if(bmi>=27||(bmi>=24&&dx.length>0)){
      light='r'; lightTxt='紅燈｜建議就醫評估';
      html='<div class="big">🔴 紅燈｜建議就醫評估</div><div class="nums">'+nums+(dx.length?'｜合併：'+dx.join('、'):'')+'</div>'
        +'符合減重門診的評估條件。這不是最後手段，是最有效率的起點——完整評估、個人化計畫，需要時才討論藥物。'
        +'<br>下一步：<a href="clinic.html">第⑦章：何時該就醫</a>';
    }else if(bmi>=24||wcHigh===true){
      light='y'; lightTxt='黃燈｜開始調整';
      html='<div class="big">🟡 黃燈｜開始調整</div><div class="nums">'+nums+'</div>'
        +(wcHigh===true&&bmi<24?'BMI 正常但腰圍超標——內臟脂肪偏多，第②章說的「泡芙人」就是這個情況。':'還不需要急著就醫，但現在正是開始的好時機。')
        +'<br>下一步：<a href="eat.html">第④章：吃</a>＋<a href="move.html">第⑤章：動</a>，三個月後再量一次。'
        +(dx.length===0?'<br><small>若之後健檢發現血壓、血糖、血脂異常或脂肪肝，建議直接就醫評估。</small>':'');
    }else{
      light='g'; lightTxt='綠燈｜維持現況';
      html='<div class="big">🟢 綠燈｜維持現況</div><div class="nums">'+nums+'</div>'
        +'目前體位在健康範圍'+(wcHigh===null?'（建議也量個腰圍，見<a href="check.html">第②章</a>的量法）':'，腰圍也未超標')+'。'
        +'保持現在的生活型態，之後定期再量就好。';
    }
    res.className=light; res.innerHTML=html;

    // 結果卡
    var t=new Date(), ds=t.getFullYear()+'/'+(t.getMonth()+1)+'/'+t.getDate();
    var pos=Math.max(0,Math.min(100,(bmi-15)/(35-15)*100));
    var list=function(a){return a.length?'<ol>'+a.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ol>':'<p class="nil">無</p>';};
    var rows='<tr><th>身高</th><td>'+d.h+' 公分</td></tr><tr><th>體重</th><td>'+d.w+' 公斤</td></tr>'
      +'<tr><th>腰圍</th><td>'+(d.wc===null?'未填':d.wc+' 公分'+(wcHigh?'<em>超過 '+cut+'</em>':''))+'</td></tr>'
      +(whtr===null?'':'<tr><th>腰高比</th><td>'+whtr.toFixed(2)+(whtr>=0.5?'<em>0.5 以上</em>':'')+'</td></tr>');
    $('card').innerHTML=
      '<div class="th"><b>體重自我評估結果</b><span>'+ds+'</span></div>'
      +'<div class="tlight '+light+'">'+lightTxt+'</div>'
      +'<div class="tbmi"><span class="lab">BMI</span><span class="val">'+b1+'</span><span class="gr">'+grade+'</span></div>'
      +'<div class="tbar"><i style="left:'+pos+'%"></i></div>'
      +'<div class="tscale"><span style="left:17.5%">18.5</span><span style="left:45%">24</span><span style="left:60%">27</span><span style="left:75%">30</span></div>'
      +'<table class="tt">'+rows+'</table>'
      +'<div class="tsec"><b>醫師告知過的疾病</b>'+list(dx)+'</div>'
      +'<div class="tsec"><b>最近的情況</b>'+list(sx)+'</div>'
      +'<p class="tfoot">依國健署成人體位標準計算，僅供參考，不是診斷。本卡在你的裝置上產生，網站沒有保存任何資料。<br>健康體重管理｜潘湘如醫師 民眾衛教</p>';
    var slip=$('slip'); slip.hidden=false;
    slip.classList.remove('run'); void slip.offsetWidth; slip.classList.add('run');
    res.scrollIntoView({behavior:'smooth',block:'start'});
  });
})();
</script>`;

/* ---------- 產出 ---------- */
fs.mkdirSync(DOCS, { recursive: true });
fs.mkdirSync(path.join(DOCS, 'assets'), { recursive: true });

for (const a of ASSETS) {
  if (!fs.existsSync(a.src)) { console.warn(`  ⚠ 找不到插圖 ${a.src}，略過`); continue; }
  fs.copyFileSync(a.src, path.join(DOCS, 'assets', a.out));
}

// 遊戲圖檔：design/assets-quiz/*.png → docs/assets/quiz/
if (fs.existsSync(QUIZ_ASSETS)) {
  const quizOut = path.join(DOCS, 'assets', 'quiz');
  fs.mkdirSync(quizOut, { recursive: true });
  for (const f of fs.readdirSync(QUIZ_ASSETS).filter(f => f.endsWith('.png'))) {
    fs.copyFileSync(path.join(QUIZ_ASSETS, f), path.join(quizOut, f));
  }
}

// ⑤5-6 運動圖卡：design/exercise-cards/*.png → docs/assets/exercise/
// 首頁開場短片：design/intro-video/intro-walk.mp4＋封面 → docs/assets/intro/（tools/build_intro_video.py 產出）
{
  const introOut = path.join(DOCS, 'assets', 'intro');
  fs.mkdirSync(introOut, { recursive: true });
  for (const f of ['intro-walk.mp4', 'intro-walk-poster.jpg']) {
    const src = path.join(ROOT, 'design', 'intro-video', f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(introOut, f));
    else console.warn(`  ⚠ 找不到開場短片 ${f}，請先跑 python tools/build_intro_video.py`);
  }
}

const EXERCISE_ASSETS = path.join(ROOT, 'design', 'exercise-cards');
if (fs.existsSync(EXERCISE_ASSETS)) {
  const exOut = path.join(DOCS, 'assets', 'exercise');
  fs.mkdirSync(exOut, { recursive: true });
  for (const f of fs.readdirSync(EXERCISE_ASSETS).filter(f => f.endsWith('.png'))) {
    fs.copyFileSync(path.join(EXERCISE_ASSETS, f), path.join(exOut, f));
  }
  // ⑤5-6 運動影片（build_exercise_video.py 產出）：design/exercise-video/*.mp4|*.jpg → docs/assets/exercise/
  const VIDEO_ASSETS = path.join(ROOT, 'design', 'exercise-video');
  if (fs.existsSync(VIDEO_ASSETS)) {
    for (const f of fs.readdirSync(VIDEO_ASSETS).filter(f => /\.(mp4|jpg)$/.test(f))) {
      fs.copyFileSync(path.join(VIDEO_ASSETS, f), path.join(exOut, f));
    }
  }
}

let built = 0;
CHAPTERS.forEach((b, idx) => {
  const src = path.join(CONTENT, b.md);
  if (!fs.existsSync(src)) { console.warn(`  ⚠ 找不到 ${b.md}，略過`); return; }
  const raw = fs.readFileSync(src, 'utf8');
  const isDraft = /^> 狀態：\*\*草稿\*\*/m.test(raw);
  const md = transform(raw);
  const crumb = `<span class="crumb">${esc(b.title)}</span><a class="ovbtn" href="./">總覽</a>`;
  const { html: bodyHtml, headings } = mdToHtml(md);
  const draftNote = isDraft ? '<div class="draft">本章內容仍在最終審訂中，細節可能調整。</div>' : '';
  let withToc = bodyHtml.replace(/(<\/h1>)/, `$1\n${draftNote}${buildToc(headings)}`);
  // 第②章文末加工具連結
  if (b.slug === 'check') {
    withToc += '\n<div class="warn" style="background:var(--move-soft);border-left-color:var(--move);color:#0B4A2C"><b>懶得自己算？</b>用 <a href="check-tool.html">30 秒自評工具</a>，輸入三個數字直接看你的燈號（純本機計算，不上傳資料）。</div>';
  }
  // 第⑤章文末加居家運動連結
  if (b.slug === 'move') {
    withToc += '\n<div class="warn" style="background:var(--move-soft);border-left-color:var(--move);color:#0B4A2C"><b>想跟著影片做？</b>到 <a href="home-exercise.html">居家運動</a>，每個動作都有約 1 分鐘的示範影片。</div>';
  }
  const prev = CHAPTERS[idx - 1], next = CHAPTERS[idx + 1];
  const chnav = `<div class="chnav">${prev ? `<a href="${prev.slug}.html">← ${prev.level}：${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="next" href="${next.slug}.html">${next.level}：${esc(next.title)} →</a>` : `<a class="next" href="check-tool.html">30 秒自評工具 →</a>`}</div>`;
  const html = page({
    title: `${b.title}｜健康體重管理`,
    desc: b.desc,
    crumb,
    body: `<div class="wrap">${quizHtml(b.slug)}<article id="read">${withToc}</article>${chnav}</div>`,
  });
  fs.writeFileSync(path.join(DOCS, `${b.slug}.html`), html, 'utf8');
  built++;
});

// 自評工具頁
fs.writeFileSync(path.join(DOCS, 'check-tool.html'), page({
  title: 'BMI／腰圍 30 秒自評｜健康體重管理',
  desc: '輸入身高、體重、腰圍，依國健署標準（BMI 24/27、腰圍男90／女80）算出你的體位分級與綠黃紅燈建議。純前端計算，不收集任何資料。',
  crumb: '<span class="crumb">自評工具</span><a class="ovbtn" href="./">總覽</a>',
  body: TOOL_BODY,
}), 'utf8');

// 居家運動頁：清單在 content/居家運動.json，影片在 design/home-exercise/
const HOME_EX = JSON.parse(fs.readFileSync(path.join(CONTENT, '居家運動.json'), 'utf8')).groups;
const HOME_EX_N = HOME_EX.reduce((n, g) => n + g.items.length, 0);
{
  const from = path.join(ROOT, 'design', 'home-exercise'), to = path.join(DOCS, 'assets', 'home-exercise');
  fs.mkdirSync(to, { recursive: true });
  const ver = {};
  for (const g of HOME_EX) for (const x of g.items) for (const f of [`${x.id}.mp4`, `${x.id}-poster.jpg`]) {
    const src = path.join(from, f);
    if (!fs.existsSync(src)) throw new Error(`居家運動缺檔案：design/home-exercise/${f}`);
    fs.copyFileSync(src, path.join(to, f));
    ver[f] = require('crypto').createHash('md5').update(fs.readFileSync(src)).digest('hex').slice(0, 8); // 換片後手機才不會卡在舊片
  }
  const url = f => `assets/home-exercise/${f}?v=${ver[f]}`;
  const card = x => `<section class="ex" id="${x.id}">
      <video src="${url(`${x.id}.mp4`)}" poster="${url(`${x.id}-poster.jpg`)}" controls playsinline preload="none" aria-label="${esc(x.name)}示範影片"></video>
      <div class="bd"><h3>${esc(x.name)}</h3>
        <dl><dt>練哪裡</dt><dd>${esc(x.train)}</dd><dt>要準備</dt><dd>${esc(x.need)}</dd><dt>做多少</dt><dd class="dose">${esc(x.dose)}</dd><dt class="no">先停下來</dt><dd>${esc(x.stop)}</dd><dt class="no">先問醫師</dt><dd>${esc(x.ask)}</dd></dl>
      </div></section>`;
  fs.writeFileSync(path.join(DOCS, 'home-exercise.html'), page({
    title: '居家運動｜健康體重管理',
    desc: `在家就能做的肌力運動，${HOME_EX_N} 個動作都有示範影片、旁白與字幕，附每次做多少與什麼情況要停。`,
    crumb: '<span class="crumb">居家運動</span><a class="ovbtn" href="./">總覽</a>',
    body: `<div class="wrap">
  <div class="hero">
    <h1>居家運動</h1>
    <p>在家就能做的肌力運動，每支影片約 1 分鐘，有旁白和字幕。每週至少做 2 天，次數先少一點，習慣了再加。</p>
  </div>
  <div class="warn"><b>開始之前</b>：地板保持乾燥，穿防滑的鞋子，旁邊要有穩固的東西可以扶。動作放慢，正常呼吸，不要憋氣。出現胸痛、很喘或頭暈，馬上停下來並就醫。</div>
  ${HOME_EX.map(g => `<div class="sec">${esc(g.title)}</div>
  <p>${esc(g.intro)}</p>
  <nav class="exnav" aria-label="${esc(g.title)}動作">${g.items.map(x => `<a href="#${x.id}">${esc(x.name)}</a>`).join('')}</nav>
  <div class="exs">
    ${g.items.map(card).join('\n    ')}
  </div>`).join('\n  ')}
  <p class="src">次數與頻率參考 WHO 2020 身體活動指引、英國骨質疏鬆運動共識（2022）、美國運動醫學會 2026 立場聲明；停止條件參考 Otago 運動手冊與國民健康署《長者防跌妙招手冊》。台階高度與靠牆半蹲的秒數，為醫師依安全考量建議。</p>
  <p class="src">影片為 3D 動畫示範，旁白是電腦合成語音。3D 人物：Microsoft Rocketbox（MIT 授權）。</p>
  <div class="chnav"><a href="move.html">← 第⑤章：動：不是苦練，是動得對</a><span></span></div>
</div>`,
  }), 'utf8');
}

// 首頁
const cardHtml = (cls, lv, title, desc, href) =>
  `<a class="card ${cls}" href="${href}"><span class="lv">${lv}</span><h3>${title}</h3><p>${desc}</p></a>`;

const home = page({
  title: '健康體重管理｜民眾衛教',
  desc: '寫給一般民眾的健康體重管理指南：為什麼體重重要、BMI 腰圍自評、正確的減重模式（飲食×運動×合適的藥物）、外食實作、認識瘦瘦針，以及何時該就醫。',
  crumb: '',
  body: `<div class="wrap">
  <div class="hero hero-intro">
    <div class="hero-txt">
      <span class="pill">民眾衛教</span>
      <h1>體重管理，用對方法就不辛苦</h1>
      <p>寫給一般民眾的健康體重管理指南。不是「少吃多動」四個字，而是講清楚為什麼、怎麼自我評估、飲食運動具體怎麼做、藥物什麼時候找誰談。七章按順序讀，或挑你需要的看。每章開頭有五題闖關小遊戲，先玩再讀、全對就能收集通關徽章 🏅。</p>
    </div>
    <a class="intro-vid" href="eat.html" aria-label="6 秒短片：天天走路，體重還是不動？點進第④章：吃">
      <video src="assets/intro/intro-walk.mp4" poster="assets/intro/intro-walk-poster.jpg" autoplay muted loop playsinline preload="metadata"></video>
      <span class="iv-cap">天天走路，體重還是不動？ <b>第④章 →</b></span>
    </a>
  </div>
  <script>
  (function(){ // 開了「減少動態效果」就不自動播放，停在封面
    var v=document.querySelector('.intro-vid video');
    if(v&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){v.removeAttribute('autoplay');v.pause();}
  })();
  </script>

</div>

<div class="wrapwide">
  <div class="sec">先做這個</div>
  <a class="toolban" href="check-tool.html">
    <div class="tb-txt">
      <span class="lv">30 秒・不上傳任何資料</span>
      <h3>BMI／腰圍自評工具</h3>
      <p>輸入身高、體重、腰圍三個數字，馬上知道你是綠燈、黃燈還是紅燈，以及下一步該做什麼。</p>
    </div>
    <span class="tb-go">開始測 →</span>
  </a>
  <a class="toolban" style="margin-top:16px" href="home-exercise.html">
    <div class="tb-txt">
      <span class="lv">${HOME_EX_N} 個動作・每支約 1 分鐘</span>
      <h3>居家運動</h3>
      <p>跟著影片在家練肌力，每個動作都有旁白、字幕，也寫清楚做多少下、什麼情況要停。</p>
    </div>
    <span class="tb-go">看影片 →</span>
  </a>

  <div class="sec">一分鐘看懂（點任一頁進對應章節）</div>
  <div class="slides">
    <a href="risk.html"><img src="assets/slide1.png" alt="為什麼要管理體重：肥胖是慢性病，減 5–10% 就有感" loading="lazy"></a>
    <a href="check-tool.html"><img src="assets/slide2.png" alt="30 秒自我評估：BMI 與腰圍，綠黃紅燈" loading="lazy"></a>
    <a href="model.html"><img src="assets/slide3.png" alt="正確的減重模式：飲食、運動、藥物三腳凳" loading="lazy"></a>
    <a href="clinic.html"><img src="assets/slide4.png" alt="現在就開始：三步行動與就醫指引" loading="lazy"></a>
  </div>
  <p class="dl">這四頁可自由下載使用：<a href="https://github.com/philia81301-commits/healthy-weight-public/raw/master/slides/%E5%81%A5%E5%BA%B7%E9%AB%94%E9%87%8D%E7%AE%A1%E7%90%86-4%E9%A0%81%E7%B0%A1%E5%A0%B1.pptx">簡報檔（PPTX）</a></p>
</div>

<div class="wrap">

  <div class="sec">七章指南</div>
  <div class="cards">
    ${CHAPTERS.map(b => {
      const cls = b.slug === 'eat' ? 'eat' : b.slug === 'meds' ? 'meds' : b.slug === 'clinic' ? 'clinic' : '';
      return cardHtml(cls, b.level, b.title, b.desc, `${b.slug}.html`);
    }).join('\n    ')}
  </div>

  <div class="warn">
    <b>提醒</b>：本站內容以一般成年人的情況撰寫，是衛教參考、不是醫療處方。若你已有慢性病、正在用藥、懷孕或未成年，請以你的醫師建議為準。
  </div>
</div>
<script>
/* 通關徽章：讀 localStorage 幫已通關的章節卡片掛上徽章 */
(function(){
  try{
    var cs=document.querySelectorAll('a.card');
    for(var i=0;i<cs.length;i++){
      var m=(cs[i].getAttribute('href')||'').match(/^(risk|check|model|eat|move|meds|clinic)\\.html$/);
      if(m&&localStorage.getItem('hw-quiz-'+m[1])==='1'){
        var b=document.createElement('span');b.className='qbadge';b.textContent='🏅 已通關';cs[i].appendChild(b);
      }
    }
  }catch(e){}
})();
</script>`,
});
fs.writeFileSync(path.join(DOCS, 'index.html'), home, 'utf8');
fs.writeFileSync(path.join(DOCS, '.nojekyll'), '', 'utf8');

console.log(`✅ 已產出 docs/：${built} 篇章節頁、1 個自評工具、居家運動 ${HOME_EX_N} 個動作、1 個首頁、${ASSETS.length} 張插圖`);
