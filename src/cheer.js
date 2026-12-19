// First line follows the actual venue. The other nine use the current
// count (#) or the remaining distance (+) to the next 50 (@).
const lines = {
  ja: '体が温まった！|ライブ開幕！|もうすぐ青い光！|青に乗れ！|ゲート突破！|音が近い！|重低音だ！|客席まで届け！|みんな見えてる？|アーチ点灯！|光をくぐれ！|宙にきらめく！|あと10で400！|王冠はまだ輝く！|#回転、絶好調！|#まで来た！|#、まだまだ！|#回転、見た？|#！次は@！|@まであと+！|あと+で@だ！|#、止まらない！|#回転、最高！',
  en: 'Warmed up!|Live now!|Blue lights ahead!|Ride the blue!|Through the gates!|Hear that bass?|Bass drop!|Fill those seats!|I see you all!|Arch lit!|Under the lights!|Look at that shine!|390! 10 to 400!|Still crowned!|# on fire!|Made it to #!|# and counting!|See that #?|# → @!|+ to @!|Just + more for @!|# nonstop!|# feels good!',
  es: '¡En calor!|¡En vivo!|¡Ya viene el azul!|¡Todo azul!|¡Pasé el portal!|¡Qué ritmo!|¡Qué bajos!|¡Llenen las gradas!|¡Los veo!|¡Arco encendido!|¡Bajo las luces!|¡Cómo brilla!|390! ¡Faltan 10 para 400!|¡Sigue la corona!|¡# a tope!|¡Llegué a #!|¡# y contando!|¿Viste esas #?|# → @|¡Faltan + para @!|#! ¡Solo + más!|¡# sin parar!|¡# de lujo!',
  'pt-BR':
    'Já aqueci!|Ao vivo!|Vem aí o azul!|Tudo azul!|Passei pelo portal!|Que ritmo!|Olha o grave!|Encham as bancadas!|Tô vendo vocês!|Arco aceso!|Sob as luzes!|Que brilho!|390! Faltam 10 pra 400!|A coroa é minha!|# no gás!|Cheguei a #!|# e subindo!|Viu esses #?|# → @|Faltam + pra @!|#! Só mais +!|# sem parar!|# demais!',
  'zh-Hans':
    '热身完毕！|开演了！|蓝光要来了！|跟上蓝光！|穿过大门！|听见鼓点了吗？|低音震撼！|坐满看台吧！|看到大家了！|拱门亮了！|穿过光芒！|闪闪发亮！|390! 还差10圈到400！|皇冠还在闪耀！|#圈，状态好！|到#了！|#圈，继续！|看到#了吗？|#，下个@！|离@还差+！|#! 再来+圈！|#，停不下！|#圈，真棒！',
  'zh-Hant':
    '暖身完畢！|開演了！|藍光要來了！|跟上藍光！|穿過大門！|聽見鼓點了嗎？|低音震撼！|坐滿看台吧！|看到大家了！|拱門亮了！|穿過光芒！|閃閃發亮！|390! 還差10圈到400！|皇冠還在閃耀！|#圈，狀態好！|到#了！|#圈，繼續！|看到#了嗎？|#，下個@！|離@還差+！|#! 再來+圈！|#，停不下！|#圈，真棒！',
  fr: 'Bien échauffé !|En direct !|Le bleu arrive !|Tout en bleu !|Portail franchi !|Quel rythme !|Les basses !|Tous en tribune !|Je vous vois !|Arche allumée !|Sous les spots !|Ça brille !|390! Encore 10 pour 400 !|Toujours la couronne !|# à fond !|Déjà # !|# et ça monte !|Tu as vu ce # ?|# → @|Encore + pour @ !|#! Plus que + !|# sans arrêt !|# au top !',
  de: 'Aufgewärmt!|Jetzt live!|Gleich wird’s blau!|Alles blau!|Durchs Tor!|Hörst du das?|Was für ein Bass!|Auf die Tribüne!|Ich sehe euch!|Lichtbogen an!|Im Rampenlicht!|Das funkelt!|390! Noch 10 bis 400!|Die Krone bleibt!|# mit Vollgas!|Schon #!|# und weiter!|# gesehen?|# → @|Noch + bis @!|#! Nur noch +!|# ohne Pause!|# wie im Traum!',
  ko: '몸 풀렸다!|공연 시작!|곧 파란 조명!|파란빛을 타자!|게이트 통과!|박자 들려?|묵직한 저음!|관중석을 채워!|다들 보여!|아치 점등!|빛을 뚫고!|반짝인다!|390! 400까지 10번!|왕관은 내 거!|#회전 신난다!|벌써 #!|# 계속 가자!|# 봤어?|# 다음은 @!|@까지 +!|#! +번만 더!|# 멈추지 마!|# 최고!',
  ru: 'Разогрелся!|Начали шоу!|Скоро синий свет!|Всё синее!|Через ворота!|Слышишь бит?|Вот это бас!|Все на трибуны!|Вижу вас!|Арка горит!|Под огнями!|Как блестит!|390! Ещё 10 до 400!|Корона моя!|# на взлёте!|Уже #!|# и дальше!|Видел #?|# → @|Ещё + до @!|#! Осталось +!|# без пауз!|# супер!',
  it: 'Ci siamo scaldati!|Dal vivo!|Arriva il blu!|Tutto blu!|Oltre il portale!|Senti il ritmo?|Che bassi!|Tutti in tribuna!|Vi vedo!|Arco acceso!|Sotto le luci!|Che splendore!|390! Altri 10 per 400!|La corona è mia!|# a tutto gas!|Già #!|# e avanti!|Hai visto #?|# → @|Ne mancano + per @!|#! Solo altri +!|# senza sosta!|# da sogno!',
  id: 'Sudah panas!|Mulai tampil!|Biru sebentar lagi!|Serba biru!|Lewati gerbang!|Dengar iramanya?|Basnya mantap!|Penuhi tribun!|Kalian terlihat!|Gapura menyala!|Di bawah lampu!|Berkilau!|390! 10 lagi ke 400!|Masih bermahkota!|# menyala!|Sudah #!|# terus naik!|Lihat # tadi?|# → @|+ lagi ke @!|#! Tinggal +!|# tanpa henti!|# keren!',
  tr: 'Isındım!|Canlı yayında!|Mavi geliyor!|Her yer mavi!|Kapıdan geçtim!|Ritmi duy!|Şu basa bak!|Tribünler dolsun!|Sizi görüyorum!|Kemer ışıl ışıl!|Işıklar altında!|Parlıyor!|390! 400’e son 10!|Taç hâlâ bende!|# tam gaz!|Şimdiden #!|# ve devam!|# gördün mü?|# → @|Hedef @, kalan +!|#! Son +!|# durmadan!|# harika!',
  vi: 'Nóng máy rồi!|Lên sân khấu!|Sắp có đèn xanh!|Xanh rực!|Qua cổng rồi!|Nghe nhịp chưa?|Trầm thật sâu!|Lấp đầy khán đài!|Thấy mọi người rồi!|Vòm sáng rồi!|Dưới ánh đèn!|Lấp lánh!|390! Còn 10 là 400!|Vẫn giữ vương miện!|# bùng cháy!|Đã đến #!|# tiếp tục!|Thấy # chưa?|# → @|Còn + đến @!|#! Chỉ + nữa!|# không nghỉ!|# tuyệt quá!',
  th: 'อุ่นเครื่องแล้ว!|เริ่มโชว์!|ไฟสีฟ้าใกล้มาแล้ว!|ฟ้าทั้งเวที!|ผ่านประตูแล้ว!|ได้ยินจังหวะไหม?|เบสหนักมาก!|เต็มอัฒจันทร์เลย!|เห็นทุกคนแล้ว!|ซุ้มไฟสว่าง!|ใต้แสงไฟ!|ระยิบระยับ!|390! อีก 10 ถึง 400!|มงกุฎยังอยู่!|# สุดแรง!|ถึง # แล้ว!|# ไปต่อ!|เห็น # ไหม?|# → @|อีก + ถึง @!|#! แค่อีก +!|# ไม่หยุด!|# สุดยอด!',
}
// Tailor nine more Japanese reactions to what is on stage at that instant.
const reactions = [
  '床の感触、いいね！|まずは30！|練習の成果だ！|調子出てきた！|あと20で開演！|軸が見えた！|ここから本番！|30回転、軽い！|まだ準備運動！',
  '60回転、乗ってきた！|音に合わせろ！|いいリズム！|フロアが響く！|小さな箱から！|ライトが熱い！|ここで魅せる！|音をつかんだ！|もう倍の60！',
  'あと10で延長！|100が見えた！|90回転、あと一息！|次は青の世界！|一気に3桁へ！|青まで10！|もうすぐ100！|5秒をつかめ！|90まで来た！',
  '120回転、快調！|青がまぶしい！|パネルが光る！|最初の延長だ！|次はゲートだ！|150まで30！|光を追い越せ！|青いステージ！|この青、好きだ！',
  '150回転達成！|門が開いた！|光のトンネル！|次は重低音！|あと50で200！|奥まで見える！|門をくぐれ！|ここが150！|光の中へ！',
  '200まで20！|次の延長へ！|180、まだいける！|音が迫ってる！|あと20で5秒！|ゲートの先へ！|門の向こうは？|もうすぐ大音量！|180回転、続行！',
  '210まで来た！|スピーカー全開！|ビートが体に響く！|柱も揺れそう！|もう2回延長！|客席まで40！|音を飛び越せ！|低音に合わせて！|両側から来る！',
  'あと10で客席！|240、声出して！|次は観客だ！|みんな待ってて！|250が見えた！|客席が近い！|歓声まで10！|もっと響かせろ！|待ってろ、250！',
  '270、ありがとう！|客席が光ってる！|アーチまで30！|手を振って！|300が見えた！|声が聞こえる！|もっと応援して！|満員だ！|次の5秒まで30！',
  '300、やった！|延長3回目！|あと1で煙だ！|光の橋だ！|300回転達成！|アーチを見て！|5秒ゲット！|次は350！|光に包まれた！',
  '330、煙の中へ！|煙が踊ってる！|あと20で350！|足元がかすむ！|アーチが輝く！|煙を巻き上げろ！|次は反射板だ！|光と煙の中！|350が近い！',
  '360回転だ！|あと40で王冠！|鏡が浮いてる！|光が跳ね返る！|金色まで40！|王冠が見えた！|輝きが増した！|次は大舞台！|400まで40！',
  '王冠まで10！|390、あと少し！|金色まで10！|次で大舞台！|あと10で4度目！|400が目の前！|王冠に手が届く！|ラスト10で金色！|390、王冠へ！',
].map((row) => row.split('|'))

export function candidates(n, language) {
  const all = lines[language].split('|')
  if (language === 'ja' && n <= 390) return [all[n / 30 - 1], ...reactions[n / 30 - 1]]
  const next = n + 50 - (n % 50)
  return [all[Math.min(13, n / 30 - 1)], ...all.slice(14)].map((s) =>
    s
      .replace('#', n)
      .replace('@', next)
      .replace('+', next - n),
  )
}

export function cheers(el) {
  let last = 0
  return (round) => {
    if (!round) last = 0
    const n = Math.floor((round?.spins ?? 0) / 30) * 30
    const hidden = !n || !!round.end || round.time - round.cheerAt >= 1.46
    if (el.hidden !== hidden) el.hidden = hidden
    if (!el.hidden && n !== last) {
      last = n
      const slot = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] * 10) / 2 ** 32)
      el.textContent = candidates(n, document.documentElement.lang)[slot]
    }
  }
}
