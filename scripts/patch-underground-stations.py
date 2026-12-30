from pathlib import Path


def patch(path, pairs):
    p = Path(path)
    s = p.read_text(encoding='utf-8')
    for old, new in pairs:
        if old in s:
            s = s.replace(old, new, 1)
        elif new not in s:
            raise SystemExit(f'patch target not found in {path}: {old[:80]!r}')
    p.write_text(s, encoding='utf-8')


patch('js/data_nanchang.js', [
    (
        "  // 八一广场与滕王阁属于受保护建筑，只能在其下方建地下站；其余广场、商业街区、体育场馆和博览中心为开放公共场所。",
        "  // 八一广场、滕王阁、绳金塔和昌北机场属于受保护建筑，只能在其下方建地下站；其余广场、商业街区、体育场馆和博览中心为开放公共场所。",
    ),
    (
        "    '绳金塔': { n: '绳金塔', at: point(115.894950, 28.664269) },",
        "    '绳金塔': { n: '绳金塔', at: point(115.894950, 28.664269), underground: true },",
    ),
    (
        "      const undergroundPlace = b && !!b.underground;",
        "      const undergroundPlace = (b && !!b.underground) || kind === 'air';",
    ),
])

patch('js/data_changsha.js', [
    (
        "  // 五一广场等广场、商业街区和场馆是开放公共场所，不是受保护建筑，允许在其下方设站。",
        "  // 橘子洲、岳麓山、烈士公园、洋湖湿地公园、大王山属于受保护建筑，只允许在其下方建地下站；五一广场等广场、商业街区和场馆是开放公共场所，允许设站。",
    ),
    (
        "    '橘子洲': { n: '橘子洲', at: point(112.957333, 28.189870) },",
        "    '橘子洲': { n: '橘子洲', at: point(112.957333, 28.189870), underground: true },",
    ),
    (
        "    '烈士公园东': { n: '烈士公园', at: point(112.993749, 28.214268) },",
        "    '烈士公园东': { n: '烈士公园', at: point(112.993749, 28.214268), shore: true, underground: true },",
    ),
    (
        "    '岳麓山': { n: '岳麓山', at: point(112.931487, 28.186932) },",
        "    '岳麓山': { n: '岳麓山', at: point(112.931487, 28.186932), underground: true },",
    ),
    (
        "    '洋湖湿地': { n: '洋湖湿地公园', at: point(112.924498, 28.129664) },",
        "    '洋湖湿地': { n: '洋湖湿地公园', at: point(112.924498, 28.129664), underground: true },",
    ),
    (
        "    '大王山': { n: '大王山', at: point(112.907649, 28.073370) },",
        "    '大王山': { n: '大王山', at: point(112.907649, 28.073370), underground: true },",
    ),
    (
        "      const publicPlace = b ? !!b.public : kind === 'cbd' || kind === 'shop' || kind === 'venue';\n"
        "      return {\n"
        "        id: 'changsha-hub-' + i, name: b ? b.n : name, x: b ? b.at[0] : x, y: b ? b.at[1] : y, year: terminal(open),\n"
        "        kind: lmKind, ...(publicPlace ? { buildable: true } : {}), w: kind === 'air' ? 300 : 175, d: 100, h: 18,\n"
        "      };",
        "      const publicPlace = b ? !!b.public : kind === 'cbd' || kind === 'shop' || kind === 'venue';\n"
        "      const undergroundPlace = (b && !!b.underground) || kind === 'air';\n"
        "      return {\n"
        "        id: 'changsha-hub-' + i, name: b ? b.n : name, x: b ? b.at[0] : x, y: b ? b.at[1] : y, year: terminal(open),\n"
        "        kind: lmKind, ...(publicPlace ? { buildable: true } : undergroundPlace ? { buildable: 'underground' } : {}), ...(b && b.shore ? { shore: true } : {}), w: kind === 'air' ? 300 : 175, d: 100, h: 18,\n"
        "      };",
    ),
])

patch('js/metro.js', [
    (
        "    if (c < 0) return { ok: false, msg: '超出地图范围', how: '把车站移回地图内。' };\n"
        "    // 按真实水域几何判断：粗水面栅格会把细河道旁的陆地算成水面，也会漏掉落在采样点之间的窄水面。\n"
        "    if (city.waterExactAt(x, y)) {\n"
        "      const nm = city.riverNameAt(x, y);\n"
        "      return { ok: false, msg: '车站不能建在水面上' + (nm === '河道' ? '' : '（' + nm + '）'), how: '把车站移到岸边；跨江请用两岸的车站之间的轨道（地下为隧道、高架为桥梁）。' };\n"
        "    }",
        "    if (c < 0) return { ok: false, msg: '超出地图范围', how: '把车站移回地图内。' };\n"
        "    // 受保护建筑如果明确允许地下站，其场地内即使紧邻水面（如橘子洲、烈士公园），地下站也按受保护建筑规则处理。\n"
        "    const plm = M.protectedLm(city, c);\n"
        "    const protectedSite = !!(plm && city.inLandmarkSite(city.protectedId[c] - 1, x, y));\n"
        "    const protectedUnderground = protectedSite && plm.buildable === 'underground';\n"
        "    // 按真实水域几何判断：粗水面栅格会把细河道旁的陆地算成水面，也会漏掉落在采样点之间的窄水面。\n"
        "    if (city.waterExactAt(x, y) && !(protectedUnderground && type === 'underground')) {\n"
        "      const nm = city.riverNameAt(x, y);\n"
        "      return { ok: false, msg: '车站不能建在水面上' + (nm === '河道' ? '' : '（' + nm + '）'), how: '把车站移到岸边；跨江请用两岸的车站之间的轨道（地下为隧道、高架为桥梁）。' };\n"
        "    }",
    ),
    (
        "    const plm = M.protectedLm(city, c);\n"
        "    if (plm && city.inLandmarkSite(city.protectedId[c] - 1, x, y)) {\n"
        "      if (plm.buildable === 'underground') {\n"
        "        if (type !== 'underground') return { ok: false, msg: '受保护建筑「' + plm.name + '」只能建地下站', how: '把车站改为地下站（建设方式选「地下」），或移到保护建筑范围以外。' };\n"
        "      } else return { ok: false, msg: '受保护建筑「' + plm.name + '」，不能设站或拆除', how: '把车站移到相邻街区，保护建筑周边仍可通过车站出入口服务。' };\n"
        "    }",
        "    if (protectedSite) {\n"
        "      if (plm.buildable === 'underground') {\n"
        "        if (type !== 'underground') return { ok: false, msg: '受保护建筑「' + plm.name + '」只能建地下站', how: '把车站改为地下站（建设方式选「地下」），或移到保护建筑范围以外。' };\n"
        "      } else return { ok: false, msg: '受保护建筑「' + plm.name + '」，不能设站或拆除', how: '把车站移到相邻街区，保护建筑周边仍可通过车站出入口服务。' };\n"
        "    }",
    ),
])

patch('js/city.js', [
    (
        "      if (this.lu[c] === LU.WATER) continue;\n"
        "      this.protectedId[c] = k + 1;",
        "      if (this.lu[c] === LU.WATER && !lm.shore) continue;\n"
        "      this.protectedId[c] = k + 1;",
    ),
])

print('protected landmarks now allow underground stations')
