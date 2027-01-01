// What came with each version, the newest first, for the page "What's new" and the window after an update
// (web/home/news.js). An item with a `demo` gets a moving picture (web/home/demos/); `go` is what its button opens: a tab
// of the editor, a page, or the name of a way to begin. A new release puts its entry on top (docs/RELEASING.md).
export const NEWS = [
  {
    version: '1.4.9',
    date: '2027-01-01',
    items: [
      {
        en: 'A Timeline file of Google Maps now shows all its trips in a list, with the places of each: tick one, several or all, and they become one video in the order of their days',
        vi: 'File dòng thời gian của Google Maps giờ hiện danh sách mọi chuyến kèm tên nơi đến: tích một, vài hoặc tất cả chuyến để ghép thành một video theo thứ tự ngày',
        ja: 'Google マップのタイムラインのファイルを開くと、すべての旅が行き先付きの一覧で表示されます。1つでも複数でも全部でも選べ、日付順に1本の動画になります',
        zh: '打开 Google 地图的时间轴文件后，所有行程会连同地点一起列出：勾选一趟、几趟或全部，按日期顺序合成一个视频',
      },
    ],
  },
  {
    version: '1.4.8',
    date: '2027-01-01',
    items: [
      {
        en: 'The Timeline of Google Maps gives more trips: from 30 km away from home instead of 60, with days out to sights along the way',
        vi: 'Dòng thời gian của Google Maps cho ra nhiều chuyến hơn: tính từ 30 km xa nhà thay vì 60, và giữ cả những chỗ đi chơi trong ngày',
        ja: 'Google マップのタイムラインから見つかる旅が増えました：自宅から60 kmではなく30 kmから対象になり、旅先からの日帰りの外出も残ります',
        zh: '从 Google 地图的时间轴能找到更多行程：离家 30 公里起就算，不再是 60 公里，途中的一日游也会保留',
      },
      {
        en: 'Waiting at an airport is no longer a stop, and fast trains that Google took for a car are trains again',
        vi: 'Chỗ chờ ở sân bay không còn bị tính là điểm dừng, và tàu cao tốc mà Google nhầm là ô tô được sửa lại thành tàu',
        ja: '空港での待ち時間は立ち寄り先に数えなくなりました。Google が車と間違えた高速鉄道は、電車に直ります',
        zh: '在机场候机不再算作一站；被 Google 误认为汽车的高铁会改回火车',
      },
    ],
  },
  {
    version: '1.4.7',
    date: '2026-12-29',
    items: [
      {
        en: 'New theme “Real Earth”: mountains with a sunny and a shady side, water that mirrors the sun, drifting clouds and air around the globe',
        vi: 'Bộ kiểu mới “Trái Đất thật”: núi có mặt nắng và mặt tối, biển phản chiếu mặt trời, mây trôi và lớp khí quyển quanh địa cầu',
        ja: '新しいテーマ「リアルな地球」：日なたと日陰のある山、太陽を映す海、流れる雲、地球を包む大気',
        zh: '新主题“真实地球”：山有向阳面和背阴面，海面映出阳光，云在飘动，地球外有一层大气',
      },
      {
        en: 'Colour filters for the map, in any theme: Cinema, Cold frontier, Golden hour, Vivid, Black and white. Photos and texts keep their colours',
        vi: 'Bộ lọc màu cho bản đồ, dùng với mọi bộ kiểu: Điện ảnh, Miền lạnh, Nắng vàng, Rực rỡ, Đen trắng. Ảnh và chữ giữ nguyên màu',
        ja: '地図のカラーフィルター（どのテーマでも使えます）：シネマ、寒冷の地、黄金の光、鮮やか、白黒。写真と文字の色はそのままです',
        zh: '地图色彩滤镜，适用于任何主题：电影感、寒境、金色时光、鲜艳、黑白。照片和文字的颜色不变',
      },
      {
        en: 'Routes are drawn faster during an export, and only the sharp maps a trip needs are loaded for it',
        vi: 'Đường đi được vẽ nhanh hơn khi xuất video, và chỉ nạp những bản đồ nét mà chuyến đi cần',
        ja: '書き出し中のルートの描画が速くなり、くっきりした地図は旅に必要な分だけ読み込むようになりました',
        zh: '导出时路线绘制更快，并且只载入行程需要的清晰地图',
      },
    ],
  },
  {
    version: '1.4.6',
    date: '2026-12-27',
    items: [
      {
        en: 'Sharp close-up maps in many more places: Singapore, Malaysia and the south of Thailand, most of Europe, and both coasts of the United States',
        vi: 'Bản đồ nét khi nhìn gần ở nhiều nơi hơn: Singapore, Malaysia, miền nam Thái Lan, phần lớn châu Âu và hai bờ nước Mỹ',
        ja: '近くで見てもくっきりした地図が広がりました：シンガポール、マレーシア、タイ南部、ヨーロッパの大部分、アメリカの東海岸と西海岸',
        zh: '更多地方的近景地图变清晰：新加坡、马来西亚、泰国南部、欧洲大部分地区，以及美国东西海岸',
      },
      {
        en: 'Windows: the app needs far less memory, and playing the preview takes about half the power',
        vi: 'Windows: ứng dụng tốn ít bộ nhớ hơn hẳn, phát xem trước chỉ tốn khoảng một nửa điện so với trước',
        ja: 'Windows：メモリの使用量が大きく減り、プレビュー再生の消費電力も約半分になりました',
        zh: 'Windows：占用内存大幅减少，播放预览的耗电约为原来的一半',
      },
      {
        en: 'Android: less memory, photos are added faster, and more phones export with their video chip, which is easier on the processor',
        vi: 'Android: tốn ít bộ nhớ hơn, thêm ảnh nhanh hơn, và nhiều máy hơn xuất video bằng chip video nên đỡ nặng máy',
        ja: 'Android：メモリの使用量が減り、写真の追加が速くなりました。動画専用チップで書き出せる機種も増え、本体への負担が軽くなります',
        zh: 'Android：占用内存更少，添加照片更快；更多手机可用视频芯片导出，处理器负担更轻',
      },
      {
        en: 'To try out, in Settings under “Experimental features”: a video straight from your photos, “Guess where”, holding the video to change it, photos that go to their places in a planned trip, and one video of several trips',
        vi: 'Để dùng thử, bật trong Cài đặt > “Chức năng thử nghiệm”: ảnh thành video ngay, “Đoán xem ở đâu”, giữ vào video để sửa, ảnh tự về đúng nơi trong hành trình có sẵn, và một video ghép từ nhiều chuyến',
        ja: 'お試し機能（設定の「試験中の機能」でオン）：写真からすぐに動画、「どこか当てよう」、動画を長押しして編集、計画済みの旅に写真を自動で振り分け、複数の旅を1本の動画に',
        zh: '可在设置的“试验功能”中试用：照片直接变成视频、“猜猜在哪里”、长按视频即可修改、照片自动归入已计划的行程，以及把多次旅行合成一个视频',
      },
      {
        en: 'The computer no longer falls asleep during an export, and flights over the far north are a clean arc on the flat map',
        vi: 'Máy tính không còn tự ngủ khi đang xuất video, và chuyến bay qua vùng cực bắc hiện thành một vòng cung gọn trên bản đồ phẳng',
        ja: '書き出し中にパソコンがスリープしなくなりました。北極近くを通る便は、平面の地図できれいな弧になります',
        zh: '导出时电脑不再自动休眠；经过北极附近的航班在平面地图上显示为一条平滑的弧线',
      },
    ],
  },
  {
    version: '1.4.5',
    date: '2026-12-27',
    items: [
      {
        en: 'Full screen photos: a tall photo or clip in a wide video is shown whole and sharp on a blurred background, no longer enlarged and cut',
        vi: 'Ảnh tràn màn hình: ảnh hay video dọc đặt trong khung ngang giờ hiện trọn và nét trên nền mờ, không còn bị phóng to và cắt mất',
        ja: '全画面の写真：横長の動画に入れた縦長の写真や動画が、拡大されて切れることなく、ぼかした背景の上に全体がくっきり表示されます',
        zh: '全屏照片：横屏视频里的竖屏照片和视频，现在会完整清晰地显示在模糊背景上，不再被放大和裁掉',
      },
      {
        en: 'The same for wide photos in a tall video',
        vi: 'Ảnh chụp ngang trong video dọc cũng vậy',
        ja: '縦長の動画に入れた横長の写真も同じです',
        zh: '竖屏视频里的横向照片也一样',
      },
    ],
  },
  {
    version: '1.4.4',
    date: '2026-12-25',
    items: [
      {
        en: 'Windows: a much smaller installer, 95 MB instead of 156, and about a third of the space once installed',
        vi: 'Windows: bộ cài nhẹ hơn nhiều, 95 MB thay vì 156, cài xong chỉ chiếm khoảng một phần ba so với trước',
        ja: 'Windows：インストーラーが156 MBから95 MBに小さくなり、インストール後の容量も約3分の1になりました',
        zh: 'Windows：安装包从 156 MB 缩小到 95 MB，安装后占用空间约为原来的三分之一',
      },
      {
        en: 'Android: the app is a quarter smaller',
        vi: 'Android: ứng dụng nhẹ hơn khoảng một phần tư',
        ja: 'Android：アプリの容量が約4分の1小さくなりました',
        zh: 'Android：应用体积缩小约四分之一',
      },
      {
        en: 'Windows: the soundtrack of a video is ready sooner',
        vi: 'Windows: nhạc và âm thanh của video được tạo nhanh hơn',
        ja: 'Windows：動画の音楽と効果音がより早くできあがります',
        zh: 'Windows：视频的音乐和音效生成得更快',
      },
    ],
  },
  {
    version: '1.4.3',
    date: '2026-12-25',
    items: [
      {
        en: 'The volume sliders work: a lower volume is really quieter, in the preview and in the exported video',
        vi: 'Thanh âm lượng đã có tác dụng: hạ xuống là nhỏ đi thật, cả khi xem trước lẫn trong video xuất ra',
        ja: '音量スライダーが正しく働きます：下げるとプレビューでも書き出した動画でも小さくなります',
        zh: '音量滑块真正生效：调低后，预览和导出的视频都会变小声',
      },
      {
        en: 'Change the volumes while the video plays: you hear it at once and the video goes on',
        vi: 'Chỉnh âm lượng lúc video đang phát: nghe đổi ngay, video vẫn chạy tiếp',
        ja: '再生中に音量を変えられます：すぐに反映され、動画は止まりません',
        zh: '播放时即可调节音量：立即听到变化，视频不会停下',
      },
      {
        en: 'Choosing another tune or sound no longer stops the video',
        vi: 'Đổi bài nhạc hay âm thanh khác cũng không làm dừng video',
        ja: '曲や効果音を変えても動画が止まらなくなりました',
        zh: '更换音乐或音效时，视频也不再停下',
      },
    ],
  },
  {
    version: '1.4.2',
    date: '2026-12-25',
    items: [
      {
        en: 'On the website, the first trip opens about three times as fast on a slow connection: a light globe comes first, the sharp one follows',
        vi: 'Trên bản web, chuyến đầu tiên mở nhanh hơn khoảng ba lần khi mạng chậm: địa cầu bản nhẹ hiện trước, bản nét theo sau',
        ja: 'ブラウザー版：遅い回線でも最初の旅が約3倍速く開きます。軽い地球儀を先に表示し、あとから鮮明な画像に',
        zh: '网页版：网速慢时，第一个旅程的打开速度约为原来的三倍，先显示轻量地球，再换成清晰的',
      },
      {
        en: 'The website shows its first page at once instead of a blank screen',
        vi: 'Bản web hiện khung trang ngay, không còn màn hình trắng',
        ja: 'ブラウザー版は白い画面の代わりに、すぐにページの形を表示',
        zh: '网页版会立即显示页面框架，不再是白屏',
      },
      {
        en: 'On phones, long sections of Style and Text fold away and show your present choice',
        vi: 'Trên điện thoại, các mục dài ở Kiểu và Chữ được gập lại, ghi sẵn lựa chọn hiện tại',
        ja: 'スマホでは「デザイン」と「文字」の長い項目を折りたたみ、今の設定を表示',
        zh: '手机上，“样式”和“文字”里较长的部分会折叠，并显示当前选择',
      },
      {
        en: 'Switches are easier to hit: a tap on the words works too',
        vi: 'Công tắc dễ bấm hơn: chạm vào chữ cũng được',
        ja: 'スイッチが押しやすく：文字の部分をタップしても切り替わります',
        zh: '开关更容易点中：点文字也可以',
      },
    ],
  },
  {
    version: '1.4.1',
    date: '2026-12-25',
    items: [
      {
        en: 'The website opens faster: the first page is less than half as large as before',
        vi: 'Bản web mở nhanh hơn: trang đầu tải chưa đến một nửa so với trước',
        ja: 'ブラウザー版の起動が速く：最初の読み込みが半分以下に',
        zh: '网页版打开更快：首页下载量不到原来的一半',
      },
      {
        en: 'Long lists of projects appear faster on the website and on phones',
        vi: 'Danh sách nhiều dự án hiện nhanh hơn trên bản web và điện thoại',
        ja: 'ブラウザー版とスマホで、たくさんのプロジェクトも素早く表示',
        zh: '网页版和手机上，项目较多时列表显示更快',
      },
      {
        en: 'Smaller apps for Windows and Android',
        vi: 'App Windows và Android nhẹ hơn',
        ja: 'Windows 版と Android 版のサイズを縮小',
        zh: 'Windows 和 Android 应用体积更小',
      },
      {
        en: 'Clearer texts in all four languages',
        vi: 'Câu chữ rõ hơn ở cả bốn ngôn ngữ',
        ja: '4言語の文章をよりわかりやすく',
        zh: '四种语言的文字更清楚',
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-25',
    items: [
      {
        demo: 'home',
        en: 'A new first page: go on with your latest trip, or begin one in three ways',
        vi: 'Trang chính mới: làm tiếp chuyến gần nhất, hoặc bắt đầu theo ba cách',
        ja: '新しいホーム画面：最近の旅の続きも、3つの始め方もここから',
        zh: '全新首页：继续最近的旅程，或用三种方式开始',
      },
      {
        demo: 'map',
        go: 'map',
        en: 'My map is a page of its own, and the first page counts your countries and kilometres',
        vi: 'Bản đồ của tôi có trang riêng, trang chính đếm số quốc gia và km bạn đã đi',
        ja: '「わたしの地図」が専用ページに。ホームには訪れた国の数と距離を表示',
        zh: '“我的地图”有了独立页面，首页会统计去过的国家和里程',
      },
      {
        demo: 'switches',
        go: 'guide',
        en: 'A guide to every function, with moving pictures. Show me lights up the button to press',
        vi: 'Hướng dẫn cho mọi chức năng, có hình động. Nút Chỉ cho tôi soi sáng đúng nút cần bấm',
        ja: 'すべての機能の使い方を動く絵で説明。「場所を見る」で押すボタンが光ります',
        zh: '每个功能都有动画讲解。点“带我去”会照亮要点的按钮',
      },
      {
        demo: 'plan',
        go: 'newtext',
        en: 'Write your plan understands “Day 1”, “tomorrow” and “next Friday”, and asks about names it does not know',
        vi: 'Viết lịch trình hiểu “Ngày 1”, “mai”, “thứ sáu tuần sau”, và hỏi lại tên chưa nhận ra',
        ja: '「予定を入力」が「1日目」「明日」「来週の金曜日」に対応。知らない名前はたずねます',
        zh: '“输入行程”能看懂“第一天”“明天”“下周五”，不认识的名字会问你',
      },
      {
        demo: 'find',
        go: 'projects',
        en: 'Find, sort and pin projects',
        vi: 'Tìm, sắp xếp và ghim dự án',
        ja: 'プロジェクトの検索、並べ替え、固定',
        zh: '查找、排序和置顶项目',
      },
      {
        demo: 'trash',
        go: 'trash',
        en: 'A trash: deleted projects come back with one press',
        vi: 'Thùng rác: dự án đã xóa khôi phục được bằng một nút',
        ja: 'ゴミ箱：削除したプロジェクトをワンタッチで復元',
        zh: '回收站：一键恢复已删除的项目',
      },
      {
        demo: 'backup',
        go: 'projects',
        en: 'Back up all projects into one file',
        vi: 'Sao lưu mọi dự án vào một file',
        ja: 'すべてのプロジェクトを一つのファイルにバックアップ',
        zh: '把所有项目备份到一个文件',
      },
      {
        demo: 'videos',
        go: 'videos',
        en: 'The exported videos of all projects on one page',
        vi: 'Video đã xuất của mọi dự án trên một trang',
        ja: 'すべてのプロジェクトの書き出した動画を一つのページに',
        zh: '在一个页面查看所有项目导出的视频',
      },
      {
        demo: 'keys',
        en: 'More keyboard shortcuts; press ? in a project to see them',
        vi: 'Thêm phím tắt; bấm ? trong dự án để xem',
        ja: 'キーボードショートカットを追加。プロジェクトで?を押すと一覧が出ます',
        zh: '更多键盘快捷键；在项目中按 ? 查看',
      },
      {
        en: 'A sample trip for people who are new here',
        vi: 'Chuyến đi mẫu cho người mới dùng',
        ja: 'はじめての人のためのサンプルの旅',
        zh: '为新用户准备的示例旅行',
      },
      {
        en: 'This page: what came with each version, shown once after an update',
        vi: 'Trang này: những gì có trong từng phiên bản, tự hiện một lần sau khi cập nhật',
        ja: 'このページ：各バージョンの新機能。更新後に一度だけ自動で表示',
        zh: '本页面：各版本的新内容，更新后自动显示一次',
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-25',
    items: [
      {
        demo: 'formats',
        go: 'export',
        en: 'Three formats: tall 9:16, post 4:5 and wide 16:9',
        vi: 'Ba khung hình: dọc 9:16, bài đăng 4:5 và ngang 16:9',
        ja: '3つの形：縦長 9:16、投稿 4:5、横 16:9',
        zh: '三种画幅：竖屏 9:16、帖子 4:5、横屏 16:9',
      },
      {
        demo: 'plan',
        go: 'newtext',
        en: 'Write your plan and get the legs, or open a Google Maps Timeline file',
        vi: 'Viết lịch trình là ra các chặng, hoặc mở file dòng thời gian Google Maps',
        ja: '文章で書いた予定や、Googleマップのタイムラインから行程を作成',
        zh: '写下计划即可生成行程，也能打开谷歌地图的时间轴文件',
      },
      {
        demo: 'map',
        go: 'map',
        en: 'My map of all your trips, and a poster for each one',
        vi: 'Bản đồ của tôi gộp mọi chuyến đi, và áp phích cho từng chuyến',
        ja: 'すべての旅をまとめる「わたしの地図」と、旅ごとのポスター',
        zh: '汇集所有旅程的“我的地图”，以及单程海报',
      },
      {
        demo: 'beat',
        go: 'music',
        en: 'Photos on the beat of the music',
        vi: 'Ảnh hiện theo nhịp nhạc',
        ja: '曲の拍に合わせて写真が登場',
        zh: '照片跟着音乐节拍出现',
      },
      {
        demo: 'day',
        go: 'style',
        en: 'Day and night on the globe, with the lights of towns',
        vi: 'Ngày và đêm trên quả địa cầu, có đèn thành phố',
        ja: '地球の昼と夜、街の明かり',
        zh: '地球上的昼夜变化与城市灯光',
      },
      {
        demo: 'stamp',
        go: 'style',
        en: 'Passport stamps, flag and heart markers, and three more photo frames',
        vi: 'Dấu mộc hộ chiếu, điểm đánh dấu hình cờ và trái tim, thêm ba khung ảnh',
        ja: 'パスポートのスタンプ、旗やハートのマーカー、新しい写真フレーム 3種',
        zh: '护照印章、国旗和爱心标记，以及三种新相框',
      },
      {
        demo: 'mood',
        go: 'style',
        en: 'A style chosen from your photos, evened out light, the best part of a clip',
        vi: 'Tự chọn kiểu theo ảnh, cân sáng ảnh, gợi ý đoạn video hay',
        ja: '写真に合うスタイルの提案、明るさの調整、動画のおすすめ部分',
        zh: '按照片推荐风格、均衡亮度、推荐视频片段',
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-24',
    items: [
      {
        en: 'A new logo, and icons on the buttons',
        vi: 'Logo mới, và biểu tượng trên các nút',
        ja: '新しいロゴと、ボタンのアイコン',
        zh: '全新标志，按钮加上图标',
      },
      {
        en: 'More room for the preview on phones',
        vi: 'Khung xem trước trên điện thoại rộng hơn',
        ja: 'スマホのプレビューが広く',
        zh: '手机上的预览空间更大',
      },
    ],
  },
  {
    version: '1.0.8',
    date: '2026-12-24',
    items: [
      {
        en: 'The Windows app stays fast after long exports',
        vi: 'Bản Windows không còn chậm sau khi xuất video dài',
        ja: '長い動画を書き出した後も Windows 版が軽快に',
        zh: '导出长视频后，Windows 版依然流畅',
      },
    ],
  },
  {
    version: '1.0.7',
    date: '2026-12-24',
    items: [
      {
        en: 'The whole app in the browser, nothing to install',
        vi: 'Dùng cả app ngay trên trình duyệt, không cần cài',
        ja: 'インストール不要のブラウザー版',
        zh: '浏览器里就能用完整应用，无需安装',
      },
      {
        en: 'Real routes from GPX and KML files',
        vi: 'Đường đi thật từ file GPX và KML',
        ja: 'GPX・KML ファイルから実際のルート',
        zh: '用 GPX 和 KML 文件画出真实路线',
      },
      {
        en: 'Suggested crops, captions written for you, three more tunes',
        vi: 'Gợi ý khung cắt, tự viết chú thích, thêm ba bản nhạc',
        ja: '切り抜きの提案、キャプションの自動作成、新しい曲 3つ',
        zh: '推荐裁剪、自动写说明，新增三首音乐',
      },
    ],
  },
  {
    version: '1.0.6',
    date: '2026-12-24',
    items: [
      {
        en: 'A trip proposed from your photo album',
        vi: 'Tạo chuyến đi từ album ảnh',
        ja: '写真のアルバムから旅を提案',
        zh: '根据相册生成行程',
      },
      {
        en: 'Finds faces and blurs them',
        vi: 'Tìm và làm mờ khuôn mặt',
        ja: '顔を見つけてぼかす',
        zh: '查找并模糊人脸',
      },
      {
        en: 'Project files between computer and phone, cover pictures, dark look',
        vi: 'File dự án chuyển giữa máy tính và điện thoại, ảnh bìa, giao diện tối',
        ja: 'パソコンとスマホで使えるプロジェクトファイル、表紙画像、ダーク表示',
        zh: '电脑和手机互传的项目文件、封面图、深色界面',
      },
    ],
  },
  {
    version: '1.0.3 – 1.0.5',
    date: '2026-12-24',
    items: [
      {
        en: 'Much faster exports on Windows and Android',
        vi: 'Xuất video nhanh hơn nhiều trên Windows và Android',
        ja: 'Windows と Android の書き出しを大幅に高速化',
        zh: 'Windows 和 Android 导出速度大幅提升',
      },
      {
        en: 'A frame for each photo, and a look for the app itself',
        vi: 'Khung riêng cho từng ảnh, và đổi được giao diện app',
        ja: '写真ごとのフレームと、アプリの見た目の変更',
        zh: '每张照片可用不同相框，应用外观也能调整',
      },
    ],
  },
  {
    version: '1.0.1 – 1.0.2',
    date: '2026-12-23',
    items: [
      {
        en: 'First public versions for Windows and Android',
        vi: 'Những bản công khai đầu tiên cho Windows và Android',
        ja: 'Windows 版と Android 版を初公開',
        zh: 'Windows 和 Android 首批公开版本',
      },
      {
        en: 'Videos in two languages at once, updates from inside the app',
        vi: 'Xuất video hai ngôn ngữ một lúc, cập nhật ngay trong app',
        ja: '2言語の動画を同時に作成、アプリ内からの更新',
        zh: '同时制作两种语言的视频，应用内更新',
      },
    ],
  },
];
/** The versions after `seen`; only the newest when that one is unknown. */
export const newsAfter = (seen, list = NEWS) => {
  const at = list.findIndex(n => n.version === seen);
  return list.slice(0, at < 0 ? 1 : at);
};
