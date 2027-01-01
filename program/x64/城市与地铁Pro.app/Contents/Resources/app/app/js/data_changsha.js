'use strict';
// OpenStreetMap geography © OpenStreetMap contributors, ODbL 1.0 (Overpass API, 2026-12-26).
// Scenario population, demand and finance are gameplay estimates.
(function (CM) {
  const geo = CM.GEOS.changsha;
  const rawGeoPlaces = geo.places || [];
  // 旧版本曾把城市级点位「长沙市」当作可命名区域，旧存档在市中心留下了错误的默认站名「长沙」。
  // 只在旧「长沙市」点位附近修复，真正没有方位的长沙火车站附近仍可取到「长沙」。
  const legacyCityPlace = rawGeoPlaces.find(p => p[0] === '长沙市');
  const stationNameRepairs = new Map();
  if (legacyCityPlace) for (const old of ['长沙', '长沙市']) {
    stationNameRepairs.set(old, [[old, legacyCityPlace[1], legacyCityPlace[2], legacyCityPlace[3], null]]);
  }
  const zone = (CM.CFG && CM.CFG.ZONE) || 4;
  const W = CM.Wasm ? CM.Wasm.alignZone(geo.w, zone) : Math.ceil(geo.w / zone) * zone;
  const H = CM.Wasm ? CM.Wasm.alignZone(geo.h, zone) : Math.ceil(geo.h / zone) * zone;
  geo.w = W; geo.h = H;
  const year = 2008;
  const { lon0, lat0, kx, ky } = geo.proj;
  const point = (lon, lat) => [(lon - lon0) * kx, (lat0 - lat) * ky];
  const box = ([w, s, e, n]) => [[w, n], [e, n], [e, s], [w, s]].map(([lon, lat]) => point(lon, lat));
  // 「长沙市」是城市级点位，不作为默认站名；「长沙」留给无名方位的长沙火车站使用。
  const geoPlaces = rawGeoPlaces.filter(p => p[0] !== '长沙市');
  // Key sites follow the real stations / well-known places in the OSM snapshot.
  const sites = [
    ['五一广场',112.97093,28.19860,110,210,'cbd',2008,0.075],
    ['长沙火车站',113.00543,28.19745,55,95,'rail',2008,[[2008,2.5],[2015,4.5],[2030,6.5]]],
    ['溁湾镇',112.94665,28.20024,75,70],
    ['望城坡',112.90876,28.21098,82,55],
    ['橘子洲',112.95684,28.19862,6,12,'scenic',2008,0.028],
    ['湖南大学',112.94135,28.18354,48,46,'uni',2008,0.032],
    ['中南大学',112.93230,28.15790,46,42,'uni',2008,0.030],
    ['侯家塘',112.97641,28.17718,86,74,'shop',2008,0.040],
    ['东塘',112.98810,28.17300,85,78,'shop',2008,0.042],
    ['长沙火车南站',113.05896,28.15009,35,78,'rail',[2009,12],[[2009,1.0],[2014,5.0],[2025,12.0]]],
    ['开福区政府',112.97980,28.26531,70,48],
    ['尚双塘',112.98675,28.06526,48,35],
    ['梅溪湖西',112.87641,28.18927,38,30],
    ['星沙',113.08013,28.24877,105,85],
    ['广生',113.12973,28.24814,40,30],
    ['光达',113.07952,28.15122,28,22],
    ['洋湖湿地',112.93340,28.11826,35,25,'scenic',2013,0.021],
    ['大王山',112.91157,28.09215,20,18,'scenic',2014,0.023],
    ['湖南工商大学',112.91690,28.22290,32,28,'uni',2008,0.026],
    ['长沙大学',113.02480,28.24400,30,24,'uni',2008,0.024],
    ['马栏山',113.03490,28.23440,38,55,'cbd',2017,0.036],
    ['烈士公园东',113.00310,28.21140,15,18,'scenic',2008,0.022],
    ['岳麓山',112.93800,28.18600,8,12,'scenic',2008,0.030],
    ['中信广场',112.98400,28.07702,42,32,'shop',2008,0.031],
    ['省政府',112.98200,28.11450,45,52],
    ['阜埠河',112.94252,28.16933,35,26],
    ['万家丽广场',113.02487,28.19480,70,58,'shop',2008,0.038],
  ].map(([name, lon, lat, pop, jobs, kind, open, demand]) => {
    const [x, y] = point(lon, lat);
    return { name, x, y, pop, jobs, kind, open, demand };
  });
  const byName = new Map(sites.map(site => [site.name, site]));
  const anchor = name => {
    const { x, y } = byName.get(name);
    return { name, x, y, r: 3.2 };
  };
  // 片区 pop 是判断提前开放时的全城市人口门槛（非片区自身人口），与其它城市保持同一口径。
  const regions = [
    ['wuyi','五一广场与芙蓉','cbd',5800,2008,[112.955,28.180,113.005,28.215]],
    ['kaifu','开福与浏阳河','mix',5800,2008,[112.955,28.215,113.030,28.265]],
    ['yuhua','雨花与东塘','mix',5800,2008,[113.005,28.145,113.070,28.215]],
    ['tianxin','天心与侯家塘','mix',5800,2008,[112.950,28.130,113.005,28.180]],
    ['yuelu','岳麓山与大学城','mix',5800,2008,[112.900,28.145,112.955,28.225]],
    ['wangchengpo','望城坡与汽车西站','mix',5800,2008,[112.860,28.170,112.910,28.235]],
    ['south','长沙南站与雨花南','newtown',5800,2008,[112.950,28.040,113.035,28.130]],
    ['xingsha','星沙与松雅湖','ind',5800,2008,[113.035,28.190,113.160,28.300]],
    ['xiangjiang_south','湘江新城与光达','newtown',5800,2008,[113.035,28.130,113.110,28.190]],
    ['meixihu','梅溪湖与麓谷','newtown',6200,2012,[112.800,28.140,112.900,28.245]],
    ['dawangshan','洋湖与大王山','res',6500,2014,[112.840,28.040,112.950,28.130]],
  ].map(([id, name, plan, pop, open, bounds]) => ({
    id, name, plan, pop: pop * 1000, open, poly: box(bounds),
  }));
  const hubs = sites.filter(s => s.kind);
  // 地标建筑用真实名称与真实位置（OSM 公园、校园、火车站中心）；地铁站名不得直接当作建筑地标。
  // 橘子洲、岳麓山、烈士公园、洋湖湿地公园、大王山属于受保护建筑，只允许在其下方建地下站；五一广场等广场、商业街区和场馆是开放公共场所，允许设站。
  const realBld = {
    '五一广场': { n: '五一广场', at: point(112.971748, 28.199949), public: true },
    '长沙火车站': { n: '长沙火车站', at: point(113.007626, 28.197444) },
    '橘子洲': { n: '橘子洲', at: point(112.957333, 28.189870), underground: true },
    '湖南大学': { n: '湖南大学（主校区）', at: point(112.939253, 28.179570) },
    '中南大学': { n: '中南大学', at: point(112.932500, 28.160000) },
    '湖南工商大学': { n: '湖南工商大学', at: point(112.913340, 28.222446) },
    '长沙大学': { n: '长沙学院', at: point(113.022924, 28.249920) },
    '烈士公园东': { n: '烈士公园', at: point(112.993749, 28.214268), shore: true, underground: true },
    '岳麓山': { n: '岳麓山', at: point(112.931487, 28.186932), underground: true },
    '洋湖湿地': { n: '洋湖湿地公园', at: point(112.924498, 28.129664), underground: true },
    '大王山': { n: '大王山', at: point(112.907649, 28.073370), underground: true },
  };
  const terminal = open => Array.isArray(open) ? open[0] + (open[1] - 1) / 12 : open;
  const events = [
    [2008,1,'湘江两岸等待过江地铁','长沙首轮城市轨道交通建设规划进入审查阶段，湘江两岸的通勤仍主要依靠公交与过江桥隧。','https://hn.rednet.cn/m/c/2014/05/05/4224539.htm'],
    [2009,9,'2号线一期开工','9 月 28 日，长沙轨道交通 2 号线一期工程开工，规划从望城坡跨过湘江至光达。','http://www.hunan.gov.cn/xxgk/zdxm/201212/t20121229_4864171.html'],
    [2014,4,'长沙进入地铁时代','2 号线一期开通试运营，长沙火车站与长沙火车南站由地铁连成一线。','https://k.sina.cn/article_2810373291_a782e4ab0200187nz.html'],
    [2015,12,'2号线西延至梅溪湖','2 号线西延一期开通，望城坡向西接入梅溪湖。','https://static.cninfo.com.cn/finalpage/2024-06-24/1220442150.PDF'],
    [2016,5,'长沙磁浮快线开通','长沙磁浮快线投入运营，连接长沙火车南站与黄花机场方向，采用中低速磁浮列车。','https://gxt.hunan.gov.cn/gxt/xxgk_71033/gzdt/qyzx/202107/t20210702_19838226.html'],
    [2016,6,'1号线一期开通','1 号线一期开通，与 2 号线在五一广场换乘，长沙地铁形成十字骨架。','https://static.cninfo.com.cn/finalpage/2024-06-24/1220442150.PDF'],
    [2019,5,'4号线一期开通','4 号线一期开通，西北至东南方向的第二组跨江客流通道成形。','https://static.cninfo.com.cn/finalpage/2024-06-24/1220442150.PDF'],
    [2020,6,'3号线、5号线同日开通','3 号线一期与 5 号线一期同日开通，长沙地铁由十字骨架走向网络化运营。','https://m.voc.com.cn/news/detail/14808103'],
    [2022,6,'6号线开通','6 号线开通，成为长沙首条采用 6 节编组 A 型车的线路，连接城区东西两翼。','http://hn.people.com.cn/n2/2022/0628/c336521-40015137.html'],
  ].map(([y, m, title, desc, src]) => ({ y, m, title, desc, src, tag: '史实' }));
  events.unshift({ y: year, m: 1, tag: '模拟', title: '长沙开局', desc: '从湘江东岸的老城起步，把第一条骨干跨过湘江，再逐步织向河西、星沙与高铁新城。' });
  const histTasks = [
    [2008,2016,'跨过湘江的2号线',['望城坡','溁湾镇','五一广场','长沙火车站','长沙火车南站','光达']],
    [2010,2020,'南北中轴与开福',['开福区政府','五一广场','侯家塘','省政府']],
    [2012,2023,'麓山大学城串联',['溁湾镇','湖南大学','阜埠河','中南大学']],
    [2013,2025,'高铁新城与星沙',['长沙火车南站','光达','万家丽广场','星沙','广生']],
    [2014,2027,'河西新城接驳',['望城坡','湖南工商大学','开福区政府']],
    [2016,2030,'南城与长株潭方向',['长沙火车南站','省政府','中信广场','尚双塘']],
  ].map(([open, end, title, names], i) => ({
    id: 'changsha-' + (i + 1), appear: [open, 1], deadline: [end, 12], type: 'connect', title,
    desc: '用运营中的地铁连接' + names.join('、') + '。', anchors: names.map(anchor), reward: 52000 + i * 8500,
  }));
  const data = {
    city: '长沙', festivals: ['spring', 'lantern', 'midautumn', 'guoqing'], riverName: '湘江', hsrYear: 2009,
    stationNameRepair: { revision: 1, labels: stationNameRepairs },
    // 铁路按开通年份出现：长沙南站 2009 年底启用，沪昆、城际、渝厦等线路在各自开通年份之后才出现
    railYears: {
      '京广高速线': 2009.98, '沪昆高速线': 2014.96, '长株城际线': 2016.98, '长沙西城际线': 2017.95,
      '渝厦高速线': 2022.68, '长沙磁浮快线': 2016.34, '长沙南动车走行线': 2009.98,
      '长沙南西北联络线': 2009.98, '长沙南东南联络线': 2009.98, '长沙南南西联络线': 2009.98,
    },
    railStationYears: [[...point(113.05896, 28.15009), 2.8, 2009.98]],
    lineColorsReal: ['#e60012', '#00afec', '#abcd03', '#920783', '#ffe200', '#005bac'],
    lineColorsNice: ['#e60012', '#00afec', '#abcd03', '#920783', '#ffe200', '#005bac'].concat(CM.DATA.lineColorsNice), plans: CM.DATA.plans,
    places: geoPlaces.filter(p => p[3] !== 4).concat(sites.map(({ name, x, y }) => [name, x, y, 2])),
    stationPlaces: geoPlaces.concat(sites.filter(s => !s.kind || s.kind !== 'rail').map(({ name, x, y }) => [name, x, y, 2])),
    rural: { pop: 120, jobs: 55 },
    regions, defaultRegion: { id: 'outer', name: '外围镇区', plan: 'res', open: 2020, pop: 7500000 },
    centers: sites.map(({ name, x, y, pop, jobs }) => ({ name, x, y, pop: pop * 1000, jobs: jobs * 1000, r: 5 })),
    landmarks: hubs.map(({ name, x, y, kind, open }, i) => {
      const b = realBld[name];
      const lmKind = kind === 'air' ? 'airport' : kind === 'uni' ? 'campus' : kind;
      const publicPlace = b ? !!b.public : kind === 'cbd' || kind === 'shop' || kind === 'venue';
      const undergroundPlace = (b && !!b.underground) || kind === 'air';
      return {
        id: 'changsha-hub-' + i, name: b ? b.n : name, x: b ? b.at[0] : x, y: b ? b.at[1] : y, year: terminal(open),
        kind: lmKind, ...(publicPlace ? { buildable: true } : undergroundPlace ? { buildable: 'underground' } : {}), ...(b && b.shore ? { shore: true } : {}), w: kind === 'air' ? 300 : 175, d: 100, h: 18,
      };
    }),
    facilities: [
      ...hubs.map(({ name, kind, open, demand }, i) => ({
        id: 'changsha-hub-' + i, lm: 'changsha-hub-' + i, n: realBld[name] ? realBld[name].n : name, t: kind, y0: Array.isArray(open) ? open : [open, 1],
        ...(kind === 'rail' || kind === 'air' ? { pax: demand } : { w: demand }),
      })),
      { id: 'changsha_airport', n: '长沙黄花国际机场（东向接驳）', t: 'air', ext: ['E', 22], at: point(113.17, 28.19), y0: [2008, 1],
        pax: [[2008, 1.6], [2015, 3.2], [2019, 4.0], [2025, 4.8], [2040, 6.5]],
        note: '长沙黄花国际机场位于地图东缘以东约 22 km；此处为机场高速与磁浮/轨道机场方向出图的接驳点，客流为估算。' },
    ],
    runways: [], roadYears: {}, bridgeYears: {}, simRoads: [], events, histTasks,
    dataNote: [
      ['真实地理', 'hist', '湘江与浏阳河、支流与湖泊、道路与快速路、铁路、公园与林地、地铁站点及地名来自 OpenStreetMap（© OpenStreetMap 贡献者，ODbL 1.0；通过 Overpass API 于 2026-12-26 获取），按 250 m 网格投影，覆盖长沙主城区、岳麓山、梅溪湖、星沙、长沙火车南站与大王山一带。'],
      ['史实参考', 'hist', '长沙轨道交通建设规划、2 号线 2009 年开工、1～6 号线开通年份、长沙磁浮快线、长沙火车站与长沙火车南站、黄花机场、岳麓山与橘子洲。年表附有来源链接。'],
      ['估算', 'est', '2008 年人口与就业分布、人口增长曲线、出行率、造价、票价、拨款、运营费用与图内 GDP 为游戏估算。'],
      ['模拟', 'sim', '2008 年之后的城市发展、居民出行选择、道路拥堵、客流与财政结果均为模拟。真实的 2 号线、1 号线等不会自动出现；模拟结果不得作为真实长沙交通规划预测。'],
    ],
    traits: [{ use: 'finance', flavor: 'cn' }],
    stages: [[2014, '跨江十字'], [2019, '湘江两岸'], [2026, '多中心成网']],
    eras: [
      { id: 'changsha-e1', from: 2008, name: '湘江两岸起步', tag: '史实',
        summary: '史实：2008 年长沙尚无地铁。湘江、橘子洲与岳麓山把老城、河西大学城和火车站分开，五一广场是全市最拥挤的公交枢纽。',
        grow: { pop: { wuyi: 1.1, yuelu: 1.25, kaifu: 1.05, yuhua: 1.1, wangchengpo: 1.1 }, jobs: { wuyi: 1.2, yuelu: 1.15, yuhua: 1.05 } },
        demand: { hw: 1, sh: 1 },
        corridors: [{ a: 'yuelu', b: 'wuyi', f: 1.2 }, { a: 'wangchengpo', b: 'wuyi', f: 1.15 }],
        goals: [{ id: 'changsha-era-g1', type: 'connect', months: 60, reward: 52000, title: '五一广场过江联络', desc: '先把五一广场与溁湾镇、麓山大学城跨江连起来，缓解过江公交压力。',
          anchors: [anchor('五一广场'), anchor('溁湾镇'), anchor('湖南大学')] }] },
      { id: 'changsha-e2', from: 2014, name: '跨江十字', tag: '史实',
        summary: '史实：2014 年 2 号线一期开通，2016 年 1 号线与磁浮快线加入，五一广场形成十字换乘；长沙火车南站与星沙成为新增长极。',
        grow: { pop: { wuyi: 1.35, yuhua: 1.35, south: 1.5, xingsha: 1.35, yuelu: 1.25 }, jobs: { wuyi: 1.5, south: 1.45, xingsha: 1.3, yuhua: 1.2 } },
        demand: { hw: 1.05, sc: 1.05, sh: 1.05, hub: 1.08 },
        corridors: [{ a: 'south', b: 'wuyi', f: 1.25 }, { a: 'xingsha', b: 'wuyi', f: 1.15 }],
        goals: [{ id: 'changsha-era-g2', type: 'connect', months: 60, reward: 56000, title: '高铁新城与星沙', desc: '长沙火车南站与星沙快速成形，用轨道把高铁站、光达与星沙串起来。',
          anchors: [anchor('长沙火车南站'), anchor('光达'), anchor('万家丽广场'), anchor('星沙'), anchor('广生')] }] },
      { id: 'changsha-e3', from: 2019, name: '湘江两岸', tag: '史实',
        summary: '史实：3、4、5 号线开通，地铁由十字骨架走向网络化；梅溪湖、洋湖、大王山与马栏山等新城加速成长，磁浮快线连接长沙火车南站与机场方向。',
        grow: { pop: { yuelu: 1.25, meixihu: 1.6, dawangshan: 1.5, south: 1.3, wangchengpo: 1.25 }, jobs: { wuyi: 1.35, meixihu: 1.35, yuhua: 1.3, south: 1.4, xingsha: 1.25 } },
        demand: { hw: 1.05, sc: 1.08, sh: 1.06, hub: 1.08 },
        corridors: [{ a: 'meixihu', b: 'wuyi', f: 1.2 }, { a: 'dawangshan', b: 'south', f: 1.15 }, { a: 'xingsha', b: 'wuyi', f: 1.18 }],
        goals: [{ id: 'changsha-era-g3', type: 'connect', months: 54, reward: 60000, title: '河西新城接驳', desc: '梅溪湖与麓谷加速开发，把望城坡、湖南工商大学、梅溪湖西与大学城连成一线。',
          anchors: [anchor('望城坡'), anchor('湖南工商大学'), anchor('梅溪湖西'), anchor('湖南大学')] }] },
      { id: 'changsha-e4', from: 2026, name: '多中心成网', tag: '规划',
        summary: '规划展望：6 号线及后续线路推动城市多中心成网，梅溪湖、洋湖大王山、星沙与长沙南站高铁新城进一步集聚，黄花机场方向由磁浮/轨道接驳。',
        grow: { pop: { meixihu: 1.45, dawangshan: 1.4, xiangjiang_south: 1.45, south: 1.35, xingsha: 1.3, yuelu: 1.2 }, jobs: { south: 1.4, meixihu: 1.35, xingsha: 1.3, wuyi: 1.25 } },
        demand: { hw: 1.06, sc: 1.1, sh: 1.1, hub: 1.12 },
        corridors: [{ a: 'meixihu', b: 'wuyi', f: 1.2 }, { a: 'xiangjiang_south', b: 'south', f: 1.15 }, { a: 'xingsha', b: 'south', f: 1.15 }],
        goals: [{ id: 'changsha-era-g4', type: 'connect', months: 60, reward: 65000, title: '南城与星沙连线', desc: '省政府、中信广场与长沙火车南站一带南城加快开发，用线路把南城、高铁新城与星沙连起来。',
          anchors: [anchor('长沙火车南站'), anchor('省政府'), anchor('中信广场'), anchor('尚双塘')] }] },
      { id: 'changsha-e5', from: 2035, name: '模拟远景', tag: '模拟',
        summary: '模拟：2035 年后按模型推演，长沙形成湘江两岸多中心网络化都市，梅溪湖、大王山、星沙与高铁新城联动发展。',
        grow: { pop: { meixihu: 1.35, dawangshan: 1.35, xiangjiang_south: 1.35, south: 1.3, xingsha: 1.3, wuyi: 1.15 }, jobs: { south: 1.35, meixihu: 1.3, xingsha: 1.3, wuyi: 1.2 } },
        demand: { hw: 1.08, sc: 1.1, sh: 1.1, hub: 1.12 },
        corridors: [{ a: 'meixihu', b: 'wuyi', f: 1.22 }, { a: 'xiangjiang_south', b: 'south', f: 1.18 }] },
    ],
    briefing: { lead: '2008 年的长沙还没有地铁。湘江、橘子洲和岳麓山把城市分成东西两岸，老城、大学城与高铁新城各自成长。从一条跨江骨干开始，把五一广场、火车站和星沙连起来。', modes: [['metro', '地铁', '从零规划长沙轨道交通。']] },
  };
  (CM.MAP_LIST = CM.MAP_LIST || []).push({
    id: 'changsha', name: '长沙', title: '长沙 · 2008', sub: '社区地图 · 2008 年起 · 人民币',
    kind: 'real', region: '中国内地', mapVersion: 1, scenario: 'changsha-2008', difficulty: 3,
    modes: ['challenge', 'free'], desc: data.briefing.lead, intro: data.briefing.lead,
    tagline: '从湘江两岸到星沙与梅溪湖',
    tags: ['湘江', '麓山大学城', '磁浮'],
    facts: [['范围', W / zone + ' km × ' + H / zone + ' km'], ['起始', year + ' 年'], ['人口', '约 580 万']],
    features: [
      ['wave', '湘江与橘子洲', '跨江通道连接五一商圈、岳麓山大学城与河西新城'],
      ['map', '多中心逐年展开', '五一广场、星沙、梅溪湖、洋湖与大王山按真实发展阶段开放'],
      ['plane', '黄花机场方向', '长沙火车南站与机场方向由磁浮/轨道接驳点联系'],
      ['building', '历史地标', '橘子洲、岳麓山、湖南大学、马栏山等按年份出现'],
      ['flag', '6 项历史任务', '参考长沙轨道发展需求，不要求复刻真实线路'],
    ],
    highlights: events.slice(1).map(({ y, title }) => [y, title]),
    geo, data,
    cam: { cx: point(112.971, 28.199)[0], cy: point(112.971, 28.199)[1], zoom: 14 },
    cfg: {
      W, H, START: { y: year, m: 1, d: 1, minute: 360 }, econBase: year,
      growth: { ...CM.CFG.growth, histEnd: 2030, popCurve: [[2008, 5.8e6], [2020, 8.3e6], [2040, 11.0e6]], jobsRatio: [[year, 0.50], [2030, 0.56]] },
      economy: { ...CM.CFG.economy, startFunds: 1050000, grantBase: [[year, 50000], [2020, 76000], [2050, 115000]] },
    },
  });
})(window.CM);