'use strict';
// OpenStreetMap geography © OpenStreetMap contributors, ODbL 1.0 (Overpass API, 2026-12-26).
// Scenario population, demand and finance are gameplay estimates.
(function (CM) {
  const geo = CM.GEOS.nanchang;
  const rawGeoPlaces = geo.places || [];
  // 旧版本曾把城市级点位「南昌市」当作可命名区域，旧存档在市中心留下了错误的默认站名「南昌」。
  // 只在旧「南昌市」点位附近修复，真正没有方位的南昌火车站附近仍可取到「南昌」。
  const legacyCityPlace = rawGeoPlaces.find(p => p[0] === '南昌市');
  const stationNameRepairs = new Map();
  if (legacyCityPlace) for (const old of ['南昌', '南昌市']) {
    stationNameRepairs.set(old, [[old, legacyCityPlace[1], legacyCityPlace[2], legacyCityPlace[3], null]]);
  }
  // OSM 旧数据把「滕王阁」标在西北约 850 m 的错误位置；移除旧地名，改由下方 sites 在真实位置重新登记，
  // 这样错误位置的默认站名不再叫“滕王阁”，正确位置能正常取到“滕王阁”。
  const geoPlaces = rawGeoPlaces.filter(p => p[0] !== '滕王阁' && p[0] !== '南昌市');
  const zone = (CM.CFG && CM.CFG.ZONE) || 4;
  const W = CM.Wasm ? CM.Wasm.alignZone(geo.w, zone) : Math.ceil(geo.w / zone) * zone;
  const H = CM.Wasm ? CM.Wasm.alignZone(geo.h, zone) : Math.ceil(geo.h / zone) * zone;
  geo.w = W; geo.h = H;
  const year = 2010;
  const { lon0, lat0, kx, ky } = geo.proj;
  const point = (lon, lat) => [(lon - lon0) * kx, (lat0 - lat) * ky];
  const box = ([w, s, e, n]) => [[w, n], [e, n], [e, s], [w, s]].map(([lon, lat]) => point(lon, lat));
  // 扩图新增片区只认领新增范围：从矩形里挖掉旧图占据的格（旧图左上角平移至 (68, 8)，尺寸 148×152），
  // 新增范围才划给小蓝、军山湖与进贤；梅岭与湾里覆盖整座梅岭（含旧图与新扩范围）。
  const OLD_X0 = 68, OLD_Y0 = 8, OLD_X1 = 68 + 148, OLD_Y1 = 8 + 152;
  const newAreaBox = bounds => {
    const pts = box(bounds);
    const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0]));
    const y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
    const rect = (a, b, c, d) => (c - a > 0.01 && d - b > 0.01) ? [[a, b], [c, b], [c, d], [a, d]] : null;
    const cx0 = Math.max(x0, OLD_X0), cx1 = Math.min(x1, OLD_X1);
    const cy0 = Math.max(y0, OLD_Y0), cy1 = Math.min(y1, OLD_Y1);
    if (cx0 >= cx1 || cy0 >= cy1) return [pts];   // 与旧图不相交，整块都是新增范围
    return [
      rect(x0, y0, x1, cy0),        // 旧图上方
      rect(x0, cy1, x1, y1),        // 旧图下方
      rect(x0, cy0, cx0, cy1),      // 旧图左侧
      rect(cx1, cy0, x1, cy1),      // 旧图右侧
    ].filter(Boolean);
  };
  // Key sites follow the real stations / well-known places in the OSM snapshot.
  const sites = [
    ['八一广场',115.89852,28.67822,75,110,'cbd',2010,0.062],
    ['八一馆',115.88672,28.67903,65,75],
    ['滕王阁',115.875643,28.684037,12,20,'scenic',2010,0.034],
    ['万寿宫',115.88098,28.67845,60,85,'shop',2010,0.042],
    ['秋水广场',115.85477,28.68452,50,90,'cbd',2010,0.046],
    ['地铁大厦',115.84793,28.68746,40,70],
    ['双港',115.85610,28.74699,48,30],
    ['长江路',115.87471,28.72065,45,30],
    ['珠江路',115.87166,28.71196,40,25],
    ['孔目湖',115.85300,28.73600,32,22],
    ['南昌火车站',115.91657,28.66663,45,90,'rail',2010,[[2010,2.8],[2020,4.2],[2035,5.2]]],
    ['南昌西站',115.78820,28.62665,20,60,'rail',[2013,9],[[2013,1.2],[2020,4.0],[2035,5.5]]],
    ['南昌东站',116.01365,28.61719,15,35,'rail',[2023,12],[[2023,1.0],[2035,3.8]]],
    ['昌北机场',115.91332,28.85865,4,30,'air',2010,[[2010,1.6],[2020,3.5],[2040,6.0]]],
    ['绳金塔',115.89724,28.66148,30,28,'scenic',2010,0.022],
    ['丁公路北',115.90815,28.67645,50,40],
    ['师大南路',115.91910,28.67750,55,45,'uni',2010,0.028],
    ['彭家桥',115.92790,28.67750,58,38],
    ['谢家村',115.93580,28.67750,60,45],
    ['青山湖大道',115.94414,28.67764,52,42],
    ['火炬广场',115.94468,28.69155,45,55],
    ['艾溪湖东',115.98850,28.67800,35,55],
    ['瑶湖西',116.03331,28.67539,30,45,'uni',2010,0.026],
    ['奥体中心',116.01956,28.67766,18,35,'venue',2011,0.028],
    ['国体中心',115.81160,28.62560,22,34,'venue',2011,0.026],
    ['市民中心',115.79120,28.59670,22,40],
    ['国博',115.79040,28.61160,12,30,'venue',2016,0.024],
    ['九龙湖南',115.78840,28.58320,18,26],
    ['生米',115.78590,28.57520,12,16],
    ['莲塘',115.94000,28.55000,80,40],
    ['卫东',115.84390,28.69416,45,35],
    ['红谷中大道',115.86210,28.69506,48,52],
    // 扩图范围里的梅岭、军山湖与进贤只登记地名与人口中心，不新增地标建筑，
    // 避免在没有核实建筑轮廓与保护类型的位置生成压路或类型错误的建筑。
    // 南昌南站由横岗站更名改建，2023 年 12 月 27 日与昌景黄高铁、南昌东站同步启用（京九线并站，铁轨在站旁约 160 m），
    // 位置取 OSM 的南昌南站点位（156.04, 175.05），与其他火车站一样登记为铁路车站地标，按开通年份出现。
    ['南昌南站',115.94540,28.50460,4,18,'rail',[2023,12],[[2023,0.8],[2035,3.0]]],
    ['梅岭',115.75975,28.78653,6,4],
    ['军山湖',116.30900,28.63120,5,3],
    ['进贤',116.23750,28.37910,85,55],
    ['庐山',116.04000,29.45100,60,30],
    ['柴桑',115.90500,29.61300,70,34],
    ['浔阳',115.99700,29.70800,95,62],
    ['濂溪',115.98800,29.66900,75,42],
    ['湖口',116.24700,29.73300,55,30],
    ['瑞昌',115.67600,29.67700,65,34],
    ['都昌',116.19900,29.27600,65,21],
    ['彭泽',116.44000,29.68500,25,9],
    ['小池',115.99200,29.75300,45,18],
    ['汇口',116.24500,29.81800,12,5],
  ].map(([name, lon, lat, pop, jobs, kind, open, demand]) => {
    const [x, y] = point(lon, lat);
    return { name, x, y, pop, jobs, kind, open, demand };
  });
  const byName = new Map(sites.map(site => [site.name, site]));
  const anchor = name => {
    const { x, y } = byName.get(name);
    return { name, x, y, r: 3.2 };
  };
  // 片区可给单个矩形，也可给多个矩形（合并后的城区沿用原来的边界，不额外圈入外围镇区）。
  // 也可直接给格坐标多边形（polys），用于沿江岸线精确划定扬子洲与蒋巷。
  const regionPolys = (bounds, scope) => {
    if (bounds && bounds.polys) return bounds.polys;
    if (Array.isArray(bounds) && bounds.length && Array.isArray(bounds[0]) && Array.isArray(bounds[0][0])) return bounds;   // 直接给多边形环列表
    const list = Array.isArray(bounds[0]) ? bounds : [bounds];
    if (scope === 'new') return list.reduce((out, b) => out.concat(newAreaBox(b)), []);
    return list.map(box);
  };
  // 扬子洲镇（赣江北支与中支之间的江心洲，含三联、莘洲等 15 村）与蒋巷镇（赣江中支东岸，
  // 含蒋巷、白岸、三洞、滁北等村）单独建区；两镇沿赣江河道分界，不并入外围镇区或青山湖。
  const YANGZIZHOU_POLYS = {
    polys: [
      [[138.5,80.5],[134.5,78],[133.5,74],[135,69],[137.5,65.5],[140,62],[144,59.5],[148.5,57],[154,52.5],[159,50.5],[164,50.5],[166,53],[163,57],[159,61],[157,65],[155,69],[153,72.5],[151,76],[147,79],[142,81]],
      [[158,64.5],[160.5,59],[164,57.5],[166,54.5],[170,53.5],[178,53.5],[186,53.5],[192,53.5],[197,51.5],[200,48.5],[203,45.5],[205.5,44.2],[209,45.5],[212,49],[214,55],[211,60],[205,62.5],[199,64.5],[195,67],[193,69.5],[189,73],[182,75.5],[175,75.5],[166,72.5],[159,68.5]],
    ],
  };
  // 片区 pop 是判断提前开放时的全城市人口门槛（非片区自身人口），与其它城市保持同一口径。
  const regions = [
    // 扬子洲与蒋巷：不放固定开放年份、不按人口提前；与已开放城区连通后自动解锁。
    ['yangzizhou','扬子洲与蒋巷','res',4100,2010,YANGZIZHOU_POLYS,undefined,true],
    ['honggutan','红谷滩中心与秋水广场','cbd',4100,2010,[115.835,28.665,115.885,28.725]],
    ['changbei','昌北与双港','ind',4100,2010,[115.820,28.700,115.900,28.810]],
    // 城区合并：东湖与西湖合并；青山湖、谢家村并入高新、艾溪湖与瑶湖。
    // 彭家桥、青山路并入青山湖；昌东（昌东管理处一带）也并入青山湖。
    ['oldcity','东湖与西湖','cbd',4100,2010,[
      [115.880,28.655,115.930,28.700],
      [115.885,28.630,115.930,28.665],
    ]],
    ['gaoxin','青山湖、谢家村、高新、艾溪湖与瑶湖','mix',4150,2011,[
      [115.900,28.700,115.925,28.719],
      [115.922,28.700,115.975,28.742],
      [115.925,28.655,115.975,28.720],
      [115.970,28.655,116.060,28.740],
      [115.930,28.630,115.975,28.655],
    ]],
    ['hongjiaozhou','红角洲与南昌西站','mix',4400,2014,[115.775,28.615,115.845,28.700]],
    ['jiulonghu','九龙湖与生米','newtown',4200,2012,[115.750,28.560,115.805,28.615]],
    // 朝阳洲、朝农、东新、八月湖并入南昌县；南昌县 2020 年开放。
    ['nanchangxian','莲塘与南昌县','res',5000,2020,[
      [115.820,28.570,115.886,28.665],
      [115.900,28.520,115.990,28.600],
    ]],
    ['donghu_east','罗家与南昌东站','mix',4800,2018,[115.975,28.600,116.060,28.655]],
    ['airport','昌北机场与经开区北','ind',4900,2019,[115.880,28.810,115.970,28.880]],
    // 梅岭与湾里覆盖整座梅岭：旧图里的梅岭部分和扩图新增的西侧部分一并划入。
    ['meiling','梅岭与湾里','res',4100,2010,[115.5459,28.600,115.820,28.897]],
    // 扩图新增片区排在旧片区之后：小蓝、军山湖与进贤只认领新增范围的格。
    ['xiaolan','小蓝与南昌南站','ind',4100,2010,[115.840,28.3317,116.060,28.600],'new'],
    // 原「军山湖与进贤」拆成北侧军山湖、南侧进贤两块。
    ['junshanhu','军山湖','res',4100,2010,[116.060,28.460,116.488,28.640],'new'],
    ['jinxian','进贤','res',4100,2010,[116.060,28.3317,116.488,28.460],'new'],
    // 青云谱单独成区：放在已有片区之后，只认领城区夹缝里剩余的地块。
    ['qingyunpu','青云谱','mix',4100,2010,[115.883,28.600,115.978,28.634]],
  ].map(([id, name, plan, pop, open, bounds, scope, linkOpen]) => ({
    id, name, plan, pop: pop * 1000, open, poly: regionPolys(bounds, scope), ...(linkOpen ? { linkOpen: true } : {}),
  }));
  const hubs = sites.filter(s => s.kind);
  // 地标建筑用真实名称与真实位置（OSM 建筑/街区/校园中心）；地铁站名不得直接当作建筑地标。
  // 八一广场、滕王阁、绳金塔、南昌国际体育中心和昌北机场属于受保护建筑，只能在其下方建地下站；其余广场、商业街区、体育场馆和博览中心为开放公共场所。
  const realBld = {
    '师大南路': { n: '江西师范大学科学技术学院', at: point(115.91829, 28.68040) },
    '瑶湖西': { n: '江西师范大学（瑶湖校区）', at: point(116.02611, 28.68219) },
    '八一广场': { n: '八一广场', at: point(115.897945, 28.678663), underground: true },
    '滕王阁': { n: '滕王阁', at: point(115.875643, 28.684037), shore: true, underground: true },
    '万寿宫': { n: '万寿宫历史文化街区', at: point(115.881968, 28.677362), public: true },
    '秋水广场': { n: '秋水广场', at: point(115.854724, 28.684554), public: true },
    '绳金塔': { n: '绳金塔', at: point(115.894950, 28.664269), underground: true },
    '奥体中心': { n: '江西省奥林匹克体育中心', at: point(116.025030, 28.673625), public: true },
    '国体中心': { n: '南昌国际体育中心', at: point(115.816048, 28.625849), underground: true },
    '国博': { n: '南昌绿地国际博览中心', at: point(115.789812, 28.607631), public: true },
  };
  const terminal = open => Array.isArray(open) ? open[0] + (open[1] - 1) / 12 : open;
  const events = [
    [2010,1,'赣江两岸等待第一条地铁','南昌完成轨道交通建设规划报批准备，老城与红谷滩之间仍靠跨江大桥和公交联系。','https://news.sina.cn/2015-12-26/detail-ifxmxxsr3757306.d.html'],
    [2011,1,'1号线一期开工','1 号线一期双港、蛟桥、长江路等站陆续围挡动工，南昌轨道交通进入施工阶段。','http://news.sohu.com/20110114/n278860818.shtml'],
    [2015,12,'南昌进入地铁时代','1 号线一期开通试运营，串联双港、红谷滩、八一广场与瑶湖西。','https://news.sina.cn/2015-12-26/detail-ifxmxxsr3757306.d.html'],
    [2017,8,'2号线首通段通车','2 号线首通段开通，南昌地铁由单线进入换乘时代。','http://m.toutiao.com/group/7587993567788941867/'],
    [2019,6,'2号线全线通车','2 号线全线投运，南昌西站与城市中心实现地铁连接。','http://m.toutiao.com/group/7587993567788941867/'],
    [2020,12,'3号线开通','3 号线开通初期运营，城市南北向再添一条骨干。','http://m.toutiao.com/group/7587993567788941867/'],
    [2021,12,'4号线开通','4 号线投入运营，南昌地铁进入网络化运营阶段。','http://m.toutiao.com/group/7587993567788941867/'],
    [2025,6,'1、2号线延长线开通','1 号线北延、东延及 2 号线东延于 6 月 28 日开通，地铁接入昌北机场与南昌东站。','https://www.nc.gov.cn/ncszf/xxgkzcwj/202506/a88db0c495304004a039bf0999454fc0.shtml'],
  ].map(([y, m, title, desc, src]) => ({ y, m, title, desc, src, tag: '史实' }));
  events.unshift({ y: year, m: 1, tag: '模拟', title: '南昌开局', desc: '从赣江东岸的老城与八一广场出发，把第一条地铁跨过赣江接向红谷滩，再逐步连到西站、瑶湖与南昌东站。' });
  const histTasks = [
    [2010,2019,'赣江两岸第一条地铁',['双港','珠江路','秋水广场','万寿宫','八一馆','八一广场']],
    [2011,2022,'老城东西主轴',['八一广场','丁公路北','师大南路','彭家桥','谢家村','青山湖大道','奥体中心']],
    [2012,2024,'红谷滩与南昌西站',['秋水广场','地铁大厦','卫东','南昌西站']],
    [2014,2026,'跨江双核与红谷滩',['八一广场','滕王阁','万寿宫','红谷中大道','卫东']],
    [2016,2030,'洪都大道与南昌东站',['南昌火车站','谢家村','青山湖大道','南昌东站']],
    [2018,2032,'经开与红谷滩通勤',['双港','长江路','珠江路','秋水广场']],
  ].map(([open, end, title, names], i) => ({
    id: 'nanchang-' + (i + 1), appear: [open, 1], deadline: [end, 12], type: 'connect', title,
    desc: '用运营中的地铁连接' + names.join('、') + '。', anchors: names.map(anchor), reward: 46000 + i * 8000,
  }));
  const data = {
    city: '南昌', festivals: ['spring', 'lantern', 'midautumn', 'guoqing'], riverName: '赣江', hsrYear: 2013,
    stationNameRepair: { revision: 1, labels: stationNameRepairs },
    // 铁路按开通年份出现：2010 年不能出现南昌东站、南昌西站和后来的高速线
    railYears: {
      '昌九城际线': 2010.7, '昌福线': 2013.7, '南昌枢纽西环线': 2013.7, '沪昆高速线': 2014.7,
      '京港高速线': 2019.98, '杭昌高速线': 2023.98, '南昌东动车所走行线': 2023.98, '南唐联络线': 2023.98,
    },
    railStationYears: [
      [...point(115.78820, 28.62665), 2.6, 2013.7],
      [...point(116.01365, 28.61719), 2.8, 2023.98],
    ],
    lineColorsReal: ['#e60039', '#ffda01', '#0079c3', '#00a560'],
    lineColorsNice: ['#e60039', '#ffda01', '#0079c3', '#00a560'].concat(CM.DATA.lineColorsNice), plans: CM.DATA.plans,
    places: geoPlaces.filter(p => p[3] !== 4).concat(sites.map(({ name, x, y }) => [name, x, y, 2])),
    stationPlaces: geoPlaces.concat(sites.filter(s => !s.kind || s.kind !== 'rail').map(({ name, x, y }) => [name, x, y, 2])),
    rural: { pop: 120, jobs: 55 },
    regions, defaultRegion: { id: 'outer', name: '外围镇区', plan: 'res', open: 2021, pop: 5150000, noMerge: true },
    centers: sites.map(({ name, x, y, pop, jobs }) => ({ name, x, y, pop: pop * 1000, jobs: jobs * 1000, r: 5 })),
    landmarks: hubs.map(({ name, x, y, kind, open }, i) => {
      const b = realBld[name];
      const lmKind = kind === 'air' ? 'airport' : kind === 'uni' ? 'campus' : kind;
      const publicPlace = b ? !!b.public : kind === 'cbd' || kind === 'shop' || kind === 'venue';
      const undergroundPlace = (b && !!b.underground) || kind === 'air';
      return {
        id: 'nanchang-hub-' + i, name: b ? b.n : name, x: b ? b.at[0] : x, y: b ? b.at[1] : y, year: terminal(open),
        kind: lmKind, ...(publicPlace ? { buildable: true } : undergroundPlace ? { buildable: 'underground' } : {}), ...(b && b.shore ? { shore: true } : {}), w: kind === 'air' ? 300 : 175, d: 100, h: 18,
      };
    }),
    facilities: hubs.map(({ name, kind, open, demand }, i) => ({
      id: 'nanchang-hub-' + i, lm: 'nanchang-hub-' + i, n: realBld[name] ? realBld[name].n : name, t: kind, y0: Array.isArray(open) ? open : [open, 1],
      ...(kind === 'rail' || kind === 'air' ? { pax: demand } : { w: demand }),
    })),
    // 扩图接缝：旧城区左上角平移到 (68, 8)，尺寸 148×152。窄河道按旧原点采样、碎片合并先按旧边界处理，
    // 保证旧城区的水陆判定与片区归属与第 1 版完全一致。
    seam: [68, 8, 148, 152], keepGrid: true,
    runways: [], roadYears: {}, bridgeYears: {}, simRoads: [], events, histTasks,
    // OSM 把洪腾高架路的桥面段标成了「洪腾路」，游戏内恢复为真实路名。
    roadNameAliases: { '洪腾路': '洪腾高架路' },
    dataNote: [
      ['真实地理', 'hist', '赣江与抚河、支流与湖泊、道路与快速路、铁路、公园与林地、地铁站点及地名来自 OpenStreetMap（© OpenStreetMap 贡献者，ODbL 1.0）：原城区通过 Overpass API 于 2026-12-26 获取，扩充范围通过 OpenFreeMap（© OpenMapTiles）于 2026-12-27 获取，按 250 m 网格投影，覆盖南昌老城、红谷滩、昌北机场、南昌西站、南昌东站、瑶湖、九龙湖，以及向南的小蓝与南昌南站、向西的梅岭与湾里、向东的军山湖与进贤（含进贤站、进贤南站、进贤北站）。'],
      ['史实参考', 'hist', '南昌轨道交通 1 号线 2011 年开工、2015 年开通；2 号线 2017 年首通、2019 年全线；3 号线 2020 年、4 号线 2021 年开通；1、2 号线延长线 2025 年 6 月开通。另参考八一南昌起义、滕王阁、绳金塔、南昌站、南昌西站、南昌东站与昌北机场。年表附有来源链接。'],
      ['估算', 'est', '2010 年人口与就业分布、人口增长曲线、出行率、造价、票价、拨款、运营费用与图内 GDP 为游戏估算。'],
      ['模拟', 'sim', '2010 年之后的城市发展、居民出行选择、道路拥堵、客流与财政结果均为模拟。真实的 1～4 号线不会自动出现；模拟结果不得作为真实南昌交通规划预测。'],
    ],
    traits: [{ use: 'finance', flavor: 'cn' }],
    stages: [[2015, '跨江首线'], [2020, '东西双轴'], [2025, '机场与东站']],
    eras: [
      { id: 'nanchang-e1', from: 2010, name: '一江两岸起步', tag: '史实',
        summary: '史实：2010 年南昌尚无地铁。赣江把八一广场、老城与红谷滩、秋水广场隔开，青山湖、高新、瑶湖与昌北机场各自形成组团。',
        grow: { pop: { oldcity: 1.05, honggutan: 1.35, changbei: 1.15, gaoxin: 1.15 }, jobs: { oldcity: 1.2, honggutan: 1.35, gaoxin: 1.2 } },
        demand: { hw: 1, sh: 1 },
        corridors: [{ a: 'honggutan', b: 'oldcity', f: 1.2 }, { a: 'gaoxin', b: 'oldcity', f: 1.12 }],
        goals: [{ id: 'nanchang-era-g1', type: 'connect', months: 60, reward: 45000, title: '跨过赣江的十字骨架', desc: '从双港经红谷滩、八一广场到瑶湖西，先建一条跨江骨干。',
          anchors: [anchor('双港'), anchor('八一广场'), anchor('奥体中心')] }] },
      { id: 'nanchang-e2', from: 2015, name: '跨江首线', tag: '史实',
        summary: '史实：2015 年 1 号线开通，双港—八一广场—瑶湖西的跨江骨干成形；红谷滩中心与秋水广场加速集聚，昌北、高新继续外扩。',
        grow: { pop: { honggutan: 1.5, changbei: 1.35, gaoxin: 1.3, jiulonghu: 1.2, oldcity: 0.95 }, jobs: { honggutan: 1.55, gaoxin: 1.45, oldcity: 1 } },
        demand: { hw: 1.03, sc: 1.03, sh: 1.03 },
        corridors: [{ a: 'honggutan', b: 'oldcity', f: 1.25 }, { a: 'changbei', b: 'honggutan', f: 1.15 }],
        goals: [{ id: 'nanchang-era-g2', type: 'connect', months: 48, reward: 50000, title: '红谷滩与南昌西站', desc: '红谷滩中心向西南延伸到南昌西站，承接高铁客流。',
          anchors: [anchor('秋水广场'), anchor('卫东'), anchor('南昌西站')] }] },
      { id: 'nanchang-e3', from: 2020, name: '东西双轴', tag: '史实',
        summary: '史实：2、3、4 号线陆续开通，南昌地铁由单线走向网络化；南昌西站、九龙湖、莲塘与南昌东站方向加快开发。',
        grow: { pop: { honggutan: 1.35, jiulonghu: 1.55, hongjiaozhou: 1.4, nanchangxian: 1.35, donghu_east: 1.45, oldcity: 0.9 }, jobs: { honggutan: 1.4, hongjiaozhou: 1.5, jiulonghu: 1.3, gaoxin: 1.3 } },
        demand: { hw: 1.05, sc: 1.05, sh: 1.05, hub: 1.06 },
        corridors: [{ a: 'honggutan', b: 'oldcity', f: 1.2 }, { a: 'hongjiaozhou', b: 'oldcity', f: 1.2 }, { a: 'jiulonghu', b: 'honggutan', f: 1.15 }],
        goals: [{ id: 'nanchang-era-g3', type: 'connect', months: 60, reward: 56000, title: '三座火车站连成网', desc: '把南昌西站、老城中心与南昌东站串起来，形成东西向枢纽走廊。',
          anchors: [anchor('南昌西站'), anchor('八一广场'), anchor('南昌东站')] }] },
      { id: 'nanchang-e4', from: 2025, name: '机场与东站', tag: '规划',
        summary: '规划展望：1、2 号线延长线接入昌北机场与南昌东站，瑶湖、九龙湖、南昌东站与昌北机场形成多中心网络，城市沿赣江继续向南北两翼展开。',
        grow: { pop: { airport: 1.4, donghu_east: 1.65, jiulonghu: 1.5, gaoxin: 1.35, honggutan: 1.25, oldcity: 0.85 }, jobs: { airport: 1.5, donghu_east: 1.45, gaoxin: 1.45, honggutan: 1.3 } },
        demand: { hw: 1.05, sc: 1.08, sh: 1.08, hub: 1.1 },
        corridors: [{ a: 'airport', b: 'honggutan', f: 1.2 }, { a: 'donghu_east', b: 'oldcity', f: 1.2 }, { a: 'gaoxin', b: 'oldcity', f: 1.15 }],
        goals: [{ id: 'nanchang-era-g4', type: 'connect', months: 60, reward: 65000, title: '机场与东站空铁联运', desc: '昌北机场与南昌东站相继接入地铁，把机场、老城与东站连成一条快线。',
          anchors: [anchor('昌北机场'), anchor('八一广场'), anchor('南昌东站')] }] },
      { id: 'nanchang-e5', from: 2035, name: '模拟远景', tag: '模拟',
        summary: '模拟：2035 年后按模型推演，南昌形成跨赣江多中心网络，昌北机场、南昌东站、九龙湖与瑶湖高新联动发展。',
        grow: { pop: { airport: 1.35, donghu_east: 1.45, jiulonghu: 1.4, gaoxin: 1.3, honggutan: 1.2, oldcity: 0.8 }, jobs: { airport: 1.4, donghu_east: 1.4, gaoxin: 1.35, honggutan: 1.25 } },
        demand: { hw: 1.08, sc: 1.1, sh: 1.1, hub: 1.12 },
        corridors: [{ a: 'airport', b: 'donghu_east', f: 1.2 }, { a: 'jiulonghu', b: 'donghu_east', f: 1.15 }] },
    ],
    briefing: { lead: '2010 年的南昌还没有地铁。赣江把老城与红谷滩隔开，八一广场、秋水广场、南昌火车站和昌北机场各有自己的客流。先修一条跨江骨干，再把高新、瑶湖、南昌西站与东站连成网。', modes: [['metro', '地铁', '从零规划南昌轨道交通。']] },
  };
  (CM.MAP_LIST = CM.MAP_LIST || []).push({
    id: 'nanchang', name: '南昌', title: '南昌 · 2010', sub: '社区地图 · 2010 年起 · 人民币',
    kind: 'real', region: '中国内地', mapVersion: 2, scenario: 'nanchang-2010', difficulty: 2,
    // 第 2 版：向西扩到梅岭与湾里，向南扩到小蓝、向塘与南昌南站，向东扩到军山湖与进贤。
    // 旧城区要素整体平移（dx/dy 为交通小区边长 4 的倍数），道路、水系、铁路、地名、受保护建筑与默认站名保持原样。
    extent: [{ from: 1, zone: 4, dx: 68, dy: 8, oldW: 148, oldH: 152, newW: 368, newH: 252,
      note: '地图向南扩到小蓝与南昌南站，向西扩到梅岭，向东扩到军山湖与进贤',
      oldRegionIds: ['honggutan','changbei','oldcity','xihu','qingshanhu','gaoxin','hongjiaozhou','jiulonghu','nanchangxian','donghu_east','airport','outer'],
      oldLandmarkIds: Array.from({ length: 14 }, (_, i) => 'nanchang-hub-' + i) }],
    modes: ['challenge', 'free'], desc: data.briefing.lead, intro: data.briefing.lead,
    tagline: '跨过赣江，连接老城、红谷滩与瑶湖',
    tags: ['赣江', '英雄城', '一江两岸'],
    facts: [['范围', W / zone + ' km × ' + H / zone + ' km'], ['起始', year + ' 年'], ['人口', '约 410 万']],
    features: [
      ['wave', '赣江与一江两岸', '跨江线路连接八一广场、秋水广场与红谷滩'],
      ['map', '跨江多中心', '老城、高新、瑶湖、九龙湖与南昌东站按阶段展开'],
      ['plane', '机场与两座高铁站', '昌北机场、南昌西站、南昌东站分别位于城市北、西南与东南'],
      ['building', '历史地标', '滕王阁、八一广场、绳金塔、万寿宫等按年份出现'],
      ['flag', '6 项历史任务', '参考南昌轨道发展需求，不要求复刻真实线路'],
    ],
    highlights: events.slice(1).map(({ y, title }) => [y, title]),
    geo, data,
    cam: { cx: point(115.8985, 28.6782)[0], cy: point(115.8985, 28.6782)[1], zoom: 14 },
    cfg: {
      W, H, START: { y: year, m: 1, d: 1, minute: 360 }, econBase: year,
      growth: { ...CM.CFG.growth, histEnd: 2030, popCurve: [[2010, 4.1e6], [2020, 5.15e6], [2040, 6.9e6]], jobsRatio: [[year, 0.50], [2030, 0.56]] },
      economy: { ...CM.CFG.economy, startFunds: 830000, grantBase: [[year, 43000], [2020, 61000], [2050, 92000]] },
    },
  });
})(window.CM);