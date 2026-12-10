// 產生 Web:Bit 積木檔：鬼屋大探險（積木版）
// 用法：node webbit/build-xml.cjs → 輸出 webbit/鬼屋大探險-積木版.xml
// Web:Bit 編輯器：檔案 → 開啟 → 選這個 .xml（會取代現有積木），再在「開發板」積木填 Device ID。
//
// 分工：積木讀板子（左右光感、pitch 傾斜、A/B 次數），每 0.1 秒把數值傳給遊戲畫面；
// 遊戲畫面（GitHub 網頁版 ?bridge=1）放在 Web:Bit 展示區，負責畫面、計分和聲音，
// 再把 LED 圖案傳回來，由這一頁交給板子顯示。
const fs = require('fs'), path = require('path');

const GAME = 'https://kenny8123.github.io/ghost-house/?bridge=1';
const GAME_ORIGIN = 'https://kenny8123.github.io';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const VARS = ['左光感', '右光感', '傾斜', 'A次數', 'B次數', '序號'];
const VF = n => `<field name="VAR" id="v${VARS.indexOf(n)}">${n}</field>`;
const GET = n => `<block type="variables_get">${VF(n)}</block>`;
const T = s => `<block type="text"><field name="TEXT">${esc(s)}</field></block>`;
const N = n => `<block type="math_number"><field name="NUM">${n}</field></block>`;
const NOTE = (t, h = 80) => `<comment pinned="true" h="${h}" w="300">${esc(t)}</comment>`;
const seq = arr => arr.filter(Boolean).reduceRight((acc, x) => x.replace('%NEXT%', acc ? `<next>${acc}</next>` : ''), '');
const SET = (n, v, note = '') => `<block type="variables_set">${VF(n)}${note}<value name="VALUE">${v}</value>%NEXT%</block>`;
const ADD = (n, d) => `<block type="math_change">${VF(n)}<value name="DELTA">${N(d)}</value>%NEXT%</block>`;
const JOIN = parts => `<block type="text_join"><mutation items="${parts.length}"></mutation>${parts.map((p, i) => `<value name="ADD${i}">${p}</value>`).join('')}</block>`;
const SHOW = v => `<block type="new_text_show"><value name="text">${v}</value>%NEXT%</block>`;
const PHOTO = side => `<block type="bit_photocell_val"><field name="name_">${side}</field></block>`;
const PITCH = `<block type="mpu9250_val"><field name="val_">angVals[1]</field></block>`;
const BTN = (btn, body, note) => `<block type="bit_button_event"><field name="var_">${btn}</field><field name="event_">pressed</field>${note}<statement name="do_">${seq(body)}</statement>%NEXT%</block>`;

// 展示區裏的「隱藏壞圖片」：圖片載入失敗時執行 onerror 的程式。
// iframe 要加 credentialless：Web:Bit 頁面有安全設定（COEP），普通網頁不加這個會被擋住、顯示壞圖示。
// 第一次：建立遊戲畫面（iframe），並接收遊戲傳回的 LED 圖案交給板子。
// 之後每次：把最新數值傳給遊戲。
const JS_A = "var w=window,d=document,f=d.getElementById('ghf');"
  + "if(!f){f=d.createElement('iframe');f.id='ghf';f.setAttribute('credentialless','');f.src='" + GAME + "';f.allow='autoplay';"
  + "f.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;border:0;z-index:999;background:#000';d.body.appendChild(f);"
  + "w.addEventListener('message',function(e){if(e.origin!=='" + GAME_ORIGIN + "'||!e.data||!e.data.ghLed||!w._board_)return;"
  + "try{var m=w._board_._bit_matrix_;if(e.data.ghLed==='off')m.off();else m.setColor(e.data.ghLed)}catch(x){}})}"
  + "if(f.contentWindow)f.contentWindow.postMessage({gh:1,l:";
const MSG = [
  T(`<img src="data:," style="display:none" data-n="`), GET('序號'), T(`" onerror="${JS_A}`),
  GET('左光感'), T(',r:'), GET('右光感'), T(',p:'), GET('傾斜'), T(',a:'), GET('A次數'), T(',b:'), GET('B次數'),
  T(`},'${GAME_ORIGIN}')">`)
];

const sense = `<block type="mpu9250_detected">${NOTE('③ 每 0.1 秒：讀左右光感和左右傾斜（pitch），把數值傳給遊戲畫面。手電筒越近，光感數值越大＝燈越亮；板子向左／右傾斜＝燈光向左／右。', 100)}<statement name="do_">${seq([
  SET('左光感', PHOTO('_l_')),
  SET('右光感', PHOTO('_r_')),
  SET('傾斜', PITCH),
  ADD('序號', 1),
  SHOW(JOIN(MSG))
])}</statement>%NEXT%</block>`;

const start = seq([
  SET('A次數', N(0), NOTE('① 開始：A、B 鍵次數歸零', 50)),
  SET('B次數', N(0)),
  SET('序號', N(0)),
  `<block type="demo_monster_stage_max">%NEXT%</block>`,
  `<block type="demo_monster_display"><field name="name_">all</field><field name="type_">hide</field>%NEXT%</block>`,
  BTN('_bit_btnA_', [ADD('A次數', 1)], NOTE('② 按 A：耗電層級 −1（遊戲看到次數增加就調低）', 60)),
  BTN('_bit_btnB_', [ADD('B次數', 1)], NOTE('② 按 B：耗電層級 +1', 50)),
  sense
]);

// 一按「執行」就先顯示遊戲畫面（不用等板子連上）。板子未上線時，開發板積木裏面的程式不會開始，
// 以前畫面會一片空白，看不出是否在運作。
const JS_OPEN = JS_A.slice(0, JS_A.indexOf('if(f.contentWindow)'));
const openFirst = `<block type="new_text_show" x="20" y="20">${NOTE('⓪ 一按「執行」就先打開遊戲畫面；板子連上後，燈光才會由板子控制。', 60)}<value name="text">${T(`<img src="data:," style="display:none" onerror="${JS_OPEN}">`)}</value></block>`;

const board = `<block type="board" x="20" y="140"><field name="type_">wifi</field><field name="device_">請填 Device ID</field>${NOTE('鬼屋大探險（積木版）：先在這裏填板子的 Device ID，再按「執行」。遊戲畫面會在右邊展示區出現（可按放大）。', 80)}<statement name="callbacks_">${start}</statement></block>`;

const xml = `<xml xmlns="https://developers.google.com/blockly/xml"><variables>${VARS.map((v, i) => `<variable id="v${i}">${v}</variable>`).join('')}</variables>${openFirst}${board}</xml>`;

if (require.main === module) {
  const out = path.join(__dirname, '鬼屋大探險-積木版.xml');
  fs.writeFileSync(out, xml, 'utf8');
  console.log('saved', out, xml.length);
}
module.exports = xml;
