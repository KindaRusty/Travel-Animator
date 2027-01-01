// The guide in the app (web/home/guide.js): one entry per function, in the order of a trip. `id` is also the name of its
// moving picture (web/home/demos/). A name in braces is a key of the dictionaries, so buttons are always called what they
// are called on screen. `at` and `press` tell where the button is: a page or a tab of the editor, and a selector; `need`
// is what the project must have first (web/home/show-me.js).
export const GUIDE = [
  {
    id: 'begin',
    vi: 'Bắt đầu',
    en: 'Begin',
    ja: 'はじめる',
    zh: '开始',
    entries: [
      {
        id: 'new',
        at: 'home',
        press: '#new',
        vi: [
          'Tạo dự án mới',
          'Bấm {home.new}, đặt tên và chọn nơi xuất phát. Có thể chép kiểu, font và nhạc từ dự án cũ.',
        ],
        en: [
          'Start a new project',
          'Press {home.new}, give it a name and choose where you start from. Style, fonts and music can be copied from an older project.',
        ],
        ja: [
          '新しいプロジェクトを作る',
          '{home.new}を押し、名前と出発地を決めます。スタイル、フォント、音楽は前のプロジェクトからコピーできます。',
        ],
        zh: ['新建项目', '点{home.new}，起个名字并选择出发地。样式、字体和音乐可以从旧项目复制。'],
      },
      {
        id: 'sample',
        at: 'home',
        press: '#sample',
        vi: [
          'Xem một chuyến đi mẫu',
          'Chưa có ảnh để thử thì bấm nút này ở trang chính. App vẽ sẵn một chuyến đi Nhật Bản để bạn phát, sửa và xuất thử. Xem xong cứ xóa.',
        ],
        en: [
          'See a sample trip',
          'No photos at hand? Press this button on the first page. The app draws a trip to Japan for you to play, change and export. Delete it when you are done.',
        ],
        ja: [
          'サンプルの旅を見る',
          '手元に写真がないときは、ホームのこのボタンを押します。アプリが日本の旅を描くので、再生、編集、書き出しを試せます。終わったら削除してかまいません。',
        ],
        zh: [
          '看看示例旅行',
          '手边没有照片时，点首页的这个按钮。应用会画出一趟日本之旅，供你播放、修改和试着导出。看完可以删除。',
        ],
      },
      {
        id: 'sort',
        at: 'home',
        press: '#newphotos',
        vi: [
          'Tạo hành trình từ ảnh',
          'Bấm {auto.btn} rồi chọn hết ảnh của chuyến đi. App đọc nơi chụp và giờ chụp trong ảnh, chia thành từng nơi và chọn ảnh đẹp. Ảnh gửi qua app nhắn tin thường mất nơi chụp, khi đó bạn tự chọn nơi.',
        ],
        en: [
          'Make a trip from photos',
          'Press {auto.btn} and choose all photos of the trip. The app reads where and when they were taken, sorts them by place and picks the best. Photos sent through chat apps often lost their place; then you choose it.',
        ],
        ja: [
          '写真から旅を作る',
          '{auto.btn}を押して旅の写真をすべて選びます。撮影場所と時刻を読み取り、場所ごとに分けて良い写真を選びます。チャットアプリで送った写真は場所の情報が消えていることが多く、その場合は自分で選びます。',
        ],
        zh: [
          '用照片生成行程',
          '点{auto.btn}，选中这趟旅行的全部照片。应用读取拍摄地点和时间，按地点分组并挑出好照片。通过聊天软件发送的照片常常丢失地点，这时由你来选。',
        ],
      },
      {
        id: 'plan',
        at: 'home',
        press: '#newtext',
        vi: [
          'Viết lịch trình bằng lời',
          'Bấm {type.btn} rồi viết như nhắn cho bạn bè: nơi, ngày, số đêm, phương tiện. App hiểu cả “Ngày 1”, “mai”, “thứ sáu tuần sau”. Các chặng hiện ra bên dưới để bạn sửa; tên nào chưa nhận ra thì app hỏi lại.',
        ],
        en: [
          'Write the plan in words',
          'Press {type.btn} and write as you would to a friend: places, dates, nights, vehicles. “Day 1”, “tomorrow” and “next Friday” work too. The legs appear below for you to correct, and the app asks about names it does not know.',
        ],
        ja: [
          '言葉で旅程を書く',
          '{type.btn}を押して、友だちに伝えるように書きます。場所、日付、泊数、乗り物。「1日目」「明日」「来週の金曜日」もわかります。下に出た区間はその場で直せ、知らない名前があればたずねます。',
        ],
        zh: [
          '用文字写行程',
          '点{type.btn}，像跟朋友说话一样写：地点、日期、几晚、交通工具。“第一天”“明天”“下周五”也能看懂。下方会出现各段行程供你修改，不认识的名字应用会问你。',
        ],
      },
      {
        id: 'past',
        at: 'home',
        press: '#newtext',
        vi: [
          'Lấy chuyến đi cũ từ Google Maps',
          'Trong cửa sổ {type.btn} có nút {past.btn}. Xuất file dòng thời gian trên điện thoại trước, rồi mở file đó. App tìm mọi chuyến xa nhà hơn 30 km để bạn chọn, một hay nhiều chuyến.',
        ],
        en: [
          'Bring back past trips from Google Maps',
          'The window {type.btn} has a button {past.btn}. First export the Timeline on your phone, then open that file. The app finds every trip more than 30 km from home; choose one or several.',
        ],
        ja: [
          'Googleマップから過去の旅を取り込む',
          '{type.btn}のウィンドウに{past.btn}があります。先にスマホでタイムラインを書き出し、そのファイルを開きます。家から30km以上離れた旅がすべて見つかり、1つでも複数でも選べます。',
        ],
        zh: [
          '从 Google 地图找回旧行程',
          '{type.btn}窗口里有{past.btn}按钮。先在手机上导出时间轴，再打开该文件。应用会找出离家超过 30 公里的每趟旅行，可选一趟或多趟。',
        ],
      },
    ],
  },
  {
    id: 'trip',
    vi: 'Hành trình và ảnh',
    en: 'Trip and photos',
    ja: '旅程と写真',
    zh: '行程和照片',
    entries: [
      {
        id: 'legs',
        at: 'trip',
        press: '#blocks [data-add]',
        vi: [
          'Thêm chặng',
          'Bấm {tl.add} rồi gõ tên nơi đến, có dấu hay không dấu đều được. Nơi nhỏ không có tên thì bấm lên bản đồ để ghim, hoặc dán tọa độ.',
        ],
        en: [
          'Add a leg',
          'Press {tl.add} and type where you go, with or without accents. For a small place without a name click the map to drop a pin, or paste coordinates.',
        ],
        ja: [
          '区間を追加する',
          '{tl.add}を押して行き先を入力します。名前のない小さな場所は地図を押してピンを立てるか、座標を貼り付けます。',
        ],
        zh: [
          '添加一段行程',
          '点{tl.add}，输入目的地。没有名字的小地方可以在地图上点一下放图钉，或粘贴坐标。',
        ],
      },
      {
        id: 'ways',
        at: 'trip',
        press: '#panel [data-act=by]',
        need: 'leg',
        vi: [
          'Chọn phương tiện và ngày',
          'Chọn trong {trip.by}: máy bay, tàu hỏa, ô tô, xe khách, xe máy, tàu thủy hoặc đi bộ. Mỗi loại có nét vẽ và tiếng riêng. Ngày nằm ngay phía trên.',
        ],
        en: [
          'Choose vehicle and date',
          'Choose under {trip.by}: plane, train, car, bus, motorbike, ship or walking. Each has its own line and sound. The date is just above.',
        ],
        ja: [
          '乗り物と日付を選ぶ',
          '{trip.by}で飛行機、電車、車、バス、バイク、船、徒歩から選びます。それぞれ線と音が違います。日付はそのすぐ上です。',
        ],
        zh: [
          '选择交通工具和日期',
          '在{trip.by}里选择：飞机、火车、汽车、大巴、摩托车、轮船或步行。每种都有自己的线条和声音。日期就在上方。',
        ],
      },
      {
        id: 'bend',
        at: 'trip',
        press: '#panel [data-act=bend]',
        need: 'ground',
        vi: [
          'Uốn đường đi',
          'Bấm {bend.title} rồi kéo đường trên bản đồ. Có file từ đồng hồ hay điện thoại thì bấm {track.btn}. Chặng bay không có nút này.',
        ],
        en: [
          'Shape the route',
          'Press {bend.title} and drag the line on the map. With a file from a watch or phone, press {track.btn}. Flights do not have this button.',
        ],
        ja: [
          'ルートを曲げる',
          '{bend.title}を押して、地図の線をドラッグします。時計やスマホの記録があれば{track.btn}を押します。飛行機の区間にはこのボタンはありません。',
        ],
        zh: [
          '调整路线形状',
          '点{bend.title}，在地图上拖动线条。有手表或手机记录的文件时，点{track.btn}。飞行段没有这个按钮。',
        ],
      },
      {
        id: 'photos',
        at: 'trip',
        press: '#panel [data-act=photos]',
        need: 'leg',
        vi: [
          'Thêm ảnh và video',
          'Thả ảnh, video vào ô nét đứt hoặc bấm để chọn, mỗi nơi tối đa 6 cái. Chọn nhiều hơn thì app gợi ý giữ những ảnh đẹp nhất. Kéo ảnh để đổi thứ tự.',
        ],
        en: [
          'Add photos and videos',
          'Drop photos and videos onto the dashed box or press it to choose, at most 6 for each place. With more than that the app offers to keep the best. Drag photos to change their order.',
        ],
        ja: [
          '写真と動画を追加する',
          '点線の枠に写真や動画をドロップするか、押して選びます。1か所6点までで、多すぎるときは良いものを選ぶ提案が出ます。ドラッグで順番を変えられます。',
        ],
        zh: [
          '添加照片和视频',
          '把照片或视频拖到虚线框里，或点击选择，每个地方最多 6 个。选多了，应用会建议保留最好的。拖动照片可以改变顺序。',
        ],
      },
      {
        id: 'clip',
        at: 'trip',
        press: '#panel [data-act=clip]',
        need: 'video',
        vi: [
          'Chọn đoạn hay của video',
          'Bấm vào video rồi bấm {trip.clip}, chọn từ 1 đến 8 giây và bật hay tắt tiếng. Nút {clip.best} tìm đoạn rõ nét, đủ sáng và ít rung.',
        ],
        en: [
          'Pick the part of a video',
          'Press the video, then {trip.clip}. Choose 1 to 8 seconds and switch its sound on or off. {clip.best} finds a part that is sharp, well lit and steady.',
        ],
        ja: [
          '動画の使う部分を選ぶ',
          '動画を押して{trip.clip}を押します。1〜8秒を選び、音のオンオフも決めます。{clip.best}は鮮明で明るく、ぶれの少ない部分を探します。',
        ],
        zh: [
          '选取视频片段',
          '点视频，再点{trip.clip}，选 1 到 8 秒，并决定要不要声音。{clip.best}会找出清晰、明亮又稳定的一段。',
        ],
      },
      {
        id: 'crop',
        at: 'trip',
        press: '#panel [data-act=edit]',
        need: 'photo',
        vi: [
          'Cắt khung, che chỗ riêng tư',
          'Bấm vào ảnh rồi bấm {trip.edit}. {edit.suggest} chọn khung giúp bạn, {face.find} che khuôn mặt tìm được. App có thể sót, nên xem lại ảnh trước khi đăng.',
        ],
        en: [
          'Crop, and hide private things',
          'Press the photo, then {trip.edit}. {edit.suggest} proposes a frame, {face.find} covers the faces it finds. It can miss some, so check the photo before you post it.',
        ],
        ja: [
          '切り抜きと、見せたくない部分のぼかし',
          '写真を押して{trip.edit}を押します。{edit.suggest}は枠を提案し、{face.find}は見つけた顔を隠します。見落とすこともあるので、投稿前に確かめてください。',
        ],
        zh: [
          '裁剪和遮挡隐私',
          '点照片，再点{trip.edit}。{edit.suggest}会给出取景建议，{face.find}会遮住找到的人脸。可能有遗漏，发布前请检查一下。',
        ],
      },
      {
        id: 'stay',
        at: 'trip',
        press: '#panel [data-bind="stop.stay"]',
        need: 'leg',
        vi: [
          'Dừng lâu hơn ở một nơi',
          'Kéo thanh {trip.stay}. Bình thường app tự tính theo số ảnh và độ dài video, bấm {trip.auto} để quay về như vậy.',
        ],
        en: [
          'Stay longer at a place',
          'Drag the slider {trip.stay}. Normally the app works it out from the photos and videos; {trip.auto} goes back to that.',
        ],
        ja: [
          '場所にとどまる時間を延ばす',
          '{trip.stay}のスライダーを動かします。ふだんは写真の数と動画の長さから自動で決まり、{trip.auto}で元に戻ります。',
        ],
        zh: [
          '在一个地方多停一会儿',
          '拖动{trip.stay}滑块。平时由应用按照片数量和视频长度计算，点{trip.auto}即可恢复。',
        ],
      },
      {
        id: 'order',
        at: 'trip',
        press: '#panel [data-act=up], #panel [data-act=down]',
        need: 'leg',
        vi: [
          'Đổi thứ tự các chặng',
          'Bấm {trip.up} hoặc {trip.down} ở cuối thẻ {tab.trip}. Trên máy tính có thể kéo góc trên của ô trong dòng thời gian.',
        ],
        en: [
          'Change the order of the legs',
          'Press {trip.up} or {trip.down} at the end of the tab {tab.trip}. On a computer you can also drag the top corner of a block in the timeline.',
        ],
        ja: [
          '区間の順番を変える',
          '{tab.trip}タブの最後にある{trip.up}か{trip.down}を押します。パソコンではタイムラインのブロックの上の角をドラッグしてもかまいません。',
        ],
        zh: [
          '调整各段顺序',
          '点{tab.trip}标签末尾的{trip.up}或{trip.down}。在电脑上也可以拖动时间轴方块的上角。',
        ],
      },
      {
        id: 'ambience',
        at: 'trip',
        press: '#panel [data-act=ambfile]',
        need: 'leg',
        vi: [
          'Thêm tiếng của nơi đó',
          'Mục {sound.here} có tiếng sóng, mưa, chim, gió, dế đêm, phố đông và lửa trại. Bạn cũng có thể thêm file của mình.',
        ],
        en: [
          'Give a place its own sound',
          '{sound.here} has waves, rain, birdsong, wind, night crickets, a busy street and a campfire. You can also add a file of your own.',
        ],
        ja: [
          '場所に音をつける',
          '{sound.here}には波の音、雨、鳥のさえずり、風、夜の虫の声、街の雑踏、焚き火があります。自分のファイルも使えます。',
        ],
        zh: [
          '给地方配上声音',
          '{sound.here}里有海浪、雨声、鸟鸣、风声、夜间虫鸣、闹市和篝火。也可以添加自己的文件。',
        ],
      },
    ],
  },
  {
    id: 'watch',
    vi: 'Xem trước và sửa lại',
    en: 'Preview and undo',
    ja: 'プレビューとやり直し',
    zh: '预览和撤销',
    entries: [
      {
        id: 'play',
        at: 'trip',
        press: '#pp',
        need: 'leg',
        vi: [
          'Xem thử video',
          'Bấm {play.play}. Kéo kim trên dòng thời gian để tới chỗ muốn xem. Trên điện thoại, chạm vào video để phóng to.',
        ],
        en: [
          'Watch the preview',
          'Press {play.play}. Drag the needle on the timeline to go to any moment. On a phone, tap the video to enlarge it.',
        ],
        ja: [
          'プレビューを見る',
          '{play.play}を押します。タイムラインの針をドラッグすると好きな場面へ移れます。スマホでは映像を押すと大きくなります。',
        ],
        zh: ['预览视频', '点{play.play}。拖动时间轴上的指针可以跳到任意位置。在手机上点一下画面即可放大。'],
      },
      {
        id: 'undo',
        at: 'trip',
        press: '#undo',
        need: 'leg',
        vi: ['Hoàn tác và làm lại', 'Bấm {nav.undo} hoặc {nav.redo} ở thanh trên, được tới 100 bước.'],
        en: ['Undo and redo', 'Press {nav.undo} or {nav.redo} in the top bar, up to 100 steps.'],
        ja: ['元に戻す、やり直す', '上のバーの{nav.undo}か{nav.redo}を押します。100回まで戻れます。'],
        zh: ['撤销和重做', '点顶部栏的{nav.undo}或{nav.redo}，最多 100 步。'],
      },
      {
        id: 'history',
        at: 'trip',
        press: '#saved',
        vi: [
          'Lấy lại bản đã lưu trước đó',
          'Mỗi lần sửa đều được lưu ngay. Bấm vào chữ {save.saved} ở thanh trên để mở một trong 10 bản gần nhất.',
        ],
        en: [
          'Go back to an earlier save',
          'Every edit is saved at once. Press {save.saved} in the top bar to open one of the 10 latest copies.',
        ],
        ja: [
          '前に保存した状態に戻す',
          '編集はすぐに保存されます。上のバーの{save.saved}を押すと、直近10個のコピーから開けます。',
        ],
        zh: [
          '恢复之前的存档',
          '每次修改都会立即保存。点顶部栏的{save.saved}，可以打开最近 10 份存档中的一份。',
        ],
      },
      {
        id: 'safe',
        at: 'trip',
        press: '#safe',
        need: 'leg',
        vi: [
          'Xem chỗ bị nút của TikTok, Reels che',
          'Bấm nút hình điện thoại cạnh {play.play}. Các vùng hiện ra là nơi app video ngắn thường đặt nút và chữ. Chúng không nằm trong video xuất ra, và chỉ dùng cho video dọc.',
        ],
        en: [
          'See what TikTok or Reels would cover',
          'Press the phone button beside {play.play}. The areas shown are where apps for short videos usually put buttons and text. They are not part of the exported video, and are for tall videos only.',
        ],
        ja: [
          'TikTokやReelsのボタンで隠れる所を見る',
          '{play.play}の横のスマホ形のボタンを押します。短い動画のアプリがボタンや文字を置く範囲が表示されます。書き出す動画には入らず、縦長の動画だけで使えます。',
        ],
        zh: [
          '查看会被 TikTok、Reels 按钮遮住的地方',
          '点{play.play}旁边的手机形按钮。显示的区域是短视频应用通常放按钮和文字的位置。它们不会出现在导出的视频里，只用于竖屏视频。',
        ],
      },
      {
        id: 'keys',
        at: 'trip',
        press: '#knob',
        need: 'leg',
        vi: [
          'Phím tắt',
          'Phím cách để phát hoặc dừng, Ctrl+Z để hoàn tác, Ctrl+Y để làm lại. Phím mũi tên đi từng 0,1 giây, giữ Shift là 1 giây. Bấm phím ? để xem tất cả phím tắt.',
        ],
        en: [
          'Keyboard',
          'The space bar plays and stops, Ctrl+Z undoes, Ctrl+Y redoes. The arrow keys move by 0.1 seconds, with Shift by 1 second. Press ? to see all of them.',
        ],
        ja: [
          'キーボード',
          'スペースキーで再生と停止、Ctrl+Zで元に戻し、Ctrl+Yでやり直します。矢印キーで0.1秒、Shiftを押しながらだと1秒動きます。?を押すとすべての一覧が出ます。',
        ],
        zh: [
          '键盘快捷键',
          '空格键播放或停止，Ctrl+Z 撤销，Ctrl+Y 重做。方向键每次移动 0.1 秒，按住 Shift 为 1 秒。按 ? 查看全部快捷键。',
        ],
      },
    ],
  },
  {
    id: 'look',
    vi: 'Kiểu hình ảnh',
    en: 'Style',
    ja: 'スタイル',
    zh: '样式',
    entries: [
      {
        id: 'mood',
        at: 'style',
        press: '#panel [data-act=mood]',
        need: 'photo',
        vi: [
          'Để app chọn kiểu theo ảnh',
          'Bấm {mood.btn}. App xem ánh sáng và màu trong ảnh rồi chọn bộ kiểu, khung, dấu mộc và nhạc hợp nhau. Bấm lần nữa để có gợi ý khác.',
        ],
        en: [
          'Let the app choose a style',
          'Press {mood.btn}. The app looks at the light and colours of your photos and picks a theme, frame, stamp and tune that go together. Press again for another idea.',
        ],
        ja: [
          '写真に合うスタイルを選んでもらう',
          '{mood.btn}を押します。写真の光と色を見て、合うテーマ、フレーム、スタンプ、曲を選びます。もう一度押すと別の案が出ます。',
        ],
        zh: [
          '让应用按照片选样式',
          '点{mood.btn}。应用根据照片的光线和颜色，选出相配的主题、相框、印章和音乐。再点一次换一种方案。',
        ],
      },
      {
        id: 'theme',
        at: 'style',
        press: '#panel .picks.look',
        vi: [
          'Đổi bộ kiểu',
          'Chọn một trong năm bộ ở mục {style.look}: {look.night}, {look.real}, {look.postcard}, {look.paper}, {look.sea}. Quả địa cầu, màu và khung ảnh đổi theo. {style.filter} bên dưới đổi riêng màu bản đồ.',
        ],
        en: [
          'Change the theme',
          'Choose one of five under {style.look}: {look.night}, {look.real}, {look.postcard}, {look.paper}, {look.sea}. The globe, the colours and the photo frame change with it. {style.filter} below changes only the colours of the map.',
        ],
        ja: [
          'テーマを変える',
          '{style.look}で{look.night}、{look.real}、{look.postcard}、{look.paper}、{look.sea}の5つから選びます。地球、色、写真のフレームが一緒に変わります。その下の{style.filter}は地図の色だけを変えます。',
        ],
        zh: [
          '更换主题',
          '在{style.look}里选择：{look.night}、{look.real}、{look.postcard}、{look.paper}、{look.sea}。地球、颜色和相框会随之改变。下方的{style.filter}只改变地图的色彩。',
        ],
      },
      {
        id: 'day',
        at: 'style',
        press: '#panel [data-act=light]',
        need: 'night',
        vi: [
          'Ngày, đêm và đèn thành phố',
          'Chọn trong mục {style.light}. {light.cycle} cho mặt trời đi theo hành trình, {light.night} cho đèn thành phố sáng lên. Mục này chỉ có ở bộ kiểu {look.night} và {look.real}.',
        ],
        en: [
          'Day, night and town lights',
          'Choose under {style.light}. With {light.cycle} the sun follows the trip, with {light.night} the towns light up. Only the themes {look.night} and {look.real} have this.',
        ],
        ja: [
          '昼と夜、街の明かり',
          '{style.light}で選びます。{light.cycle}では太陽が旅を追いかけ、{light.night}では街に明かりがともります。テーマが{look.night}か{look.real}のときに使えます。',
        ],
        zh: [
          '白天、黑夜和城市灯光',
          '在{style.light}里选择。{light.cycle}让太阳跟着行程走，{light.night}会点亮城市灯光。只有{look.night}和{look.real}主题有这一项。',
        ],
      },
      {
        id: 'frames',
        at: 'style',
        press: '#panel .picks.frame',
        vi: [
          'Khung ảnh và cách ảnh hiện ra',
          'Có 8 khung ở mục {style.frame} và 4 cách hiện ở mục {style.enter}. Muốn một ảnh có khung khác thì chọn ảnh đó ở thẻ {tab.trip} rồi mở {trip.framePhoto}.',
        ],
        en: [
          'Photo frames and how photos appear',
          'There are 8 frames under {style.frame} and 4 ways to appear under {style.enter}. For one photo with a frame of its own, select it on the tab {tab.trip} and open {trip.framePhoto}.',
        ],
        ja: [
          '写真のフレームと出し方',
          '{style.frame}に8種類のフレーム、{style.enter}に4種類の出し方があります。1枚だけ変えるには、{tab.trip}タブで写真を選び{trip.framePhoto}を開きます。',
        ],
        zh: [
          '相框和照片出现方式',
          '{style.frame}里有 8 种相框，{style.enter}里有 4 种出现方式。想让某张照片用不同相框，在{tab.trip}标签选中它，再打开{trip.framePhoto}。',
        ],
      },
      {
        id: 'markers',
        at: 'style',
        press: '#panel .picks.pin',
        vi: ['Ghim trên bản đồ', 'Mở mục {style.pin} rồi chọn: chấm tròn, ghim, quốc kỳ hoặc trái tim.'],
        en: [
          'Markers on the map',
          'Open {style.pin} and choose a dot, a pin, the flag of the country or a heart.',
        ],
        ja: ['地図のマーク', '{style.pin}を開き、点、ピン、国旗、ハートから選びます。'],
        zh: ['地图标记', '打开{style.pin}，选择圆点、图钉、国旗或爱心。'],
      },
      {
        id: 'stamp',
        at: 'style',
        press: '#panel .picks.stamp',
        vi: [
          'Đóng dấu mộc khi tới nơi',
          'Mở mục {style.stamp}, chọn hình và màu mực. Dấu ghi tên nước, nơi đến và ngày của chặng.',
        ],
        en: [
          'A passport stamp on arrival',
          'Open {style.stamp} and choose a shape and an ink. The stamp shows the country, the place and the date of the leg.',
        ],
        ja: [
          '到着時にスタンプを押す',
          '{style.stamp}を開き、形とインクの色を選びます。スタンプには国、場所、区間の日付が入ります。',
        ],
        zh: [
          '到达时盖上护照印章',
          '打开{style.stamp}，选择形状和印泥颜色。印章上有国家、地点和这一段的日期。',
        ],
      },
      {
        id: 'palette',
        at: 'style',
        press: '#panel [data-act=palette]',
        need: 'photo',
        vi: [
          'Màu sắc',
          'Mở mục {st.colors} để đổi màu từng thứ. {pal.btn} chọn màu giúp bạn, {st.reset} trả lại màu của bộ kiểu.',
        ],
        en: [
          'Colours',
          'Open {st.colors} to change them one by one. {pal.btn} chooses for you, {st.reset} returns to those of the theme.',
        ],
        ja: [
          '色',
          '{st.colors}を開くと一つずつ変えられます。{pal.btn}は色を選んでくれ、{st.reset}はテーマの色に戻します。',
        ],
        zh: ['颜色', '打开{st.colors}可以逐个修改。{pal.btn}会替你选色，{st.reset}恢复主题的颜色。'],
      },
      {
        id: 'exposure',
        at: 'style',
        press: '#panel [data-act=exposure]',
        need: 'photo',
        vi: [
          'Cân sáng ảnh',
          'Bật {style.exposure}: ảnh tối sẽ sáng lên, ảnh nhạt sẽ rõ hơn. File ảnh gốc không bị đổi.',
        ],
        en: [
          'Even out the light',
          'Switch on {style.exposure}: dark photos get lighter, dull ones get more contrast. The files themselves are not changed.',
        ],
        ja: [
          '写真の明るさをそろえる',
          '{style.exposure}をオンにすると、暗い写真は明るく、ぼんやりした写真ははっきりします。元のファイルは変わりません。',
        ],
        zh: ['均衡照片亮度', '打开{style.exposure}：暗的照片会变亮，灰的照片会更清楚。原文件不会改变。'],
      },
      {
        id: 'mine',
        at: 'style',
        press: '#panel [data-act=keepstyle]',
        vi: [
          'Giữ kiểu để dùng lại',
          'Mở {mine.title} rồi bấm {mine.keep}. Lần sau chỉ cần bấm tên kiểu đó trong dự án khác.',
        ],
        en: [
          'Keep a style for later',
          'Open {mine.title} and press {mine.keep}. In another project, press its name to use it.',
        ],
        ja: [
          'スタイルを取っておく',
          '{mine.title}を開いて{mine.keep}を押します。別のプロジェクトでその名前を押すと使えます。',
        ],
        zh: ['保存样式以后再用', '打开{mine.title}，点{mine.keep}。在别的项目里点它的名字就能使用。'],
      },
      {
        id: 'switches',
        at: 'style',
        press: '#panel [data-act=show]',
        vi: [
          'Bật, tắt những gì hiện trên video',
          'Mục {st.show} ở cuối thẻ {tab.style} bật tắt màn hình mở đầu, ngày tháng, bộ đếm, quốc kỳ, tên thành phố và màn hình kết.',
        ],
        en: [
          'Switch parts of the video on or off',
          '{st.show}, at the end of the tab {tab.style}, switches the opening screen, dates, counters, flags, city names and ending screen.',
        ],
        ja: [
          '動画に出すものを選ぶ',
          '{tab.style}タブの最後にある{st.show}で、オープニング、日付、カウンター、国旗、都市名、エンディングを切り替えます。',
        ],
        zh: [
          '开关视频中显示的内容',
          '{tab.style}标签末尾的{st.show}可以开关片头、日期、计数、国旗、城市名和片尾。',
        ],
      },
      {
        id: 'ending',
        at: 'style',
        press: '#panel [data-bind^="outro."]',
        need: 'outro',
        vi: [
          'Màn hình kết',
          'Mục {outro.head} cho bạn đặt tiêu đề, lời kết, độ dài, nền và chọn tối đa 6 ảnh. Màn hình này cộng tổng số km, số nước và số nơi của chuyến đi.',
        ],
        en: [
          'The ending screen',
          'Under {outro.head} set a title, closing words, length and background, and choose up to 6 photos. The screen adds up the kilometres, countries and places of the trip.',
        ],
        ja: [
          'エンディング画面',
          '{outro.head}でタイトル、結びの言葉、長さ、背景を決め、写真を6枚まで選びます。旅の距離、国、場所の合計が表示されます。',
        ],
        zh: [
          '片尾画面',
          '在{outro.head}里设置标题、结束语、时长和背景，并选最多 6 张照片。片尾会汇总行程的公里数、国家和地点。',
        ],
      },
    ],
  },
  {
    id: 'text',
    vi: 'Chữ và ngôn ngữ',
    en: 'Text and languages',
    ja: '文字と言語',
    zh: '文字和语言',
    entries: [
      {
        id: 'titles',
        at: 'text',
        press: '#panel [data-bind^="title."]',
        vi: [
          'Đặt tiêu đề',
          'Gõ vào ô {text.heading}, hoặc bấm một gợi ý ngay bên dưới. Gợi ý lấy từ nơi đến, số ngày và số km của chuyến đi.',
        ],
        en: [
          'Give it a title',
          'Type in the field {text.heading}, or press one of the ideas below it. They come from the places, days and kilometres of the trip.',
        ],
        ja: [
          'タイトルをつける',
          '{text.heading}に入力するか、下の案を押します。案は旅の場所、日数、距離から作られます。',
        ],
        zh: ['取标题', '在{text.heading}里输入，或点下面的建议。建议来自行程的地点、天数和公里数。'],
      },
      {
        id: 'captions',
        at: 'text',
        press: '#panel [data-act=captions]',
        need: 'photo',
        vi: [
          'Viết chú thích cho ảnh',
          'Bấm {cap.btn} để app viết theo giờ chụp. Muốn tự viết thì chọn ảnh ở thẻ {tab.trip} và gõ vào ô {trip.caption}. Chú thích của bạn không bao giờ bị sửa.',
        ],
        en: [
          'Captions for the photos',
          'Press {cap.btn} to have them written from the hour of each photo. To write your own, select a photo on the tab {tab.trip} and use the field {trip.caption}. Yours are never changed.',
        ],
        ja: [
          '写真にキャプションをつける',
          '{cap.btn}を押すと撮影時刻から書いてくれます。自分で書くには{tab.trip}タブで写真を選び、{trip.caption}に入力します。自分で書いたものは変更されません。',
        ],
        zh: [
          '给照片写说明',
          '点{cap.btn}，应用按拍摄时间来写。想自己写，就在{tab.trip}标签选中照片，在{trip.caption}里输入。你写的说明不会被改动。',
        ],
      },
      {
        id: 'fonts',
        at: 'text',
        press: '#panel .fonts button',
        vi: ['Đổi font', 'Chọn trong mục {text.fonts}, hoặc bấm {font.add} để dùng font của bạn.'],
        en: ['Change the font', 'Choose under {text.fonts}, or press {font.add} to use one of your own.'],
        ja: ['フォントを変える', '{text.fonts}から選ぶか、{font.add}を押して自分のフォントを使います。'],
        zh: ['更换字体', '在{text.fonts}里选择，或点{font.add}使用自己的字体。'],
      },
      {
        id: 'languages',
        at: 'trip',
        press: '#editor header [data-icon=settings]',
        vi: [
          'Một chuyến đi, hai ngôn ngữ',
          'Mở {set.title}, chọn {set.lang1} và {set.lang2}. Xuất một lần sẽ có hai video. Hai nút cạnh {play.play} đổi ngôn ngữ đang xem và đang gõ.',
        ],
        en: [
          'One trip in two languages',
          'Open {set.title} and choose {set.lang1} and {set.lang2}. One export then makes two videos. Two buttons beside {play.play} switch the language you see and type.',
        ],
        ja: [
          '一つの旅を二つの言語で',
          '{set.title}を開き、{set.lang1}と{set.lang2}を選びます。一度の書き出しで動画が二つできます。{play.play}の横の二つのボタンで、表示と入力の言語を切り替えます。',
        ],
        zh: [
          '一趟旅行，两种语言',
          '打开{set.title}，选择{set.lang1}和{set.lang2}。导出一次就有两个视频。{play.play}旁边的两个按钮用来切换显示和输入的语言。',
        ],
      },
    ],
  },
  {
    id: 'sound',
    vi: 'Nhạc và âm thanh',
    en: 'Music and sound',
    ja: '音楽と音',
    zh: '音乐和声音',
    entries: [
      {
        id: 'music',
        at: 'music',
        press: '#panel [data-act=music]',
        vi: [
          'Chọn nhạc',
          'Có bốn bài tạo sẵn, dùng thoải mái trong video của bạn. {mu.use} mở bài trên máy; bạn cần có quyền dùng bài đó khi đăng.',
        ],
        en: [
          'Choose the music',
          'There are four generated tunes, free to use in your videos. {mu.use} opens a song from your device; you need the right to use it when you post the video.',
        ],
        ja: [
          '音楽を選ぶ',
          '自由に使える曲が4つ入っています。{mu.use}で端末の曲を開けますが、投稿するにはその曲を使う権利が必要です。',
        ],
        zh: [
          '选择音乐',
          '内置四首生成的曲子，可以在视频中自由使用。{mu.use}可打开设备上的歌曲；发布时你需要拥有使用权。',
        ],
      },
      {
        id: 'beat',
        at: 'music',
        press: '#panel [data-act=onbeat]',
        need: 'song',
        vi: [
          'Cho ảnh hiện đúng nhịp',
          'Dùng nhạc của bạn hoặc Lo-fi rồi bật {mu.beat}. Bài nhạc cần có nhịp đều. Ba bài còn lại đã khớp nhịp sẵn nên không có nút này.',
        ],
        en: [
          'Photos on the beat',
          'Use your own song or Lo-fi, then switch on {mu.beat}. The song needs a steady rhythm. The other three tunes are on the beat already, so they do not have this switch.',
        ],
        ja: [
          '写真を拍に合わせる',
          '自分の曲かLo-fiを使い、{mu.beat}をオンにします。リズムが一定の曲が向いています。ほかの3曲は最初から拍に合っているので、このスイッチはありません。',
        ],
        zh: [
          '让照片踩准节拍',
          '使用自己的歌曲或 Lo-fi，然后打开{mu.beat}。歌曲的节奏需要稳定。其余三首本来就合拍，所以没有这个开关。',
        ],
      },
      {
        id: 'sounds',
        at: 'music',
        press: '#panel [data-act=popsound]',
        vi: [
          'Tiếng khi ảnh hiện và khi tới nơi',
          'Mở {mu.onPhoto} hoặc {mu.onArrive} rồi bấm từng tiếng để nghe. Tiếng xe và màn kết nằm ở {mu.wayEnd}.',
        ],
        en: [
          'Sounds for photos and arrivals',
          'Open {mu.onPhoto} or {mu.onArrive} and press a sound to hear it. Vehicles and the ending are under {mu.wayEnd}.',
        ],
        ja: [
          '写真と到着の音',
          '{mu.onPhoto}か{mu.onArrive}を開き、音を押して聞いてみます。乗り物とエンディングの音は{mu.wayEnd}にあります。',
        ],
        zh: [
          '照片出现和到达时的声音',
          '打开{mu.onPhoto}或{mu.onArrive}，点一个声音试听。交通工具和片尾的声音在{mu.wayEnd}里。',
        ],
      },
      {
        id: 'volume',
        at: 'music',
        press: '#panel [data-bind^="audio."]',
        vi: [
          'Chỉnh âm lượng',
          'Ba thanh riêng: {mu.music}, {mu.sfx}, {mu.clip}. Bấm đúp vào thanh để về mức ban đầu.',
        ],
        en: [
          'Set the volume',
          'Three sliders: {mu.music}, {mu.sfx}, {mu.clip}. Double-click one to return it to its default.',
        ],
        ja: [
          '音量を調整する',
          '{mu.music}、{mu.sfx}、{mu.clip}の3つのスライダーがあります。ダブルクリックで初期値に戻ります。',
        ],
        zh: ['调节音量', '三个滑块：{mu.music}、{mu.sfx}、{mu.clip}。双击滑块恢复默认值。'],
      },
    ],
  },
  {
    id: 'out',
    vi: 'Xuất và chia sẻ',
    en: 'Export and share',
    ja: '書き出しと共有',
    zh: '导出和分享',
    entries: [
      {
        id: 'formats',
        at: 'export',
        press: '#panel [data-act=format]',
        vi: [
          'Chọn khung video',
          'Dọc 9:16 cho TikTok, Reels và story, 4:5 cho bài đăng, ngang 16:9 cho YouTube và tivi. Đổi lúc nào cũng được, không phải làm lại.',
        ],
        en: [
          'Choose the format',
          'Tall 9:16 for TikTok, Reels and stories, 4:5 for posts, wide 16:9 for YouTube and television. Change it at any time without starting over.',
        ],
        ja: [
          '動画の形を選ぶ',
          '縦9:16はTikTok、Reels、ストーリー向け、4:5は投稿向け、横16:9はYouTubeやテレビ向けです。いつでも変えられ、作り直しは不要です。',
        ],
        zh: [
          '选择画面比例',
          '竖屏 9:16 适合 TikTok、Reels 和快拍，4:5 适合帖子，横屏 16:9 适合 YouTube 和电视。随时可以更改，不用重做。',
        ],
      },
      {
        id: 'length',
        at: 'export',
        press: '#panel [data-act=fit]',
        need: 'leg',
        vi: [
          'Rút video còn 15, 30 hoặc 60 giây',
          'Bấm số giây ở dòng {fit.title}. App đổi thời gian dừng ở mỗi nơi cho vừa. {fit.auto} trả lại như cũ.',
        ],
        en: [
          'Fit 15, 30 or 60 seconds',
          'Press a number in the row {fit.title}. The app changes how long the video stays at each place. {fit.auto} goes back.',
        ],
        ja: [
          '15、30、60秒に収める',
          '{fit.title}の行で秒数を押します。各場所にとどまる時間が調整されます。{fit.auto}で元に戻ります。',
        ],
        zh: [
          '压缩到 15、30 或 60 秒',
          '在{fit.title}一行点秒数。应用会调整在每个地方停留的时间。点{fit.auto}恢复。',
        ],
      },
      {
        id: 'export',
        at: 'export',
        press: '#panel [data-act=export]',
        need: 'leg',
        vi: [
          'Xuất video',
          'Chọn {ex.quality} rồi bấm {ex.one}. Mục {ex.check} nhắc những chỗ còn thiếu, ví dụ chặng chưa có ngày. Video xong nằm ở mục {ex.done} ngay bên dưới.',
        ],
        en: [
          'Export the video',
          'Choose {ex.quality}, then press {ex.one}. {ex.check} points out what is missing, such as a leg without a date. Finished videos are listed below under {ex.done}.',
        ],
        ja: [
          '動画を書き出す',
          '{ex.quality}を選んで{ex.one}を押します。{ex.check}は日付のない区間など、足りないものを知らせます。できた動画は下の{ex.done}に並びます。',
        ],
        zh: [
          '导出视频',
          '选择{ex.quality}，再点{ex.one}。{ex.check}会提醒缺少的内容，例如没有日期的行程。完成的视频列在下方的{ex.done}里。',
        ],
      },
      {
        id: 'videos',
        at: 'videos',
        press: '#page .videos article, #page .empty',
        vi: [
          'Xem lại mọi video đã xuất',
          'Trang {page.projects} có mục {page.videos}, gom video của tất cả dự án. Xem, tải về hoặc xóa bớt cho nhẹ máy ngay tại đó.',
        ],
        en: [
          'All exported videos in one place',
          'The page {page.projects} has {page.videos}, with the videos of all projects. Watch, download, or delete some to free space.',
        ],
        ja: [
          '書き出した動画をまとめて見る',
          '{page.projects}ページの{page.videos}に、すべてのプロジェクトの動画が並びます。再生、ダウンロードのほか、削除して容量を空けられます。',
        ],
        zh: [
          '集中查看已导出的视频',
          '{page.projects}页面里的{page.videos}汇集了所有项目的视频。可以在那里观看、下载，或删除一些来腾出空间。',
        ],
      },
      {
        id: 'cover',
        at: 'export',
        press: '#panel [data-act=cover]',
        need: 'leg',
        vi: [
          'Lưu ảnh bìa',
          'Kéo dòng thời gian tới lúc đẹp nhất rồi bấm nút lưu ảnh bìa ở thẻ {tab.export}. Ảnh có đúng cỡ của video.',
        ],
        en: [
          'Save a cover picture',
          'Drag the timeline to the best moment, then press the button for the cover picture on the tab {tab.export}. The picture has the size of the video.',
        ],
        ja: [
          'カバー画像を保存する',
          'タイムラインをいちばん良い場面に合わせ、{tab.export}タブのカバー画像のボタンを押します。画像は動画と同じ大きさです。',
        ],
        zh: [
          '保存封面图',
          '把时间轴拖到最好看的一刻，再点{tab.export}标签里的封面按钮。图片与视频尺寸相同。',
        ],
      },
      {
        id: 'poster',
        at: 'export',
        press: '#panel [data-act=poster]',
        need: 'leg',
        vi: [
          'Làm áp phích của chuyến đi',
          'Mục {poster.title} vẽ bản đồ, đường đi, các nơi và con số thành một tấm ảnh: khổ A4 để in hoặc 9:16 để làm hình nền.',
        ],
        en: [
          'A poster of the trip',
          '{poster.title} draws the map, the route, the places and the numbers as one picture: A4 for printing or 9:16 for a screen.',
        ],
        ja: [
          '旅のポスターを作る',
          '{poster.title}は地図、ルート、場所、数字を一枚の絵にします。印刷用のA4と、画面用の9:16があります。',
        ],
        zh: [
          '制作行程海报',
          '{poster.title}把地图、路线、地点和数字画成一张图：A4 用于打印，9:16 用作壁纸。',
        ],
      },
      {
        id: 'words',
        at: 'export',
        press: '#panel [data-act=words]',
        need: 'leg',
        vi: [
          'Gửi lịch trình bằng chữ',
          'Bấm {words.copy} rồi dán vào tin nhắn. Người nhận có thể dán lại vào {type.btn} để tạo đúng hành trình đó.',
        ],
        en: [
          'Send the plan as text',
          'Press {words.copy} and paste it into a chat. Whoever gets it can paste it into {type.btn} and have the same trip.',
        ],
        ja: [
          '旅程を文字で送る',
          '{words.copy}を押してチャットに貼り付けます。受け取った人は{type.btn}に貼り付けると同じ旅程を作れます。',
        ],
        zh: [
          '用文字发送行程',
          '点{words.copy}，粘贴到聊天里。收到的人把它粘贴到{type.btn}，就能得到同样的行程。',
        ],
      },
    ],
  },
  {
    id: 'app',
    vi: 'Dự án và cài đặt',
    en: 'Projects and settings',
    ja: 'プロジェクトと設定',
    zh: '项目和设置',
    entries: [
      {
        id: 'home',
        at: 'home',
        press: '#goon, #new',
        vi: [
          'Trang chính',
          'Mở lại dự án sửa gần nhất, bắt đầu chuyến mới và xem bạn đã đi bao nhiêu nước, bao nhiêu km.',
        ],
        en: [
          'The first page',
          'Go on with the project you edited last, begin a new trip, and see how many countries and kilometres you have travelled.',
        ],
        ja: [
          'ホーム',
          '最後に編集したプロジェクトの続きや新しい旅を始められます。訪れた国の数や距離も見られます。',
        ],
        zh: ['首页', '继续上次编辑的项目、开始新的旅行，并查看去过多少国家、走了多少公里。'],
      },
      {
        id: 'projects',
        at: 'projects',
        press: '.cards [data-dup]',
        need: 'project',
        vi: [
          'Nhân bản hoặc xóa dự án',
          'Trong trang {page.projects}, mỗi thẻ có nút {home.dup} và {home.del}. Nhân bản trước khi thử một kiểu khác hẳn. Dự án xóa đi nằm trong thùng rác.',
        ],
        en: [
          'Duplicate or delete a project',
          'On the page {page.projects} every card has {home.dup} and {home.del}. Duplicate a project before you try something very different. Deleted ones wait in the trash.',
        ],
        ja: [
          'プロジェクトの複製と削除',
          '{page.projects}ページの各カードに{home.dup}と{home.del}があります。大きく変えてみる前に複製しておくと安心です。削除したものはゴミ箱に残ります。',
        ],
        zh: [
          '复制或删除项目',
          '在{page.projects}页面，每张卡片都有{home.dup}和{home.del}。想大改之前，先复制一份。删除的项目会放在回收站。',
        ],
      },
      {
        id: 'find',
        at: 'projects',
        press: '#find, .cards article',
        need: 'project',
        vi: [
          'Tìm, sắp xếp và ghim dự án',
          'Trang {page.projects} tìm được theo tên dự án hoặc tên nơi đã đến, và xếp theo lần sửa, ngày đi hoặc tên. Ngôi sao ở góc ảnh ghim dự án lên đầu. Ô tìm kiếm hiện khi có từ 5 dự án.',
        ],
        en: [
          'Find, sort and pin projects',
          'The page {page.projects} searches names of projects and places, and sorts by last edit, day of the trip or name. The star on the picture keeps a project on top. The search box appears from 5 projects on.',
        ],
        ja: [
          'プロジェクトを探す、並べる、固定する',
          '{page.projects}ページではプロジェクト名や場所の名前で検索でき、編集順、旅の日付順、名前順に並べられます。写真の角の星で先頭に固定します。検索欄は5件以上で表示されます。',
        ],
        zh: [
          '查找、排序和置顶项目',
          '{page.projects}页面可以按项目名或地名搜索，并按编辑时间、出行日期或名称排序。图片角上的星星可以置顶项目。有 5 个以上项目时会显示搜索框。',
        ],
      },
      {
        id: 'trash',
        at: 'trash',
        press: '#page .trash li, #page .empty',
        vi: [
          'Lấy lại dự án đã xóa',
          'Mở {page.trash} trong trang {page.projects} rồi bấm {trash.restore}. Dự án nằm ở đó cho đến khi bạn bấm {trash.drop}.',
        ],
        en: [
          'Get a deleted project back',
          'Open {page.trash} on the page {page.projects} and press {trash.restore}. A project stays there until you press {trash.drop}.',
        ],
        ja: [
          '削除したプロジェクトを戻す',
          '{page.projects}ページの{page.trash}を開き、{trash.restore}を押します。{trash.drop}を押すまで残っています。',
        ],
        zh: [
          '找回删除的项目',
          '在{page.projects}页面打开{page.trash}，点{trash.restore}。项目会一直留在那里，直到你点{trash.drop}。',
        ],
      },
      {
        id: 'backup',
        at: 'projects',
        press: '#backup',
        need: 'project',
        vi: [
          'Sao lưu mọi dự án',
          'Bấm {back.all} để có một file chứa tất cả dự án kèm ảnh, video và nhạc. Trên máy khác, {pack.open} thêm lại tất cả. Hơn 4 GB thì app chia thành nhiều file.',
        ],
        en: [
          'Back up all projects',
          'Press {back.all} for one file with every project and its photos, videos and sounds. On another device {pack.open} adds them all. Above 4 GB the app makes several files.',
        ],
        ja: [
          'すべてのプロジェクトをバックアップする',
          '{back.all}を押すと、写真、動画、音を含むすべてのプロジェクトが一つのファイルになります。別の端末では{pack.open}でまとめて追加できます。4GBを超えると複数のファイルに分かれます。',
        ],
        zh: [
          '备份所有项目',
          '点{back.all}，得到一个包含所有项目及其照片、视频和声音的文件。在另一台设备上用{pack.open}可全部添加。超过 4 GB 时会分成多个文件。',
        ],
      },
      {
        id: 'pack',
        at: 'projects',
        press: '.cards [data-pack]',
        need: 'project',
        vi: [
          'Chuyển dự án sang máy khác',
          'Bấm {pack.save} trên thẻ dự án để gói cả ảnh, video và nhạc vào một file. Trên máy kia bấm {pack.open}.',
        ],
        en: [
          'Move a project to another device',
          'Press {pack.save} on the card to put it into one file with its photos, videos and sounds. On the other device press {pack.open}.',
        ],
        ja: [
          'プロジェクトを別の端末へ移す',
          'カードの{pack.save}を押すと、写真、動画、音ごと一つのファイルになります。別の端末で{pack.open}を押します。',
        ],
        zh: [
          '把项目移到另一台设备',
          '点卡片上的{pack.save}，把照片、视频和声音一起打包成一个文件。在另一台设备上点{pack.open}。',
        ],
      },
      {
        id: 'map',
        at: 'map',
        press: '#page .mapshown',
        need: 'project',
        vi: [
          'Bản đồ mọi chuyến đi',
          'Trang {mymap.title} gộp các dự án vào một bản đồ. Chọn năm, bỏ chuyến không muốn hiện, rồi lưu ảnh để in hoặc chia sẻ.',
        ],
        en: [
          'A map of all trips',
          '{mymap.title} joins all projects on one map. Choose a year, leave out trips you do not want, and save the picture to print or share.',
        ],
        ja: [
          'すべての旅の地図',
          '{mymap.title}はすべてのプロジェクトを一枚の地図にまとめます。年を選び、不要な旅を外して、印刷や共有用に画像を保存できます。',
        ],
        zh: [
          '所有旅行的地图',
          '{mymap.title}把所有项目合在一张地图上。选择年份，去掉不想显示的旅行，再保存图片用于打印或分享。',
        ],
      },
      {
        id: 'applook',
        at: 'home',
        press: '#rail [data-icon=settings]',
        vi: [
          'Giao diện và ngôn ngữ của app',
          'Mở {set.title} để đổi nền sáng hay tối, góc, viền và màu nhấn. Ngôn ngữ của app chọn ở danh sách bên cạnh, tách riêng với ngôn ngữ trong video.',
        ],
        en: [
          'Look and language of the app',
          'Open {set.title} to choose a light or dark background, corners, edges and accent colour. The language of the app is in the list beside it, separate from that of the video.',
        ],
        ja: [
          'アプリの見た目と言語',
          '{set.title}で明るい背景と暗い背景、角、枠線、アクセントカラーを変えられます。アプリの言語は隣のリストで選び、動画の言語とは別です。',
        ],
        zh: [
          '应用的外观和语言',
          '打开{set.title}，可以更改浅色或深色背景、边角、边框和强调色。应用语言在旁边的列表里选择，与视频语言分开。',
        ],
      },
      {
        id: 'update',
        at: 'news',
        press: '#page .version',
        vi: [
          'Bản mới',
          'App trên Windows và Android tự tìm bản mới mỗi lần mở và hỏi bạn trước khi tải. Sau khi cập nhật, trang {page.news} cho biết có gì thay đổi. Dự án của bạn được giữ nguyên.',
        ],
        en: [
          'New versions',
          'The apps for Windows and Android look for a new version each time they open, and ask before they download it. After an update, {page.news} tells what changed. Your projects are kept.',
        ],
        ja: [
          '新しいバージョン',
          'Windows版とAndroid版は開くたびに新しいバージョンを確認し、ダウンロードの前にたずねます。更新後は{page.news}で変更点を見られます。プロジェクトはそのまま残ります。',
        ],
        zh: [
          '新版本',
          'Windows 和 Android 应用每次打开时都会检查新版本，下载前会先询问。更新后，{page.news}会说明有哪些变化。你的项目会保留。',
        ],
      },
    ],
  },
];
