export const CATEGORIES = [
  '全部',
  '起點與特殊格',
  '地產與豪宅',
  '商業與樂園',
  '自然與奇觀'
];

export const ISLANDS = [
  {
    id: 'go',
    num: '01',
    name: 'GO 起點碼頭',
    subtitle: '海岸起點・領取 $2000',
    district: '南岸海灣（低地 15m）',
    category: '起點與特殊格',
    q: 0,
    r: 2,
    elevation: 0.15,
    isSpecial: true,
    islandScale: 1.26,
    landmarkType: 'go_arch',
    accentColor: '#ef4444',
    deckColor: '#ef4444',
    cost: 0,
    price: '起點免費',
    transit: '連結糖果小鎮與命運神殿的海上門戶',
    summary: '大富翁群島的冒險起點！每次經過此島即可領取 $2000 旅費，從海平面沙灘緩緩踏上高低起伏的奇幻群島。',
    items: [
      { title: '紅金起點拱門', tag: '地標', desc: '閃耀金色箭頭指示環島前進方向。' },
      { title: '海平面沙灘', tag: '地形', desc: '全島海拔最低處，海浪輕拍六角岸邊。' },
      { title: '補給小艇碼頭', tag: '交通', desc: '補給船隻與環島旅人的出發點。' }
    ]
  },
  {
    id: 'candy_town',
    num: '02',
    name: '糖果卡通小鎮',
    subtitle: '入門地產・$600',
    district: '東南緩坡（海拔 38m）',
    category: '地產與豪宅',
    q: 1,
    r: 2,
    elevation: 0.38,
    landmarkType: 'cartoon_house',
    accentColor: '#fb7185',
    deckColor: '#fff1f2',
    cost: 600,
    price: '$600',
    transit: '斜坡木橋直通起點與機會島',
    summary: '色彩繽紛的入門級卡通住宅島，粉紅屋頂小屋冒著溫暖白煙，是新手玩家最愛搶購的第一塊地產。',
    items: [
      { title: '桃紅屋頂小屋', tag: '住宅', desc: '夜晚窗戶會亮起溫暖黃光，煙囪持續冒煙。' },
      { title: '糖果花圃', tag: '景觀', desc: '門前開滿五顏六色的卡通花朵。' },
      { title: '雙人散步廣場', tag: '社群', desc: '旅人們最常駐足聊天的木質小平台。' }
    ]
  },
  {
    id: 'chance_isle',
    num: '03',
    name: '機會奇遇島',
    subtitle: '事件格・隨機抽卡',
    district: '東岸丘陵（海拔 62m）',
    category: '起點與特殊格',
    q: 2,
    r: 1,
    elevation: 0.62,
    isSpecial: true,
    islandScale: 1.18,
    landmarkType: 'chance_monument',
    accentColor: '#f59e0b',
    deckColor: '#eab308',
    cost: 0,
    price: '機會事件',
    transit: '高架木橋連接彩虹海岸與燈塔港',
    summary: '矗立著巨型金色問號紀念碑的神秘島嶼，踩上這格可能獲得意外橫財，或是被傳送到火山溫泉泡湯！',
    items: [
      { title: '懸浮金色問號碑', tag: '奇觀', desc: '持續自轉並散發微光的幸運圖騰。' },
      { title: '幸運草地台', tag: '地形', desc: '抬升至 62 公尺的開闊視角平台。' },
      { title: '分岔斜坡橋', tag: '交通', desc: '可選擇往外環燈塔或切入內環別墅。' }
    ]
  },
  {
    id: 'harbor_lighthouse',
    num: '04',
    name: '霓虹燈塔港',
    subtitle: '公共事業・$1500',
    district: '極東岬角（海拔 30m）',
    category: '商業與樂園',
    q: 3,
    r: 0,
    elevation: 0.30,
    landmarkType: 'lighthouse',
    accentColor: '#0ea5e9',
    deckColor: '#e0f2fe',
    cost: 1500,
    price: '$1,500',
    transit: '指引帆船與鯊魚航道的海上燈塔',
    summary: '守護群島東部航道的紅白條紋燈塔，夜晚時塔頂光束旋轉閃耀，為周圍航行的帆船指明方向。',
    items: [
      { title: '旋轉光束燈塔', tag: '地標', desc: '夜晚與黃昏會點亮溫暖燈塔探照光。' },
      { title: '海風觀景台', tag: '景觀', desc: '可近距離觀察海面環繞的卡通鯊魚。' },
      { title: '漁港貨櫃亭', tag: '商業', desc: '過路船隻停靠繳交停泊費的據點。' }
    ]
  },
  {
    id: 'windmill_meadow',
    num: '05',
    name: '風車綠丘',
    subtitle: '農牧地產・$1000',
    district: '東北高丘（海拔 95m）',
    category: '自然與奇觀',
    q: 3,
    r: -1,
    elevation: 0.95,
    landmarkType: 'windmill',
    accentColor: '#10b981',
    deckColor: '#d1fae5',
    cost: 1000,
    price: '$1,000',
    transit: '爬升至東北高地的景觀坡道',
    summary: '地勢明顯抬升的翠綠風車山丘，巨大的四葉風車隨海風不停轉動，是俯瞰東部海域的最佳制高點。',
    items: [
      { title: '旋轉荷蘭風車', tag: '動態', desc: '四片彩色扇葉在山丘上迎風轉動。' },
      { title: '高山牧草坡', tag: '地形', desc: '海拔接近百公尺的涼爽高原草地。' },
      { title: '綠能發電站', tag: '設施', desc: '提供鄰近中央車站與銀行乾淨電力。' }
    ]
  },
  {
    id: 'central_station',
    num: '06',
    name: '環島中央車站',
    subtitle: '交通樞紐・$2000',
    district: '東中轉運台（海拔 72m）',
    category: '商業與樂園',
    q: 2,
    r: -1,
    elevation: 0.72,
    landmarkType: 'station',
    accentColor: '#6366f1',
    deckColor: '#e0e7ff',
    cost: 2000,
    price: '$2,000',
    transit: '四通八達的群島鐵道與橋樑交會站',
    summary: '擁有鐘樓與紅色尖頂的卡通火車站，是串聯低地海岸與高地火山區的核心交通樞紐。',
    items: [
      { title: '鐘樓月台大廳', tag: '交通', desc: '連結風車丘、黃金銀行與彩虹別墅。' },
      { title: '跨海鐵道天橋', tag: '動線', desc: '快速縮短環島一圈的黃金捷徑。' },
      { title: '旅客服務亭', tag: '服務', desc: '提供群島高低地形導覽圖。' }
    ]
  },
  {
    id: 'gold_bank',
    num: '07',
    name: '皇家黃金銀行',
    subtitle: '金融地標・$2800',
    district: '東北高台（海拔 118m）',
    category: '商業與樂園',
    q: 2,
    r: -2,
    elevation: 1.18,
    landmarkType: 'bank',
    accentColor: '#eab308',
    deckColor: '#fef9c3',
    cost: 2800,
    price: '$2,800',
    transit: '通往火山溫泉的財富階梯',
    summary: '坐落於高聳石台上的氣派黃金銀行，屋頂懸浮著閃亮金幣徽章，掌管整座大富翁群島的資金流動。',
    items: [
      { title: '旋轉金幣屋頂', tag: '地標', desc: '象徵財源滾滾的金色大錢幣。' },
      { title: '白玉石柱大廳', tag: '建築', desc: '古典列柱搭配暖色發光玻璃門。' },
      { title: '高台金庫坡道', tag: '地形', desc: '高踞 118 公尺岩盤上易守難攻。' }
    ]
  },
  {
    id: 'volcano_spa',
    num: '08',
    name: '熾熱火山溫泉',
    subtitle: '噴發傳送格・直達起點',
    district: '北峰聖山（海拔 175m）',
    category: '起點與特殊格',
    q: 1,
    r: -2,
    elevation: 1.75,
    isSpecial: true,
    islandScale: 1.18,
    landmarkType: 'volcano',
    accentColor: '#f97316',
    deckColor: '#f472b6',
    cost: 0,
    price: '火山傳送',
    transit: '全圖最高峰，踩到會被火山噴發直接傳送回起點！',
    summary: '整座群島海拔最高的危險火山島！只要踩到這格，火山就會劇烈噴發，直接把你噴飛傳送回「GO 起點碼頭」！',
    items: [
      { title: '發光火山口', tag: '奇觀', desc: '全地圖最高點，夜間散發溫暖橘紅光芒。' },
      { title: '溫泉蒸氣雲', tag: '動態', desc: '火山頂端不斷升起可愛卡通白煙。' },
      { title: '玄武岩峭壁', tag: '地形', desc: '從海面拔地而起的雄偉六角岩柱。' }
    ]
  },
  {
    id: 'sky_observatory',
    num: '09',
    name: '星空天文台',
    subtitle: '高地地產・$3200',
    district: '北岸高原（海拔 150m）',
    category: '自然與奇觀',
    q: 0,
    r: -2,
    elevation: 1.50,
    landmarkType: 'observatory',
    accentColor: '#8b5cf6',
    deckColor: '#ede9fe',
    cost: 3200,
    price: '$3,200',
    transit: '俯瞰整片群島與星空的高原棧道',
    summary: '建於北岸高山高原上的圓頂天文台，巨大望遠鏡朝向夜空繁星，切換到「夜晚」時景色最為迷人。',
    items: [
      { title: '藍紫圓頂觀測站', tag: '建築', desc: '配備傾斜望遠鏡筒的科學圓頂。' },
      { title: '高山星空露台', tag: '景觀', desc: '海拔 150 公尺的絕佳觀星據點。' },
      { title: '星象儀光環', tag: '夜間', desc: '夜晚會亮起夢幻紫藍燈光。' }
    ]
  },
  {
    id: 'crystal_villa',
    num: '10',
    name: '水晶雲端豪宅',
    subtitle: '頂級地產・$4000',
    district: '西北高坡（海拔 125m）',
    category: '地產與豪宅',
    q: -1,
    r: -1,
    elevation: 1.25,
    landmarkType: 'villa',
    accentColor: '#ec4899',
    deckColor: '#fce7f3',
    cost: 4000,
    price: '$4,000',
    transit: '連接天文台、島心飯店與積木要塞',
    summary: '全場地價最高的雲端雙層豪宅！擁有絢爛粉紫屋頂與大面積落地窗，過路費高得讓對手心驚膽跳。',
    items: [
      { title: '雙層夢幻豪宅', tag: '頂級', desc: '擁有陽台與尖塔的粉彩大宅邸。' },
      { title: '景觀游泳池', tag: '奢華', desc: '庭院附設清澈發藍的迷你泳池。' },
      { title: '雲端連接橋', tag: '動線', desc: '居高臨下俯瞰西側樂園與內環。' }
    ]
  },
  {
    id: 'jail_fort',
    num: '11',
    name: '積木要塞（探監島）',
    subtitle: '特殊格・暫停一回合',
    district: '西岸堡壘（海拔 50m）',
    category: '起點與特殊格',
    q: -2,
    r: 0,
    elevation: 0.50,
    isSpecial: true,
    islandScale: 1.18,
    landmarkType: 'fort',
    accentColor: '#64748b',
    deckColor: '#1e293b',
    cost: 0,
    price: '探監 / 休息',
    transit: '西側外環通道必經的石造城堡',
    summary: '可愛卡通風格的小型石頭堡壘！路過只是輕鬆探監，若抽到警車卡就會被送來這裡喝茶休息一回合。',
    items: [
      { title: '雙塔積木城堡', tag: '建築', desc: '帶有鋸齒城垛的可愛迷你石堡。' },
      { title: '瞭望哨燈', tag: '夜間', desc: '塔頂設有溫馨巡邏小燈。' },
      { title: '西岸海防堤', tag: '地形', desc: '穩固守護西側海域與鯊魚群。' }
    ]
  },
  {
    id: 'ferris_park',
    num: '12',
    name: '夢幻摩天輪樂園',
    subtitle: '娛樂地標・$2600',
    district: '西南海灣（海拔 35m）',
    category: '商業與樂園',
    q: -2,
    r: 1,
    elevation: 0.35,
    landmarkType: 'ferris_wheel',
    accentColor: '#f43f5e',
    deckColor: '#ffe4e6',
    cost: 2600,
    price: '$2,600',
    transit: '海濱低地樂園，連接積木要塞與大樹屋',
    summary: '色彩繽紛的海濱遊樂園！巨大的彩色摩天輪日夜不停旋轉，載著微笑的卡通車廂飽覽夕陽海景。',
    items: [
      { title: '旋轉彩虹摩天輪', tag: '動態', desc: '6 個彩色車廂保持水平緩緩旋轉。' },
      { title: '售票亭與氣球', tag: '商業', desc: '入口處有亮麗的彩色帳篷棚頂。' },
      { title: '海濱低地廣場', tag: '地形', desc: '貼近海面的開闊歡樂園區。' }
    ]
  },
  {
    id: 'treehouse_grove',
    num: '13',
    name: '大樹屋森林',
    subtitle: '自然地產・$1400',
    district: '內環綠洲（海拔 65m）',
    category: '自然與奇觀',
    q: -1,
    r: 1,
    elevation: 0.65,
    isSpecial: false,
    islandScale: 1.0,
    landmarkType: 'treehouse',
    accentColor: '#16a34a',
    deckColor: '#dcfce7',
    cost: 1400,
    price: '$1,400',
    transit: '連接夢幻摩天輪樂園與島心繽紛大飯店',
    summary: '長滿巨型卡通大樹與彩色果實的森林小島，樹幹旁搭著可愛的木頭小樹屋，微風吹過樹冠輕輕搖曳。',
    items: [
      { title: '會搖曳的巨型卡通樹', tag: '動態', desc: '層層翠綠樹冠結滿紅黃彩色果實。' },
      { title: '森林小樹屋', tag: '住宅', desc: '藏在樹蔭下的溫暖原木小屋。' },
      { title: '綠洲捷徑橋', tag: '交通', desc: '快速切入群島中心的核心綠道。' }
    ]
  },
  {
    id: 'royal_hotel',
    num: '14',
    name: '島心繽紛大飯店',
    subtitle: '核心地產・$3000',
    district: '群島中心高地（海拔 105m）',
    category: '地產與豪宅',
    q: 0,
    r: 0,
    elevation: 1.05,
    isSpecial: false,
    islandScale: 1.0,
    landmarkType: 'hotel',
    accentColor: '#db6a41',
    deckColor: '#ffedd5',
    cost: 3000,
    price: '$3,000',
    transit: '位於群島中心高地，連結大樹屋森林與命運神殿島',
    summary: '矗立在整座群島中心高地的五星級大飯店，擁有層層堆疊的橘紅屋頂與金色皇冠標誌，是玩家爭奪的核心地標。',
    items: [
      { title: '五層卡通大飯店', tag: '地標', desc: '夜晚整棟窗格閃耀金黃與天藍霓虹。' },
      { title: '島心觀景平台', tag: '地形', desc: '360 度環視所有高低起伏的六角島嶼。' },
      { title: 'VIP 迎賓大道', tag: '商業', desc: '匯聚來自各島嶼的觀光旅人。' }
    ]
  },
  {
    id: 'fate_shrine',
    num: '15',
    name: '命運神殿島',
    subtitle: '事件格・命運抉擇',
    district: '內環東台（海拔 85m）',
    category: '起點與特殊格',
    q: 1,
    r: 0,
    elevation: 0.85,
    isSpecial: true,
    islandScale: 1.18,
    landmarkType: 'fate_monument',
    accentColor: '#a855f7',
    deckColor: '#9333ea',
    cost: 0,
    price: '命運事件',
    transit: '連結島心繽紛大飯店與彩虹海岸別墅的命運高台',
    summary: '供奉著紫色驚嘆號水晶的命運島嶼，踏上這裡將面臨命運輪盤的考驗，決定是否能順利繞行一圈！',
    items: [
      { title: '紫晶驚嘆號碑', tag: '奇觀', desc: '懸浮旋轉並散發神秘紫光的紀念碑。' },
      { title: '神殿石階', tag: '地形', desc: '從 85 公尺高台一路下坡前往彩虹海岸別墅。' },
      { title: '祈福花壇', tag: '景觀', desc: '周圍點綴著發光小花與灌木。' }
    ]
  },
  {
    id: 'rainbow_villa',
    num: '16',
    name: '彩虹海岸別墅',
    subtitle: '中階地產・$1800',
    district: '東南內灣（海拔 52m）',
    category: '地產與豪宅',
    q: 1,
    r: 1,
    elevation: 0.52,
    isSpecial: false,
    islandScale: 1.0,
    landmarkType: 'rainbow_house',
    accentColor: '#06b6d4',
    deckColor: '#cffafe',
    cost: 1800,
    price: '$1,800',
    transit: '專屬雙橋直連 15 命運神殿島與 01 GO 起點碼頭',
    summary: '擁有天藍斜頂與彩虹色陽台的精緻度假別墅，位於內灣末段，僅以雙橋銜接命運神殿島與起點碼頭。',
    items: [
      { title: '海藍雙拼別墅', tag: '住宅', desc: '粉彩外牆搭配亮眼的藍綠屋頂。' },
      { title: '棕櫚樹庭院', tag: '景觀', desc: '熱帶風情的卡通樹與花圃點綴。' },
      { title: '起點銜接橋', tag: '動線', desc: '跨越海岸直抵 GO 起點碼頭。' }
    ]
  }
];

export const FLOWS = [
  {
    id: 'F1',
    title: '環島新手財富線',
    from: 'go',
    to: 'gold_bank',
    color: '#ef4444',
    resource: '起始旅費 → 銀行投資',
    desc: '從低地起點碼頭出發，一路爬升經過糖果小鎮、機會島與中央車站，直達高台黃金銀行存錢！'
  },
  {
    id: 'F2',
    title: '火山星空朝聖線',
    from: 'gold_bank',
    to: 'sky_observatory',
    color: '#f97316',
    resource: '高地峰頂觀光動線',
    desc: '橫越全圖最高峰熾熱火山溫泉，沿著高海拔山脊前往星空天文台觀星。'
  },
  {
    id: 'F3',
    title: '雲端豪宅樂園線',
    from: 'crystal_villa',
    to: 'ferris_park',
    color: '#ec4899',
    resource: '高地豪宅 → 海濱樂園',
    desc: '從 125 公尺高的水晶雲端豪宅一路下坡，經過積木要塞抵達熱鬧的夢幻摩天輪樂園。'
  },
  {
    id: 'F4',
    title: '島心綠洲捷徑線',
    from: 'treehouse_grove',
    to: 'central_station',
    color: '#10b981',
    resource: '內環跨區快速通道',
    desc: '穿越充滿芬多精的大樹屋森林、島心繽紛大飯店與彩虹別墅，快速抵達中央車站！'
  }
];

export const ASTRAL_DISTRICTS = [
  {
    id: 'aries_fire',
    name: '🔥 第一星區：星火白羊區',
    shortName: '星火白羊區',
    colorHex: '#f97316',
    glowHex: 0xff5a36,
    beamHex: 0xfb923c,
    islandIds: ['aries_spark', 'mars_magma', 'leo_corona', 'solar_flare']
  },
  {
    id: 'taurus_jade',
    name: '🌿 第二星區：翡翠金牛區',
    shortName: '翡翠金牛區',
    colorHex: '#10b981',
    glowHex: 0x22c55e,
    beamHex: 0x34d399,
    islandIds: ['taurus_jade', 'venus_rose', 'glass_barrier', 'zodiac_altar']
  },
  {
    id: 'scorpio_tide',
    name: '💧 第三星區：潮汐天蠍區',
    shortName: '潮汐天蠍區',
    colorHex: '#38bdf8',
    glowHex: 0x38bdf8,
    beamHex: 0x60a5fa,
    islandIds: ['cancer_tide', 'lunar_spring', 'scorpio_seal', 'pluto_crystal']
  },
  {
    id: 'aurora_crown',
    name: '✨ 第四星區：極光星冠區',
    shortName: '極光星冠區',
    colorHex: '#a855f7',
    glowHex: 0xc084fc,
    beamHex: 0xe879f9,
    islandIds: ['sagittarius_arrow', 'jupiter_storm', 'aquarius_aurora', 'neptune_shrine']
  }
];

function makeAstralCoord(idx, elev) {
  // 4-edge isometric diamond ring (8 segments per edge, corners at 0, 8, 16, 24)
  const c0 = { x: 0, z: 23.0 };
  const c1 = { x: 23.0, z: 0 };
  const c2 = { x: 0, z: -23.0 };
  const c3 = { x: -23.0, z: 0 };
  let x = 0;
  let z = 0;
  if (idx <= 8) {
    const t = idx / 8;
    x = c0.x + (c1.x - c0.x) * t;
    z = c0.z + (c1.z - c0.z) * t;
  } else if (idx <= 16) {
    const t = (idx - 8) / 8;
    x = c1.x + (c2.x - c1.x) * t;
    z = c1.z + (c2.z - c1.z) * t;
  } else if (idx <= 24) {
    const t = (idx - 16) / 8;
    x = c2.x + (c3.x - c2.x) * t;
    z = c2.z + (c3.z - c2.z) * t;
  } else {
    const t = (idx - 24) / 8;
    x = c3.x + (c0.x - c3.x) * t;
    z = c3.z + (c0.z - c3.z) * t;
  }
  const harmonizedElev = Number((0.35 + Math.max(0, (elev || 0.35) - 0.35) * 0.56).toFixed(2));
  return {
    worldX: Number(x.toFixed(2)),
    worldZ: Number(z.toFixed(2)),
    elevation: Math.min(0.95, harmonizedElev)
  };
}

export const ASTRAL_ISLANDS = [
  { id: 'astral_go', num: '01', name: '啟明星起點（GO）', tileType: 'go', isSpecial: true, cost: 0, districtId: null, accentColor: '#facc15', islandScale: 1.18, ...makeAstralCoord(0, 0.35) },
  { id: 'aries_spark', num: '02', name: '白羊星火島', tileType: 'property', cost: 1000, districtId: 'aries_fire', accentColor: '#f97316', ...makeAstralCoord(1, 0.55) },
  { id: 'mars_magma', num: '03', name: '火星熔晶島', tileType: 'property', cost: 1100, districtId: 'aries_fire', accentColor: '#ef4444', ...makeAstralCoord(2, 0.72) },
  { id: 'tarot_1', num: '04', name: '塔羅占星台', tileType: 'tarot', isSpecial: true, cost: 0, districtId: null, accentColor: '#c084fc', islandScale: 1.08, ...makeAstralCoord(3, 0.88) },
  { id: 'leo_corona', num: '05', name: '獅子日冕島', tileType: 'property', cost: 1200, districtId: 'aries_fire', accentColor: '#f59e0b', ...makeAstralCoord(4, 0.95) },
  { id: 'solar_flare', num: '06', name: '太陽耀斑島', tileType: 'property', cost: 1300, districtId: 'aries_fire', accentColor: '#fb923c', ...makeAstralCoord(5, 0.78) },
  { id: 'mana_fountain_1', num: '07', name: '魔力星核泉', tileType: 'mana_spring', isSpecial: true, cost: 0, districtId: null, accentColor: '#38bdf8', ...makeAstralCoord(6, 0.62) },
  { id: 'twin_gate_west', num: '08', name: '雙子星門（西側）', tileType: 'twin_gate', pairTileIdx: 23, isSpecial: true, cost: 0, districtId: null, accentColor: '#22d3ee', islandScale: 1.1, ...makeAstralCoord(7, 0.5) },
  { id: 'arcane_academy', num: '09', name: '奧術占星學院', tileType: 'academy_rest', restTurns: 2, isSpecial: true, cost: 0, districtId: null, accentColor: '#a855f7', islandScale: 1.18, ...makeAstralCoord(8, 0.85) },
  { id: 'taurus_jade', num: '10', name: '金牛翠玉島', tileType: 'property', cost: 1500, districtId: 'taurus_jade', accentColor: '#10b981', ...makeAstralCoord(9, 1.05) },
  { id: 'venus_rose', num: '11', name: '金星玫瑰島', tileType: 'property', cost: 1600, districtId: 'taurus_jade', accentColor: '#34d399', ...makeAstralCoord(10, 1.18) },
  { id: 'tarot_2', num: '12', name: '塔羅占星台', tileType: 'tarot', isSpecial: true, cost: 0, districtId: null, accentColor: '#c084fc', islandScale: 1.08, ...makeAstralCoord(11, 1.32) },
  { id: 'glass_barrier', num: '13', name: '琉璃結界島', tileType: 'property', cost: 1700, districtId: 'taurus_jade', accentColor: '#059669', ...makeAstralCoord(12, 1.42) },
  { id: 'zodiac_altar', num: '14', name: '黃道聖壇島', tileType: 'property', cost: 1800, districtId: 'taurus_jade', accentColor: '#22c55e', ...makeAstralCoord(13, 1.28) },
  { id: 'meteor_pool_1', num: '15', name: '流星許願池', tileType: 'meteor_pool', isSpecial: true, cost: 0, districtId: null, accentColor: '#fde047', ...makeAstralCoord(14, 1.08) },
  { id: 'mana_fountain_2', num: '16', name: '魔力星核泉', tileType: 'mana_spring', isSpecial: true, cost: 0, districtId: null, accentColor: '#38bdf8', ...makeAstralCoord(15, 0.92) },
  { id: 'tarot_3', num: '17', name: '塔羅占星台', tileType: 'tarot', isSpecial: true, cost: 0, districtId: null, accentColor: '#c084fc', islandScale: 1.16, ...makeAstralCoord(16, 1.02) },
  { id: 'cancer_tide', num: '18', name: '巨蟹潮汐島', tileType: 'property', cost: 2000, districtId: 'scorpio_tide', accentColor: '#38bdf8', ...makeAstralCoord(17, 0.85) },
  { id: 'lunar_spring', num: '19', name: '月神聖泉島', tileType: 'property', cost: 2100, districtId: 'scorpio_tide', accentColor: '#0ea5e9', ...makeAstralCoord(18, 0.68) },
  { id: 'meteor_pool_2', num: '20', name: '流星許願池', tileType: 'meteor_pool', isSpecial: true, cost: 0, districtId: null, accentColor: '#fde047', ...makeAstralCoord(19, 0.56) },
  { id: 'scorpio_seal', num: '21', name: '天蠍咒印島', tileType: 'property', cost: 2200, districtId: 'scorpio_tide', accentColor: '#60a5fa', ...makeAstralCoord(20, 0.72) },
  { id: 'pluto_crystal', num: '22', name: '冥王幽晶島', tileType: 'property', cost: 2400, districtId: 'scorpio_tide', accentColor: '#3b82f6', ...makeAstralCoord(21, 0.94) },
  { id: 'mana_fountain_3', num: '23', name: '魔力星核泉', tileType: 'mana_spring', isSpecial: true, cost: 0, districtId: null, accentColor: '#38bdf8', ...makeAstralCoord(22, 0.74) },
  { id: 'twin_gate_east', num: '24', name: '雙子星門（東側）', tileType: 'twin_gate', pairTileIdx: 7, isSpecial: true, cost: 0, districtId: null, accentColor: '#22d3ee', islandScale: 1.1, ...makeAstralCoord(23, 0.52) },
  { id: 'dream_nebula', num: '25', name: '夢境星雲園', tileType: 'dream_sleep', restTurns: 1, isSpecial: true, cost: 0, districtId: null, accentColor: '#818cf8', islandScale: 1.18, ...makeAstralCoord(24, 0.42) },
  { id: 'sagittarius_arrow', num: '26', name: '射手星矢島', tileType: 'property', cost: 2600, districtId: 'aurora_crown', accentColor: '#a855f7', ...makeAstralCoord(25, 0.64) },
  { id: 'jupiter_storm', num: '27', name: '木星風暴島', tileType: 'property', cost: 2800, districtId: 'aurora_crown', accentColor: '#c084fc', ...makeAstralCoord(26, 0.86) },
  { id: 'tarot_4', num: '28', name: '塔羅占星台', tileType: 'tarot', isSpecial: true, cost: 0, districtId: null, accentColor: '#c084fc', islandScale: 1.08, ...makeAstralCoord(27, 0.96) },
  { id: 'aquarius_aurora', num: '29', name: '水瓶極光島', tileType: 'property', cost: 3200, districtId: 'aurora_crown', accentColor: '#d946ef', ...makeAstralCoord(28, 1.12) },
  { id: 'neptune_shrine', num: '30', name: '海王星神島', tileType: 'property', cost: 3600, districtId: 'aurora_crown', accentColor: '#9333ea', ...makeAstralCoord(29, 1.26) },
  { id: 'astral_vault', num: '31', name: '星界寶庫', tileType: 'astral_vault', isSpecial: true, cost: 0, districtId: null, accentColor: '#facc15', islandScale: 1.1, ...makeAstralCoord(30, 0.78) },
  { id: 'wormhole_jump', num: '32', name: '蟲洞跳躍點', tileType: 'wormhole', isSpecial: true, cost: 0, districtId: null, accentColor: '#38bdf8', islandScale: 1.12, ...makeAstralCoord(31, 0.52) }
];

export const MAPS_CONFIG = {
  classic: {
    id: 'classic',
    name: '經典奇幻浮島',
    enName: 'CLASSIC FANTASY ISLES',
    badge: '☀️ 經典地圖',
    islands: ISLANDS,
    districts: [],
    theme: 'classic',
    overviewTarget: { x: 1.5, y: 0.7, z: 0.3 },
    overviewDistScale: 1.0
  },
  astral: {
    id: 'astral',
    name: '星夜魔法群島',
    enName: 'STARLIGHT ASTRAL ISLES',
    badge: '🔮 32 格星夜',
    islands: ASTRAL_ISLANDS,
    districts: ASTRAL_DISTRICTS,
    theme: 'astral',
    overviewTarget: { x: 0, y: 0.5, z: 5.8 },
    overviewDistScale: 2.36
  }
};
