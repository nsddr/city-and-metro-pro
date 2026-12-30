from pathlib import Path

p = Path('js/metro.js')
s = p.read_text(encoding='utf-8')

old = """  // 受保护的地标（v3.1 玩家建议）：校园与火车站、客运码头等交通枢纽不算受保护建筑，可以在场地里设站、修线（地面站仍不能压在铁路上）
  const OPEN_LM = { campus: 1, rail: 1, ferry: 1 };
  M.protectedLm = function (city, c) { const k = city.protectedId[c] - 1; if (k < 0) return null; const lm = D.landmarks[k]; return lm && !OPEN_LM[lm.kind] && !lm.buildable ? lm : null; };"""
new = """  // 受保护的地标（v3.1 玩家建议）：校园与火车站、客运码头等交通枢纽不算受保护建筑，可以在场地里设站、修线（地面站仍不能压在铁路上）
  // buildable: true 为开放公共场所，不受保护；buildable: 'underground' 仍属受保护建筑，只能在其下方建地下站，地面/高架轨道需绕开。
  const OPEN_LM = { campus: 1, rail: 1, ferry: 1 };
  M.protectedLm = function (city, c) { const k = city.protectedId[c] - 1; if (k < 0) return null; const lm = D.landmarks[k]; return lm && !OPEN_LM[lm.kind] && lm.buildable !== true ? lm : null; };"""
if old in s:
    s = s.replace(old, new, 1)
elif new not in s:
    raise SystemExit('protectedLm block not found')

old2 = """    const plm = M.protectedLm(city, c);
    if (plm && city.inLandmarkSite(city.protectedId[c] - 1, x, y)) return { ok: false, msg: '受保护建筑「' + plm.name + '」，不能设站或拆除', how: '把车站移到相邻街区，保护建筑周边仍可通过车站出入口服务。' };"""
new2 = """    const plm = M.protectedLm(city, c);
    if (plm && city.inLandmarkSite(city.protectedId[c] - 1, x, y)) {
      if (plm.buildable === 'underground') {
        if (type !== 'underground') return { ok: false, msg: '受保护建筑「' + plm.name + '」只能建地下站', how: '把车站改为地下站（建设方式选「地下」），或移到保护建筑范围以外。' };
      } else return { ok: false, msg: '受保护建筑「' + plm.name + '」，不能设站或拆除', how: '把车站移到相邻街区，保护建筑周边仍可通过车站出入口服务。' };
    }"""
if old2 in s:
    s = s.replace(old2, new2, 1)
elif new2 not in s:
    raise SystemExit('checkSite block not found')
p.write_text(s, encoding='utf-8')

p = Path('js/data_nanchang.js')
s = p.read_text(encoding='utf-8')
old = """  // 广场、商业街区、体育场馆和博览中心是开放公共场所，不是受保护建筑，允许在其下方设站。
  const realBld = {
    '师大南路': { n: '江西师范大学科学技术学院', at: point(115.91829, 28.68040) },
    '瑶湖西': { n: '江西师范大学（瑶湖校区）', at: point(116.02611, 28.68219) },
    '八一广场': { n: '八一广场', at: point(115.897945, 28.678663), public: true },
    '滕王阁': { n: '滕王阁', at: point(115.875643, 28.684037), shore: true },"""
new = """  // 八一广场与滕王阁属于受保护建筑，只能在其下方建地下站；其余广场、商业街区、体育场馆和博览中心为开放公共场所。
  const realBld = {
    '师大南路': { n: '江西师范大学科学技术学院', at: point(115.91829, 28.68040) },
    '瑶湖西': { n: '江西师范大学（瑶湖校区）', at: point(116.02611, 28.68219) },
    '八一广场': { n: '八一广场', at: point(115.897945, 28.678663), underground: true },
    '滕王阁': { n: '滕王阁', at: point(115.875643, 28.684037), shore: true, underground: true },"""
if old in s:
    s = s.replace(old, new, 1)
elif new not in s:
    raise SystemExit('realBld block not found')

old2 = """      const publicPlace = b ? !!b.public : kind === 'cbd' || kind === 'shop' || kind === 'venue';
      return {
        id: 'nanchang-hub-' + i, name: b ? b.n : name, x: b ? b.at[0] : x, y: b ? b.at[1] : y, year: terminal(open),
        kind: lmKind, ...(publicPlace ? { buildable: true } : {}), ...(b && b.shore ? { shore: true } : {}), w: kind === 'air' ? 300 : 175, d: 100, h: 18,
      };"""
new2 = """      const publicPlace = b ? !!b.public : kind === 'cbd' || kind === 'shop' || kind === 'venue';
      const undergroundPlace = b && !!b.underground;
      return {
        id: 'nanchang-hub-' + i, name: b ? b.n : name, x: b ? b.at[0] : x, y: b ? b.at[1] : y, year: terminal(open),
        kind: lmKind, ...(publicPlace ? { buildable: true } : undergroundPlace ? { buildable: 'underground' } : {}), ...(b && b.shore ? { shore: true } : {}), w: kind === 'air' ? 300 : 175, d: 100, h: 18,
      };"""
if old2 in s:
    s = s.replace(old2, new2, 1)
elif new2 not in s:
    raise SystemExit('landmark map block not found')
p.write_text(s, encoding='utf-8')
print('protected landmark rules patched')
