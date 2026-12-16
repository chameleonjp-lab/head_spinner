const fields =
  'language title best unit name privacy play share rank lab swipe boost tap portrait resume result record again home reload close offline loading empty failed retry sent sound copy copied hook'.split(
    ' ',
  )
const translations = {
  ja: '日本語|ヘッドスピナー|自己ベスト|回転|名前（任意）|名前を入れると名前と記録がランキングに公開されます。空欄でも遊べます。|遊ぶ|Xでシェア|ランキング|その他のゲーム|左右にスワイプでスタート|加速|反対側の円をタップ|縦向きにしてください|再開|今回の記録|更新！|もう一度|ホーム|再読み込み|閉じる|ランキングは未接続です|通信中…|記録はまだありません|通信に失敗しました|再送|送信済み|効果音|コピー|コピーしました|横に払って回し、傾いたら反対側をタップ！',
  en: 'English|Head Spinner|Personal best|spins|Name (optional)|Enter a name to publish it and your score on the leaderboard. Leave blank to play anonymously.|Play|Share on X|Leaderboard|Other games|Swipe left or right to start|Boost|Tap the opposite circle|Turn your phone upright|Resume|Your score|New best!|Play again|Home|Reload|Close|Leaderboard not connected|Connecting…|No scores yet|Connection failed|Retry|Sent|Sound|Copy|Copied|Swipe to spin. Tap the opposite side when you lean!',
  es: 'Español|Head Spinner|Récord personal|vueltas|Nombre (opcional)|Si escribes tu nombre, se publicará con tu puntuación en la clasificación. Puedes dejarlo en blanco.|Jugar|Compartir en X|Clasificación|Otros juegos|Desliza a izquierda o derecha|Acelerar|Toca el círculo opuesto|Pon el teléfono en vertical|Continuar|Tu puntuación|¡Nuevo récord!|Otra vez|Inicio|Recargar|Cerrar|Clasificación sin conectar|Conectando…|Aún no hay resultados|Error de conexión|Reintentar|Enviado|Sonido|Copiar|Copiado|Desliza para girar. ¡Toca el lado opuesto al inclinarte!',
  'pt-BR':
    'Português (BR)|Head Spinner|Recorde pessoal|giros|Nome (opcional)|Se digitar um nome, ele e sua pontuação serão publicados no ranking. Pode deixar em branco.|Jogar|Compartilhar no X|Ranking|Outros jogos|Deslize para a esquerda ou direita|Acelerar|Toque no círculo oposto|Coloque o celular na vertical|Continuar|Sua pontuação|Novo recorde!|Jogar de novo|Início|Recarregar|Fechar|Ranking desconectado|Conectando…|Sem pontuações|Falha na conexão|Tentar de novo|Enviado|Som|Copiar|Copiado|Deslize para girar. Ao inclinar, toque no lado oposto!',
  'zh-Hans':
    '简体中文|头转高手|个人最佳|圈|名字（选填）|填写后，名字和成绩将在排行榜公开。留空也可以玩。|开始游戏|分享到 X|排行榜|其他游戏|左右滑动开始|加速|点击反方向的圆圈|请竖屏操作|继续|本次成绩|新纪录！|再来一次|首页|重新加载|关闭|排行榜尚未连接|连接中…|暂无成绩|连接失败|重试|已发送|音效|复制|已复制|横滑旋转，倾斜时点击另一侧！',
  fr: 'Français|Head Spinner|Record personnel|tours|Nom (facultatif)|Votre nom et votre score seront publics au classement si vous indiquez un nom. Vous pouvez laisser ce champ vide.|Jouer|Partager sur X|Classement|Autres jeux|Balayez à gauche ou à droite|Accélérer|Touchez le cercle opposé|Tenez le téléphone à la verticale|Reprendre|Votre score|Nouveau record !|Rejouer|Accueil|Recharger|Fermer|Classement non connecté|Connexion…|Aucun score|Échec de connexion|Réessayer|Envoyé|Son|Copier|Copié|Balayez pour tourner. Touchez le côté opposé en cas de déséquilibre !',
  de: 'Deutsch|Head Spinner|Bestleistung|Drehungen|Name (optional)|Wenn du einen Namen angibst, erscheinen Name und Punktzahl in der Rangliste. Du kannst das Feld leer lassen.|Spielen|Auf X teilen|Rangliste|Weitere Spiele|Zum Start seitlich wischen|Beschleunigen|Tippe auf den Kreis gegenüber|Halte dein Handy hochkant|Fortsetzen|Dein Ergebnis|Neuer Rekord!|Nochmal|Startseite|Neu laden|Schließen|Rangliste nicht verbunden|Verbinden…|Noch keine Ergebnisse|Verbindung fehlgeschlagen|Erneut versuchen|Gesendet|Ton|Kopieren|Kopiert|Wische zum Drehen. Kippst du, tippe auf die Gegenseite!',
  ko: '한국어|헤드 스피너|개인 최고|회전|이름 (선택)|이름을 입력하면 이름과 기록이 순위표에 공개됩니다. 비워 두어도 됩니다.|플레이|X에 공유|순위표|다른 게임|좌우로 밀어 시작|가속|반대쪽 원을 탭하세요|세로로 돌려 주세요|계속|이번 기록|신기록!|다시 하기|홈|새로고침|닫기|순위표 연결 전입니다|연결 중…|기록 없음|연결 실패|다시 시도|전송 완료|효과음|복사|복사 완료|옆으로 밀어 돌리고 기울면 반대쪽을 탭하세요!',
  ru: 'Русский|Head Spinner|Личный рекорд|оборотов|Имя (необязательно)|Если указать имя, оно и результат появятся в рейтинге. Можно оставить поле пустым.|Играть|Поделиться в X|Рейтинг|Другие игры|Проведите влево или вправо|Ускорение|Нажмите на круг напротив|Поверните телефон вертикально|Продолжить|Ваш результат|Рекорд!|Ещё раз|Главная|Обновить|Закрыть|Рейтинг не подключён|Соединение…|Пока нет результатов|Ошибка связи|Повторить|Отправлено|Звук|Копировать|Скопировано|Проведите вбок для вращения. При наклоне нажмите с другой стороны!',
  it: 'Italiano|Head Spinner|Record personale|giri|Nome (facoltativo)|Se inserisci il nome, apparirà con il punteggio in classifica. Puoi lasciare il campo vuoto.|Gioca|Condividi su X|Classifica|Altri giochi|Scorri a sinistra o a destra|Accelera|Tocca il cerchio opposto|Metti il telefono in verticale|Riprendi|Punteggio|Nuovo record!|Rigioca|Inizio|Ricarica|Chiudi|Classifica non collegata|Connessione…|Nessun punteggio|Connessione non riuscita|Riprova|Inviato|Audio|Copia|Copiato|Scorri per girare. Se ti inclini, tocca il lato opposto!',
  'zh-Hant':
    '繁體中文|頭轉高手|個人最佳|圈|名字（選填）|填寫後，名字和成績會在排行榜公開。留空也能玩。|開始遊戲|分享到 X|排行榜|其他遊戲|左右滑動開始|加速|點一下反方向的圓圈|請直向使用手機|繼續|本次成績|新紀錄！|再玩一次|首頁|重新載入|關閉|排行榜尚未連線|連線中…|尚無成績|連線失敗|重試|已送出|音效|複製|已複製|橫滑旋轉，傾斜時點擊另一側！',
  id: 'Bahasa Indonesia|Head Spinner|Rekor pribadi|putaran|Nama (opsional)|Jika diisi, nama dan skor akan ditampilkan di papan peringkat. Boleh dikosongkan.|Main|Bagikan di X|Peringkat|Game lainnya|Geser ke kiri atau kanan|Percepat|Ketuk lingkaran di sisi seberang|Tegakkan ponsel|Lanjutkan|Skor Anda|Rekor baru!|Main lagi|Beranda|Muat ulang|Tutup|Peringkat belum terhubung|Menghubungkan…|Belum ada skor|Koneksi gagal|Coba lagi|Terkirim|Suara|Salin|Disalin|Geser untuk berputar. Saat miring, ketuk sisi seberang!',
  tr: 'Türkçe|Head Spinner|Kişisel rekor|tur|Ad (isteğe bağlı)|Ad girersen adın ve puanın sıralamada yayımlanır. Boş bırakabilirsin.|Oyna|X’te paylaş|Sıralama|Diğer oyunlar|Sağa veya sola kaydır|Hızlan|Karşıdaki daireye dokun|Telefonu dik tut|Devam et|Puanın|Yeni rekor!|Tekrar oyna|Ana sayfa|Yenile|Kapat|Sıralama bağlı değil|Bağlanıyor…|Henüz puan yok|Bağlantı hatası|Yeniden dene|Gönderildi|Ses|Kopyala|Kopyalandı|Dönmek için kaydır. Eğilince karşı tarafa dokun!',
  vi: 'Tiếng Việt|Head Spinner|Kỷ lục cá nhân|vòng|Tên (không bắt buộc)|Nếu nhập tên, tên và điểm của bạn sẽ hiện công khai trên bảng xếp hạng. Có thể để trống.|Chơi|Chia sẻ lên X|Xếp hạng|Trò chơi khác|Vuốt sang trái hoặc phải|Tăng tốc|Chạm vào vòng tròn đối diện|Giữ điện thoại theo chiều dọc|Tiếp tục|Điểm của bạn|Kỷ lục mới!|Chơi lại|Trang chủ|Tải lại|Đóng|Chưa kết nối bảng xếp hạng|Đang kết nối…|Chưa có điểm|Lỗi kết nối|Thử lại|Đã gửi|Âm thanh|Sao chép|Đã sao chép|Vuốt để xoay. Khi nghiêng, chạm vào phía đối diện!',
  th: 'ไทย|Head Spinner|สถิติส่วนตัว|รอบ|ชื่อ (ไม่บังคับ)|หากใส่ชื่อ ชื่อและคะแนนจะแสดงต่อสาธารณะบนกระดานอันดับ เว้นว่างได้|เล่น|แชร์บน X|อันดับ|เกมอื่น ๆ|ปัดซ้ายหรือขวาเพื่อเริ่ม|เร่งความเร็ว|แตะวงกลมฝั่งตรงข้าม|ถือโทรศัพท์แนวตั้ง|เล่นต่อ|คะแนนครั้งนี้|สถิติใหม่!|เล่นอีกครั้ง|หน้าหลัก|โหลดใหม่|ปิด|ยังไม่ได้เชื่อมต่ออันดับ|กำลังเชื่อมต่อ…|ยังไม่มีคะแนน|เชื่อมต่อไม่สำเร็จ|ลองอีกครั้ง|ส่งแล้ว|เสียง|คัดลอก|คัดลอกแล้ว|ปัดเพื่อหมุน เมื่อเอียงให้แตะฝั่งตรงข้าม!',
}
const statusLabels = {
  ja: '名前と自己ベストはこの端末に保存されます。|消音|音量|ダンサーを読み込み中…|通信に失敗しました。|人物データが破損しています。|3D表示が停止しました。再読み込みしてください。',
  en: 'Your name and best score stay on this device.|Mute|Volume|Loading dancer…|Connection failed.|Dancer data is damaged.|3D rendering failed. Please reload.',
  es: 'Tu nombre y récord se guardan en este dispositivo.|Silenciar|Volumen|Cargando bailarín…|Error de conexión.|Datos del bailarín dañados.|Vista 3D no disponible.',
  'pt-BR': 'Nome e recorde ficam neste dispositivo.|Silenciar|Volume|Carregando dançarino…|Falha na conexão.|Dados do dançarino corrompidos.|Exibição 3D indisponível.',
  'zh-Hans': '名字和最佳成绩保存在本设备上。|静音|音量|正在加载舞者…|连接失败。|舞者数据损坏。|无法显示3D画面。',
  fr: 'Nom et record restent sur cet appareil.|Couper le son|Volume|Chargement du danseur…|Échec de connexion.|Données du danseur endommagées.|Affichage 3D indisponible.',
  de: 'Name und Bestleistung bleiben auf diesem Gerät.|Stummschalten|Lautstärke|Tänzer wird geladen…|Verbindung fehlgeschlagen.|Tänzerdaten beschädigt.|3D-Anzeige nicht verfügbar.',
  ko: '이름과 최고 기록은 이 기기에 저장됩니다.|음소거|음량|댄서 불러오는 중…|연결에 실패했습니다.|댄서 데이터가 손상되었습니다.|3D 표시를 사용할 수 없습니다.',
  ru: 'Имя и рекорд сохраняются на этом устройстве.|Отключить звук|Громкость|Загрузка танцора…|Ошибка соединения.|Данные танцора повреждены.|3D недоступно.',
  it: 'Nome e record restano su questo dispositivo.|Disattiva audio|Volume|Caricamento ballerino…|Connessione non riuscita.|Dati del ballerino danneggiati.|Vista 3D non disponibile.',
  'zh-Hant': '名字和最佳成績儲存在此裝置上。|靜音|音量|正在載入舞者…|連線失敗。|舞者資料損毀。|無法顯示3D畫面。',
  id: 'Nama dan rekor disimpan di perangkat ini.|Bisukan|Volume|Memuat penari…|Koneksi gagal.|Data penari rusak.|Tampilan 3D tidak tersedia.',
  tr: 'Ad ve rekor bu cihazda saklanır.|Sessize al|Ses düzeyi|Dansçı yükleniyor…|Bağlantı kurulamadı.|Dansçı verileri bozuk.|3D görüntüleme kullanılamıyor.',
  vi: 'Tên và kỷ lục được lưu trên thiết bị này.|Tắt tiếng|Âm lượng|Đang tải vũ công…|Lỗi kết nối.|Dữ liệu vũ công bị hỏng.|Không thể hiển thị 3D.',
  th: 'ชื่อและสถิติจะบันทึกไว้ในอุปกรณ์นี้|ปิดเสียง|ระดับเสียง|กำลังโหลดนักเต้น…|เชื่อมต่อไม่สำเร็จ|ข้อมูลนักเต้นเสียหาย|ไม่สามารถแสดงผล 3D ได้',
}
fields.push('local','mute','volume','preparing','network','corrupt','graphics')
const playLabels = {
  ja: '保存できません。このまま遊べます。|自己ベストタイ|円の中心を押して、回転を続けよう|もう少し大きく横に払ってください|表示が止まりました。横に払って再挑戦|この端末では3D機能を利用できません。|名前なしでも遊べます。記録はこの端末用です。|反対側の円の中心をタップ',
  en: 'Storage unavailable. You can still play.|Best matched|Tap the center of the circle to keep spinning.|Swipe further sideways|Display stalled. Swipe to retry.|3D is unsupported on this device.|No name needed. Scores are local.|Tap the center of the opposite circle',
  es: 'No se puede guardar. Puedes jugar.|Récord igualado|Toca el centro del círculo para seguir girando.|Desliza más hacia los lados|Imagen detenida. Desliza para repetir.|Este dispositivo no admite 3D.|Puedes jugar sin nombre. Récord local.|Toca el centro del círculo opuesto',
  'pt-BR': 'Não foi possível salvar. Pode jogar.|Recorde igualado|Toque no centro do círculo para continuar girando.|Deslize mais para o lado|Tela travada. Deslize para repetir.|Este dispositivo não suporta 3D.|Jogue sem nome. Recorde local.|Toque no centro do círculo oposto',
  'zh-Hans': '无法保存，仍可继续玩。|追平最佳|点击圆心，继续旋转|横向滑远一点|画面停顿，请横滑重试|此设备不支持3D。|无需填写名字。成绩仅存本机。|点击另一侧的圆心',
  fr: 'Sauvegarde impossible. Jeu disponible.|Record égalé|Touche le centre du cercle pour continuer à tourner.|Balaye plus loin sur le côté|Image figée. Balaye pour réessayer.|Cet appareil ne gère pas la 3D.|Nom facultatif. Record local.|Touche le centre du cercle opposé',
  de: 'Speichern fehlgeschlagen. Spielen möglich.|Bestleistung erreicht|Tippe in die Kreismitte, um weiterzudrehen.|Wische weiter zur Seite|Bild pausiert. Zum Neustart wischen.|Dieses Gerät unterstützt kein 3D.|Ohne Namen spielbar. Lokaler Rekord.|Tippe in die gegenüberliegende Kreismitte',
  ko: '저장할 수 없습니다. 계속 플레이할 수 있어요.|최고 기록과 동점|원 중앙을 눌러 회전을 이어 가세요.|옆으로 더 길게 밀어 주세요|화면 멈춤. 밀어서 다시 도전|이 기기는 3D를 지원하지 않습니다.|이름 없이도 가능해요. 기록은 이 기기에만 남아요.|반대편 원 중앙을 누르세요',
  ru: 'Сохранение недоступно. Можно играть.|Рекорд повторён|Коснись центра круга, чтобы продолжить вращение.|Проведи дальше вбок|Экран завис. Проведи для повтора.|Устройство не поддерживает 3D.|Имя не нужно. Рекорд на устройстве.|Нажми на центр круга напротив',
  it: 'Salvataggio non disponibile. Puoi giocare.|Record eguagliato|Tocca il centro del cerchio per continuare a girare.|Scorri più a lato|Schermo bloccato. Scorri per riprovare.|3D non supportato sul dispositivo.|Gioca senza nome. Record locale.|Tocca il centro del cerchio opposto',
  'zh-Hant': '無法儲存，仍可遊玩。|追平最佳|點擊圓心，繼續旋轉|橫向滑遠一點|畫面停頓，請橫滑重試|此裝置不支援3D。|無須填寫名字。成績僅存本機。|點擊另一側的圓心',
  id: 'Tidak bisa menyimpan. Tetap bisa bermain.|Rekor disamai|Ketuk pusat lingkaran agar terus berputar.|Geser lebih jauh ke samping|Layar macet. Geser untuk mengulang.|Perangkat tidak mendukung 3D.|Bisa tanpa nama. Rekor lokal.|Ketuk pusat lingkaran di sisi berlawanan',
  tr: 'Kaydedilemiyor. Oynayabilirsin.|Rekorla eşit|Dönmeye devam etmek için dairenin ortasına dokun.|Yana doğru daha uzun kaydır|Ekran dondu. Tekrar kaydır.|Bu cihaz 3D desteklemiyor.|İsim gerekmez. Rekor bu cihazda.|Karşıdaki dairenin ortasına dokun',
  vi: 'Không lưu được. Vẫn có thể chơi.|Bằng kỷ lục|Chạm tâm vòng tròn để xoay tiếp.|Vuốt ngang xa hơn|Màn hình bị treo. Vuốt để thử lại.|Thiết bị không hỗ trợ 3D.|Chơi không cần tên. Kỷ lục trên máy.|Chạm tâm vòng tròn phía đối diện',
  th: 'บันทึกไม่ได้ ยังเล่นได้|เท่าสถิติสูงสุด|แตะกลางวงกลมเพื่อหมุนต่อ|ปัดไปด้านข้างให้ไกลขึ้น|ภาพค้าง ปัดเพื่อลองอีกครั้ง|อุปกรณ์นี้ไม่รองรับ 3D|เล่นได้โดยไม่ใส่ชื่อ สถิติอยู่ในเครื่องนี้|แตะกลางวงกลมฝั่งตรงข้าม',
}
fields.push('storage','tie','tip','longer','interrupted','unsupported','anonymous','target')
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
  ja: '言語|グレイト！|ナイス！|バッド！|タイムアップ|名前と記録はこの端末内。開始回数だけを集計用に保存します。',
  en: 'Language|Great!|Nice!|Bad!|Time up!|Name and scores stay here. Only starts are logged for counting.|spin|pt',
  es: 'Idioma|¡Genial!|¡Bien!|¡Fallo!|¡Tiempo!|Nombre y récords locales. Solo se registran los inicios.|vuelta|pt',
  'pt-BR': 'Idioma|Ótimo!|Boa!|Errou!|Tempo!|Nome e recordes locais. Só registramos os inícios.|giro|pt',
  'zh-Hans': '语言|太棒了！|不错！|失误！|时间到！|名字和成绩仅保存在本机。仅记录开局次数用于统计。',
  fr: 'Langue|Super !|Bien !|Raté !|Terminé !|Nom et scores sur cet appareil. Seuls les débuts de partie sont comptés.|tour|pt',
  de: 'Sprache|Klasse!|Gut!|Daneben!|Zeit um!|Name und Rekorde bleiben lokal. Nur Spielstarts werden gezählt.|Drehung',
  ko: '언어|최고!|좋아요!|실패!|시간 종료|이름과 기록은 기기에만 저장하고 시작 횟수만 집계용으로 기록합니다.',
  ru: 'Язык|Супер!|Хорошо!|Мимо!|Время!|Имя и рекорды на устройстве. Для статистики записываем только старты.|оборот',
  it: 'Lingua|Ottimo!|Bene!|Errore!|Tempo!|Nome e record locali. Registriamo solo gli avvii.|giro',
  'zh-Hant': '語言|太棒了！|不錯！|失誤！|時間到！|名字與成績只保存在本機。僅記錄開局次數供統計。',
  id: 'Bahasa|Hebat!|Bagus!|Luput!|Waktu habis!|Nama dan skor di perangkat. Hanya awal permainan yang dicatat.',
  tr: 'Dil|Harika!|Güzel!|Kaçtı!|Süre doldu!|Ad ve rekorlar cihazda kalır. Yalnız oyun başlangıçları sayılır.',
  vi: 'Ngôn ngữ|Tuyệt!|Tốt!|Trượt!|Hết giờ!|Tên và điểm lưu trên máy. Chỉ ghi số lần bắt đầu.',
  th: 'ภาษา|ยอดเยี่ยม!|ดีมาก!|พลาด!|หมดเวลา!|ชื่อและคะแนนเก็บในเครื่อง บันทึกเฉพาะจำนวนครั้งที่เริ่มเล่นเพื่อทำสถิติ',
}
for (const [id, labels] of Object.entries(languages)) {
  const [selector, great, NICE, bad, time, notice, one, point] = feedback[id].split('|')
  Object.assign(labels, { selector, great, NICE, bad, 'TIME UP': time, notice })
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
