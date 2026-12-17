const fields =
  'language title best unit play share lab swipe boost portrait resume result record again home reload close copy copied hook'.split(
    ' ',
  )
const translations = {
  ja: '日本語|ヘッドスピナー|自己ベスト|回転|遊ぶ|Xでシェア|その他のゲーム|左右にスワイプでスタート|加速|縦向きにしてください|再開|今回の記録|更新！|もう一度|ホーム|再読み込み|閉じる|コピー|コピーしました|横に払って回し、傾いたら反対側をタップ！',
  en: 'English|Head Spinner|Personal best|spins|Play|Share on X|Other games|Swipe left or right to start|Boost|Turn your phone upright|Resume|Your score|New best!|Play again|Home|Reload|Close|Copy|Copied|Swipe to spin. Tap the opposite side when you lean!',
  es: 'Español|Head Spinner|Récord personal|vueltas|Jugar|Compartir en X|Otros juegos|Desliza a izquierda o derecha|Acelerar|Pon el teléfono en vertical|Continuar|Tu puntuación|¡Nuevo récord!|Otra vez|Inicio|Recargar|Cerrar|Copiar|Copiado|Desliza para girar. ¡Toca el lado opuesto al inclinarte!',
  'pt-BR':
    'Português (BR)|Head Spinner|Recorde pessoal|giros|Jogar|Compartilhar no X|Outros jogos|Deslize para a esquerda ou direita|Acelerar|Coloque o celular na vertical|Continuar|Sua pontuação|Novo recorde!|Jogar de novo|Início|Recarregar|Fechar|Copiar|Copiado|Deslize para girar. Ao inclinar, toque no lado oposto!',
  'zh-Hans':
    '简体中文|头转高手|个人最佳|圈|开始游戏|分享到 X|其他游戏|左右滑动开始|加速|请竖屏操作|继续|本次成绩|新纪录！|再来一次|首页|重新加载|关闭|复制|已复制|横滑旋转，倾斜时点击另一侧！',
  fr: 'Français|Head Spinner|Record personnel|tours|Jouer|Partager sur X|Autres jeux|Balayez à gauche ou à droite|Accélérer|Tenez le téléphone à la verticale|Reprendre|Votre score|Nouveau record !|Rejouer|Accueil|Recharger|Fermer|Copier|Copié|Balayez pour tourner. Touchez le côté opposé en cas de déséquilibre !',
  de: 'Deutsch|Head Spinner|Bestleistung|Drehungen|Spielen|Auf X teilen|Weitere Spiele|Zum Start seitlich wischen|Beschleunigen|Halte dein Handy hochkant|Fortsetzen|Dein Ergebnis|Neuer Rekord!|Nochmal|Startseite|Neu laden|Schließen|Kopieren|Kopiert|Wische zum Drehen. Kippst du, tippe auf die Gegenseite!',
  ko: '한국어|헤드 스피너|개인 최고|회전|플레이|X에 공유|다른 게임|좌우로 밀어 시작|가속|세로로 돌려 주세요|계속|이번 기록|신기록!|다시 하기|홈|새로고침|닫기|복사|복사 완료|옆으로 밀어 돌리고 기울면 반대쪽을 탭하세요!',
  ru: 'Русский|Head Spinner|Личный рекорд|оборотов|Играть|Поделиться в X|Другие игры|Проведите влево или вправо|Ускорение|Поверните телефон вертикально|Продолжить|Ваш результат|Рекорд!|Ещё раз|Главная|Обновить|Закрыть|Копировать|Скопировано|Проведите вбок для вращения. При наклоне нажмите с другой стороны!',
  it: 'Italiano|Head Spinner|Record personale|giri|Gioca|Condividi su X|Altri giochi|Scorri a sinistra o a destra|Accelera|Metti il telefono in verticale|Riprendi|Punteggio|Nuovo record!|Rigioca|Inizio|Ricarica|Chiudi|Copia|Copiato|Scorri per girare. Se ti inclini, tocca il lato opposto!',
  'zh-Hant':
    '繁體中文|頭轉高手|個人最佳|圈|開始遊戲|分享到 X|其他遊戲|左右滑動開始|加速|請直向使用手機|繼續|本次成績|新紀錄！|再玩一次|首頁|重新載入|關閉|複製|已複製|橫滑旋轉，傾斜時點擊另一側！',
  id: 'Bahasa Indonesia|Head Spinner|Rekor pribadi|putaran|Main|Bagikan di X|Game lainnya|Geser ke kiri atau kanan|Percepat|Tegakkan ponsel|Lanjutkan|Skor Anda|Rekor baru!|Main lagi|Beranda|Muat ulang|Tutup|Salin|Disalin|Geser untuk berputar. Saat miring, ketuk sisi seberang!',
  tr: 'Türkçe|Head Spinner|Kişisel rekor|tur|Oyna|X’te paylaş|Diğer oyunlar|Sağa veya sola kaydır|Hızlan|Telefonu dik tut|Devam et|Puanın|Yeni rekor!|Tekrar oyna|Ana sayfa|Yenile|Kapat|Kopyala|Kopyalandı|Dönmek için kaydır. Eğilince karşı tarafa dokun!',
  vi: 'Tiếng Việt|Head Spinner|Kỷ lục cá nhân|vòng|Chơi|Chia sẻ lên X|Trò chơi khác|Vuốt sang trái hoặc phải|Tăng tốc|Giữ điện thoại theo chiều dọc|Tiếp tục|Điểm của bạn|Kỷ lục mới!|Chơi lại|Trang chủ|Tải lại|Đóng|Sao chép|Đã sao chép|Vuốt để xoay. Khi nghiêng, chạm vào phía đối diện!',
  th: 'ไทย|Head Spinner|สถิติส่วนตัว|รอบ|เล่น|แชร์บน X|เกมอื่น ๆ|ปัดซ้ายหรือขวาเพื่อเริ่ม|เร่งความเร็ว|ถือโทรศัพท์แนวตั้ง|เล่นต่อ|คะแนนครั้งนี้|สถิติใหม่!|เล่นอีกครั้ง|หน้าหลัก|โหลดใหม่|ปิด|คัดลอก|คัดลอกแล้ว|ปัดเพื่อหมุน เมื่อเอียงให้แตะฝั่งตรงข้าม!',
}
const statusLabels = {
  ja: '消音|音量|ダンサーを読み込み中…|通信に失敗しました。|人物データが破損しています。|3D表示が停止しました。再読み込みしてください。',
  en: 'Mute|Volume|Loading dancer…|Connection failed.|Dancer data is damaged.|3D rendering failed. Please reload.',
  es: 'Silenciar|Volumen|Cargando bailarín…|Error de conexión.|Datos del bailarín dañados.|Vista 3D no disponible.',
  'pt-BR': 'Silenciar|Volume|Carregando dançarino…|Falha na conexão.|Dados do dançarino corrompidos.|Exibição 3D indisponível.',
  'zh-Hans': '静音|音量|正在加载舞者…|连接失败。|舞者数据损坏。|无法显示3D画面。',
  fr: 'Couper le son|Volume|Chargement du danseur…|Échec de connexion.|Données du danseur endommagées.|Affichage 3D indisponible.',
  de: 'Stummschalten|Lautstärke|Tänzer wird geladen…|Verbindung fehlgeschlagen.|Tänzerdaten beschädigt.|3D-Anzeige nicht verfügbar.',
  ko: '음소거|음량|댄서 불러오는 중…|연결에 실패했습니다.|댄서 데이터가 손상되었습니다.|3D 표시를 사용할 수 없습니다.',
  ru: 'Отключить звук|Громкость|Загрузка танцора…|Ошибка соединения.|Данные танцора повреждены.|3D недоступно.',
  it: 'Disattiva audio|Volume|Caricamento ballerino…|Connessione non riuscita.|Dati del ballerino danneggiati.|Vista 3D non disponibile.',
  'zh-Hant': '靜音|音量|正在載入舞者…|連線失敗。|舞者資料損毀。|無法顯示3D畫面。',
  id: 'Bisukan|Volume|Memuat penari…|Koneksi gagal.|Data penari rusak.|Tampilan 3D tidak tersedia.',
  tr: 'Sessize al|Ses düzeyi|Dansçı yükleniyor…|Bağlantı kurulamadı.|Dansçı verileri bozuk.|3D görüntüleme kullanılamıyor.',
  vi: 'Tắt tiếng|Âm lượng|Đang tải vũ công…|Lỗi kết nối.|Dữ liệu vũ công bị hỏng.|Không thể hiển thị 3D.',
  th: 'ปิดเสียง|ระดับเสียง|กำลังโหลดนักเต้น…|เชื่อมต่อไม่สำเร็จ|ข้อมูลนักเต้นเสียหาย|ไม่สามารถแสดงผล 3D ได้',
}
fields.push('mute','volume','preparing','network','corrupt','graphics')
const playLabels = {
  ja: '保存できません。このまま遊べます。|もう少し大きく横に払ってください|表示が止まりました。横に払って再挑戦|この端末では3D機能を利用できません。|反対側の円の中心をタップ',
  en: 'Storage unavailable. You can still play.|Swipe further sideways|Display stalled. Swipe to retry.|3D is unsupported on this device.|Tap the center of the opposite circle',
  es: 'No se puede guardar. Puedes jugar.|Desliza más hacia los lados|Imagen detenida. Desliza para repetir.|Este dispositivo no admite 3D.|Toca el centro del círculo opuesto',
  'pt-BR': 'Não foi possível salvar. Pode jogar.|Deslize mais para o lado|Tela travada. Deslize para repetir.|Este dispositivo não suporta 3D.|Toque no centro do círculo oposto',
  'zh-Hans': '无法保存，仍可继续玩。|横向滑远一点|画面停顿，请横滑重试|此设备不支持3D。|点击另一侧的圆心',
  fr: 'Sauvegarde impossible. Jeu disponible.|Balaye plus loin sur le côté|Image figée. Balaye pour réessayer.|Cet appareil ne gère pas la 3D.|Touche le centre du cercle opposé',
  de: 'Speichern fehlgeschlagen. Spielen möglich.|Wische weiter zur Seite|Bild pausiert. Zum Neustart wischen.|Dieses Gerät unterstützt kein 3D.|Tippe in die gegenüberliegende Kreismitte',
  ko: '저장할 수 없습니다. 계속 플레이할 수 있어요.|옆으로 더 길게 밀어 주세요|화면 멈춤. 밀어서 다시 도전|이 기기는 3D를 지원하지 않습니다.|반대편 원 중앙을 누르세요',
  ru: 'Сохранение недоступно. Можно играть.|Проведи дальше вбок|Экран завис. Проведи для повтора.|Устройство не поддерживает 3D.|Нажми на центр круга напротив',
  it: 'Salvataggio non disponibile. Puoi giocare.|Scorri più a lato|Schermo bloccato. Scorri per riprovare.|3D non supportato sul dispositivo.|Tocca il centro del cerchio opposto',
  'zh-Hant': '無法儲存，仍可遊玩。|橫向滑遠一點|畫面停頓，請橫滑重試|此裝置不支援3D。|點擊另一側的圓心',
  id: 'Tidak bisa menyimpan. Tetap bisa bermain.|Geser lebih jauh ke samping|Layar macet. Geser untuk mengulang.|Perangkat tidak mendukung 3D.|Ketuk pusat lingkaran di sisi berlawanan',
  tr: 'Kaydedilemiyor. Oynayabilirsin.|Yana doğru daha uzun kaydır|Ekran dondu. Tekrar kaydır.|Bu cihaz 3D desteklemiyor.|Karşıdaki dairenin ortasına dokun',
  vi: 'Không lưu được. Vẫn có thể chơi.|Vuốt ngang xa hơn|Màn hình bị treo. Vuốt để thử lại.|Thiết bị không hỗ trợ 3D.|Chạm tâm vòng tròn phía đối diện',
  th: 'บันทึกไม่ได้ ยังเล่นได้|ปัดไปด้านข้างให้ไกลขึ้น|ภาพค้าง ปัดเพื่อลองอีกครั้ง|อุปกรณ์นี้ไม่รองรับ 3D|แตะกลางวงกลมฝั่งตรงข้าม',
}
fields.push('storage','longer','interrupted','unsupported','target')
const scoreLabels = {
  ja: '点|秒|画像でシェア|画像を保存',
  en: 'pts|s|Share image|Save image',
  es: 'pts|s|Compartir imagen|Guardar imagen',
  'pt-BR': 'pts|s|Compartilhar imagem|Salvar imagem',
  'zh-Hans': '分|秒|分享图片|保存图片',
  fr: 'pts|s|Partager l’image|Enregistrer l’image',
  de: 'Pkt.|s|Bild teilen|Bild speichern',
  ko: '점|초|이미지 공유|이미지 저장',
  ru: 'очк.|с|Поделиться картинкой|Сохранить картинку',
  it: 'pt|s|Condividi immagine|Salva immagine',
  'zh-Hant': '分|秒|分享圖片|儲存圖片',
  id: 'poin|d|Bagikan gambar|Simpan gambar',
  tr: 'puan|sn|Görseli paylaş|Görseli kaydet',
  vi: 'điểm|giây|Chia sẻ ảnh|Lưu ảnh',
  th: 'แต้ม|วิ|แชร์รูปภาพ|บันทึกรูปภาพ',
}
fields.push('pts', 'seconds', 'imageShare', 'saveImage')
export const languages = Object.fromEntries(
  Object.entries(translations).map(([id, s]) => {
    const values = (s + '|' + statusLabels[id] + '|' + playLabels[id] + '|' + scoreLabels[id]).split('|')
    if (values.length !== fields.length) throw Error(id)
    return [id, Object.fromEntries(fields.map((key, i) => [key, values[i]]))]
  }),
)
export function locale(saved, browser) {
  if (Object.hasOwn(languages, saved)) return saved
  for (const id of browser) {
    const [base] = id.toLowerCase().split('-')
    if (base === 'pt') return 'pt-BR'
    if (base === 'zh') return /hant|tw|hk|mo/i.test(id) ? 'zh-Hant' : 'zh-Hans'
    if (Object.hasOwn(languages, base)) return base
  }
  return 'en'
}

// Keep the wire/audio codes independent of what is read or spoken by the UI.
const feedback = {
  ja: '言語|グレイト！|ナイス！|バッド！|タイムアップ|自己ベストはこの端末に保存します。実験場の集計用にプレイ回数だけを記録します。|画像を再作成',
  en: 'Language|Great!|Nice!|Bad!|Time up!|Personal bests stay on this device. Only plays are logged for the Lab.|Recreate image|spin|pt',
  es: 'Idioma|¡Genial!|¡Bien!|¡Fallo!|¡Tiempo!|Tus récords se guardan en este dispositivo. El laboratorio solo cuenta partidas.|Volver a crear la imagen|vuelta|pt',
  'pt-BR': 'Idioma|Ótimo!|Boa!|Errou!|Tempo!|Seus recordes ficam neste dispositivo. O laboratório só conta partidas.|Recriar imagem|giro|pt',
  'zh-Hans': '语言|太棒了！|不错！|失误！|时间到！|个人最佳保存在本机。实验室只统计游戏次数。|重新生成图片',
  fr: 'Langue|Super !|Bien !|Raté !|Terminé !|Vos records restent sur cet appareil. Le labo ne compte que les parties.|Recréer l’image|tour|pt',
  de: 'Sprache|Klasse!|Gut!|Daneben!|Zeit um!|Bestwerte bleiben auf diesem Gerät. Das Labor zählt nur Spiele.|Bild neu erstellen|Drehung',
  ko: '언어|최고!|좋아요!|실패!|시간 종료|최고 기록은 이 기기에 저장됩니다. 실험실에서는 플레이 횟수만 집계합니다.|이미지 다시 만들기',
  ru: 'Язык|Супер!|Хорошо!|Мимо!|Время!|Рекорды хранятся на устройстве. Лаборатория учитывает только число игр.|Создать изображение заново|оборот',
  it: 'Lingua|Ottimo!|Bene!|Errore!|Tempo!|I record restano su questo dispositivo. Il laboratorio conta solo le partite.|Ricrea immagine|giro',
  'zh-Hant': '語言|太棒了！|不錯！|失誤！|時間到！|個人最佳保存在本機。實驗室只統計遊玩次數。|重新產生圖片',
  id: 'Bahasa|Hebat!|Bagus!|Luput!|Waktu habis!|Rekor tersimpan di perangkat ini. Lab hanya menghitung jumlah permainan.|Buat ulang gambar',
  tr: 'Dil|Harika!|Güzel!|Kaçtı!|Süre doldu!|Rekorlar bu cihazda saklanır. Laboratuvar yalnızca oyun sayısını kaydeder.|Görseli yeniden oluştur',
  vi: 'Ngôn ngữ|Tuyệt!|Tốt!|Trượt!|Hết giờ!|Kỷ lục lưu trên thiết bị này. Phòng thí nghiệm chỉ đếm số lượt chơi.|Tạo lại ảnh',
  th: 'ภาษา|ยอดเยี่ยม!|ดีมาก!|พลาด!|หมดเวลา!|บันทึกสถิติส่วนตัวในอุปกรณ์นี้ ห้องทดลองนับเฉพาะจำนวนครั้งที่เล่น|สร้างภาพใหม่',
}
for (const [id, labels] of Object.entries(languages)) {
  const [selector, great, NICE, bad, time, notice, rebuild, one, point] = feedback[id].split('|')
  Object.assign(labels, { selector, great, NICE, bad, 'TIME UP': time, notice, rebuild })
  const rules = new Intl.PluralRules(id)
  labels.spinUnit = n => {
    const form = rules.select(n)
    if (id === 'ru' && form === 'few') return 'оборота'
    return form === 'one' && one ? one : labels.unit
  }
  labels.pointUnit = n => point && rules.select(n) === 'one' ? point : labels.pts
}

const contactStatus = {
  ja: '円外・指を離す|円外・もう一度|判定中…|転倒',
  en: 'Miss · Lift finger|Miss · Tap again|Checking…|Fell',
  es: 'Fuera · Suelta|Fuera · Repite|Revisando…|Caída',
  'pt-BR': 'Fora · Solte|Fora · Tente de novo|Verificando…|Queda',
  'zh-Hans': '圈外 · 松手|圈外 · 再点|判定中…|摔倒',
  fr: 'Raté · Relâche|Raté · Réessaie|Vérification…|Chute',
  de: 'Daneben · Loslassen|Daneben · Nochmal|Prüfung…|Sturz',
  ko: '빗나감 · 손 떼기|빗나감 · 다시 탭|판정 중…|넘어짐',
  ru: 'Мимо · Отпусти|Мимо · Ещё раз|Проверка…|Падение',
  it: 'Fuori · Rilascia|Fuori · Riprova|Verifica…|Caduta',
  'zh-Hant': '圈外 · 放手|圈外 · 再點|判定中…|跌倒',
  id: 'Luput · Lepaskan|Luput · Ketuk lagi|Memeriksa…|Jatuh',
  tr: 'Iska · Bırak|Iska · Tekrar dokun|Kontrol…|Düştün',
  vi: 'Trượt · Nhấc tay|Trượt · Chạm lại|Đang xét…|Ngã',
  th: 'พลาด · ยกนิ้ว|พลาด · แตะอีกครั้ง|กำลังตรวจ…|ล้ม',
}
for (const [id, labels] of Object.entries(languages)) {
  const [lift, retap, checking, fell] = contactStatus[id].split('|')
  Object.assign(labels, { lift, retap, checking, fell })
}

const alternative = {
  ja: 'キー操作|← → で開始（毎秒2.4回転）。Bで加速。円の位置を Q ↖ E ↗ A ↙ D ↘ から選びます。中心から半径の半分で判定。Escで開始前に戻る。|左上|右上|左下|右下',
  en: 'Controls|← → start at 2.4 spins/s. B boosts. Choose the circle with Q ↖ E ↗ A ↙ D ↘. Aim is half a radius off center. Esc goes back before starting.|Top left|Top right|Bottom left|Bottom right',
  es: 'Teclas|← → inicia a 2,4 vueltas/s. B acelera. Elige el círculo con Q ↖ E ↗ A ↙ D ↘. Precisión a medio radio del centro. Esc vuelve antes de empezar.|Arriba izquierda|Arriba derecha|Abajo izquierda|Abajo derecha',
  'pt-BR': 'Teclas|← → inicia a 2,4 voltas/s. B acelera. Escolha o círculo com Q ↖ E ↗ A ↙ D ↘. Mira a meio raio do centro. Esc volta antes de iniciar.|Superior esquerda|Superior direita|Inferior esquerda|Inferior direita',
  'zh-Hans': '按键|← → 开始（每秒2.4圈）。B 加速。用 Q ↖ E ↗ A ↙ D ↘ 选择圆圈位置，按距中心半个半径计分。开始前按 Esc 返回。|左上|右上|左下|右下',
  'zh-Hant': '按鍵|← → 開始（每秒2.4圈）。B 加速。以 Q ↖ E ↗ A ↙ D ↘ 選擇圓圈位置，按距中心半個半徑計分。開始前按 Esc 返回。|左上|右上|左下|右下',
  fr: 'Touches|← → démarre à 2,4 tours/s. B accélère. Choisis le cercle avec Q ↖ E ↗ A ↙ D ↘. Visée à un demi-rayon du centre. Échap revient avant le départ.|Haut gauche|Haut droite|Bas gauche|Bas droite',
  de: 'Tasten|← → startet mit 2,4 U/s. B beschleunigt. Kreis mit Q ↖ E ↗ A ↙ D ↘ wählen. Abstand zur Mitte ist der halbe Radius. Esc geht vor dem Start zurück.|Oben links|Oben rechts|Unten links|Unten rechts',
  ko: '키 조작|← → 시작(초당 2.4회전). B 가속. Q ↖ E ↗ A ↙ D ↘ 로 원의 위치를 고르세요. 중심에서 반지름의 절반 거리로 판정합니다. 시작 전 Esc로 돌아갑니다.|왼쪽 위|오른쪽 위|왼쪽 아래|오른쪽 아래',
  ru: 'Клавиши|← → старт с 2,4 об/с. B ускоряет. Выберите круг Q ↖ E ↗ A ↙ D ↘. Точка на половине радиуса от центра. Esc назад до старта.|Слева вверху|Справа вверху|Слева внизу|Справа внизу',
  it: 'Tasti|← → avvia a 2,4 giri/s. B accelera. Scegli il cerchio con Q ↖ E ↗ A ↙ D ↘. Mira a mezzo raggio dal centro. Esc torna indietro prima di iniziare.|Alto a sinistra|Alto a destra|Basso a sinistra|Basso a destra',
  id: 'Tombol|← → mulai 2,4 putaran/detik. B mempercepat. Pilih lingkaran dengan Q ↖ E ↗ A ↙ D ↘. Bidikan berjarak setengah jari-jari dari pusat. Esc kembali sebelum mulai.|Kiri atas|Kanan atas|Kiri bawah|Kanan bawah',
  tr: 'Tuşlar|← → ile 2,4 tur/sn hızla başla. B hızlandırır. Q ↖ E ↗ A ↙ D ↘ ile daireyi seç. Hedef merkezden yarım yarıçap uzakta. Başlamadan Esc ile dön.|Sol üst|Sağ üst|Sol alt|Sağ alt',
  vi: 'Phím|← → bắt đầu với 2,4 vòng/giây. B tăng tốc. Chọn vòng tròn bằng Q ↖ E ↗ A ↙ D ↘. Điểm chạm cách tâm nửa bán kính. Esc trở về trước khi chơi.|Trên trái|Trên phải|Dưới trái|Dưới phải',
  th: 'ปุ่มควบคุม|← → เริ่มที่ 2.4 รอบ/วินาที B เร่ง เลือกวงกลมด้วย Q ↖ E ↗ A ↙ D ↘ จุดแตะห่างจากศูนย์กลางครึ่งรัศมี กด Esc เพื่อกลับก่อนเริ่ม|ซ้ายบน|ขวาบน|ซ้ายล่าง|ขวาล่าง',
}
for (const [lang, text] of Object.entries(alternative)) {
  const [keys, controls, q, e, a, d] = text.split('|')
  Object.assign(languages[lang], { keys, controls, q, e, a, d })
}
